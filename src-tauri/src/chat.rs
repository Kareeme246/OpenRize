use std::time::Duration;

use chrono::{Local, TimeZone};
use openrize_core::ai::chat::{
    self, Action, Card, Catalog, DryRun, ModelPrompt, Plan, MAX_MESSAGE_CHARS,
};
use openrize_core::models::TimeEntry;
use openrize_core::protocol::Operation;
use openrize_core::timers::{now_epoch_ms, Timer};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::ai::AiRuntime;
use crate::{commands, rpc, AppState};

const ANSWER_WITHIN: Duration = Duration::from_secs(150);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartedRun {
    pub timer_id: String,
    pub started_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PausedRun {
    pub timer_id: String,
    pub segment_id: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Undo {
    Entry { id: String },
    Started { runs: Vec<StartedRun> },
    Paused { runs: Vec<PausedRun> },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Receipt {
    pub message: String,
    pub undo: Option<Undo>,
    pub entry: Option<TimeEntry>,
}

#[tauri::command]
pub async fn ai_chat_send(app: AppHandle, text: String) -> Result<Plan, String> {
    tauri::async_runtime::spawn_blocking(move || send(&app, &text))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn ai_chat_check(app: AppHandle, card: Card) -> Result<Card, String> {
    let catalog = catalog(&app)?;
    Ok(dry_run(&app, chat::check(card, &catalog, &Local)))
}

#[tauri::command]
pub fn ai_chat_apply(app: AppHandle, card: Card) -> Result<Receipt, String> {
    let catalog = catalog(&app)?;
    let card = dry_run(&app, chat::check(card, &catalog, &Local));
    let operation = chat::operation(&card)
        .filter(|_| card.ready)
        .ok_or_else(|| "Fill in the fields marked \u{201c}needs you\u{201d} first.".to_string())?;
    let before = timers(&app)?;
    let response = rpc::run(&app, operation);
    if let Some(error) = response.error {
        return Err(error.message);
    }
    let data = response.data.unwrap_or_default();
    match card.action {
        Action::EntriesAdd => {
            let entry: TimeEntry =
                serde_json::from_value(data).map_err(|error| error.to_string())?;
            let project = entry
                .project_id
                .as_ref()
                .and_then(|id| catalog.projects.iter().find(|project| &project.id == id))
                .map(|project| format!(" on {}", project.name))
                .unwrap_or_default();
            let message = format!(
                "Logged {}{project}, {}, pending",
                chat::length_text(entry.ended_at.saturating_sub(entry.started_at)),
                span_text(entry.started_at, entry.ended_at)
            );
            Ok(Receipt {
                message,
                undo: Some(Undo::Entry {
                    id: entry.id.clone(),
                }),
                entry: Some(entry),
            })
        }
        Action::TimersStart | Action::TimersPause => {
            let after = timers(&app)?;
            let changed: Vec<&Timer> = after
                .iter()
                .filter(|timer| {
                    before
                        .iter()
                        .find(|old| old.id == timer.id)
                        .is_some_and(|old| old.is_running() != timer.is_running())
                })
                .collect();
            let names = changed
                .iter()
                .map(|timer| timer.label.as_str())
                .collect::<Vec<_>>();
            let starting = card.action == Action::TimersStart;
            let undo = if starting {
                Undo::Started {
                    runs: changed
                        .iter()
                        .filter_map(|timer| {
                            Some(StartedRun {
                                timer_id: timer.id.clone(),
                                started_at: timer.started_at?,
                            })
                        })
                        .collect(),
                }
            } else {
                Undo::Paused {
                    runs: changed
                        .iter()
                        .filter_map(|timer| {
                            Some(PausedRun {
                                timer_id: timer.id.clone(),
                                segment_id: timer.segments.iter().map(|s| s.id).max()?,
                            })
                        })
                        .collect(),
                }
            };
            let verb = if starting { "Started" } else { "Paused" };
            Ok(Receipt {
                message: format!("{verb} {}", list(&names)),
                undo: (!names.is_empty()).then_some(undo),
                entry: None,
            })
        }
    }
}

#[tauri::command]
pub fn ai_chat_undo(app: AppHandle, undo: Undo) -> Result<String, String> {
    match undo {
        Undo::Entry { id } => {
            let response = rpc::run(&app, Operation::EntriesDelete { entries: vec![id] });
            match response.error {
                Some(error) => Err(error.message),
                None => Ok("Undone: the entry was removed".to_string()),
            }
        }
        Undo::Started { runs } => undo_runs(&app, |store| {
            let mut timers = Vec::new();
            for run in &runs {
                timers = store.discard_run(&run.timer_id, run.started_at)?;
            }
            Ok(timers)
        }),
        Undo::Paused { runs } => undo_runs(&app, |store| {
            let mut timers = Vec::new();
            for run in &runs {
                timers = store.reopen_run(&run.timer_id, run.segment_id)?;
            }
            Ok(timers)
        }),
    }
}

fn undo_runs(
    app: &AppHandle,
    change: impl FnOnce(&mut openrize_core::timers::TimerStore) -> Result<Vec<Timer>, String>,
) -> Result<String, String> {
    let timers = {
        let state = app.state::<AppState>();
        let mut store = state.store.lock().map_err(|error| error.to_string())?;
        change(&mut store)
    };
    commands::refresh_tray_from_store(app);
    timers.map(|_| "Undone: the stopwatch is back as it was".to_string())
}

fn send(app: &AppHandle, text: &str) -> Result<Plan, String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("Type what you did first.".to_string());
    }
    if text.chars().count() > MAX_MESSAGE_CHARS {
        return Err(format!(
            "Keep it under {MAX_MESSAGE_CHARS} characters: one action per message."
        ));
    }
    let runtime = app.state::<AiRuntime>();
    let assessed = chat::converse(text, |prompt| {
        runtime.ask(
            ModelPrompt {
                system: prompt.system.clone(),
                user: prompt.user.clone(),
            },
            ANSWER_WITHIN,
        )
    })?;
    let catalog = catalog(app)?;
    Ok(match chat::plan(text, &assessed, &catalog, &Local::now()) {
        Plan::Card { card } => Plan::Card {
            card: Box::new(dry_run(app, *card)),
        },
        reply => reply,
    })
}

fn timers(app: &AppHandle) -> Result<Vec<Timer>, String> {
    app.state::<AppState>()
        .store
        .lock()
        .map_err(|error| error.to_string())?
        .snapshot()
}

fn catalog(app: &AppHandle) -> Result<Catalog, String> {
    let timers = timers(app)?;
    let state = app.state::<AppState>();
    let store = state.activity.lock().map_err(|error| error.to_string())?;
    Catalog::load(&store, &timers, now_epoch_ms())
}

fn dry_run(app: &AppHandle, card: Card) -> Card {
    let Some(operation) = chat::operation(&card).filter(|_| card.ready) else {
        return card;
    };
    let response = rpc::run(
        app,
        Operation::Preview {
            operation: Box::new(operation),
        },
    );
    let dry_run = match (response.data, response.error) {
        (Some(data), _) => DryRun::from_preview(&data),
        (None, error) => DryRun {
            refused: Some(error.map_or_else(|| "The dry run failed".to_string(), |e| e.message)),
            ..DryRun::default()
        },
    };
    chat::with_dry_run(card, dry_run)
}

fn span_text(start: u64, end: u64) -> String {
    let local = |ms: u64| Local.timestamp_millis_opt(ms as i64).earliest();
    match (local(start), local(end)) {
        (Some(start), Some(end)) => format!(
            "{} {} \u{2013} {}",
            start.format("%a %-d %b"),
            start.format("%H:%M"),
            end.format("%H:%M")
        ),
        _ => String::new(),
    }
}

fn list(names: &[&str]) -> String {
    match names {
        [] => "nothing: it was already that way".to_string(),
        [one] => (*one).to_string(),
        [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
    }
}
