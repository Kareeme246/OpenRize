use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use openrize_core::accounts::{
    self, Account, Adopted, DataSummary, Handoff, Launch, Registry, WindowBounds,
};
use openrize_core::state::lock_stores;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};

use crate::breaks::engine::{Source, SwitchedBreak};
use crate::timers::now_epoch_ms;
use crate::{breaks, commands, AppState, EVENT_ACCOUNTS_CHANGED};

pub const SWITCH_MIN_MS: u64 = 3_000;

const SWITCH_PAUSED_KEY: &str = "switch_paused";

pub struct ActiveAccount {
    root: PathBuf,
    dir: PathBuf,
    id: Option<String>,
    missing: Mutex<Option<Account>>,
    just_adopted: AtomicBool,
}

impl ActiveAccount {
    pub fn new(root: PathBuf, launch: &Launch) -> Self {
        Self {
            root,
            dir: launch.resolved.dir.clone(),
            id: launch
                .resolved
                .account
                .as_ref()
                .map(|account| account.id.clone()),
            missing: Mutex::new(launch.resolved.missing.clone()),
            just_adopted: AtomicBool::new(launch.adopted == Some(Adopted::Moved)),
        }
    }
}

pub fn data_dir(app: &AppHandle) -> PathBuf {
    active(app).dir.clone()
}

pub fn restore_window(app: &AppHandle, bounds: WindowBounds) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_size(PhysicalSize::new(bounds.width, bounds.height));
        let _ = window.set_position(PhysicalPosition::new(bounds.x, bounds.y));
    }
}

fn main_window(app: &AppHandle) -> (bool, Option<WindowBounds>) {
    let Some(window) = app.get_webview_window("main") else {
        return (false, None);
    };
    let visible = window.is_visible().unwrap_or(false);
    let ordinary = !window.is_maximized().unwrap_or(false)
        && !window.is_fullscreen().unwrap_or(false)
        && !window.is_minimized().unwrap_or(false);
    let bounds = match (window.outer_position(), window.inner_size()) {
        (Ok(position), Ok(size)) if ordinary => Some(WindowBounds {
            x: position.x,
            y: position.y,
            width: size.width,
            height: size.height,
        }),
        _ => None,
    };
    (visible, bounds)
}

fn active(app: &AppHandle) -> tauri::State<'_, ActiveAccount> {
    app.state::<ActiveAccount>()
}

fn changed(app: &AppHandle) {
    let _ = app.emit(EVENT_ACCOUNTS_CHANGED, ());
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountView {
    pub id: String,
    pub name: String,
    pub created_at: u64,
    pub size_bytes: u64,
    pub missing: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountsState {
    pub current: Option<String>,
    pub accounts: Vec<AccountView>,
    pub missing: Option<Account>,
    pub just_adopted: bool,
    pub read_only: bool,
}

#[tauri::command]
pub fn accounts_state(app: AppHandle) -> AccountsState {
    let active = active(&app);
    let registry = Registry::peek(&active.root);
    let accounts = registry
        .accounts
        .iter()
        .map(|account| AccountView {
            id: account.id.clone(),
            name: account.name.clone(),
            created_at: account.created_at,
            size_bytes: accounts::folder_size(&accounts::data_dir(&active.root, Some(&account.id))),
            missing: !accounts::is_healthy(&active.root, &account.id),
        })
        .collect();
    AccountsState {
        current: active.id.clone(),
        accounts,
        missing: active
            .missing
            .lock()
            .ok()
            .and_then(|missing| missing.clone()),
        just_adopted: active.just_adopted.swap(false, Ordering::SeqCst),
        read_only: registry.is_read_only(),
    }
}

#[tauri::command]
pub fn existing_data_summary(app: AppHandle) -> Result<Option<DataSummary>, String> {
    if active(&app).id.is_some() {
        return Ok(None);
    }
    let state = app.state::<AppState>();
    let conn = state.activity_reader.lock().map_err(|e| e.to_string())?;
    let summary = accounts::summarize(&conn);
    Ok((!summary.is_empty()).then_some(summary))
}

#[derive(Debug, Serialize)]
pub struct Labeled {
    pub id: String,
    pub label: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BreakPreview {
    pub label: String,
    pub remaining_ms: u64,
}

#[derive(Debug, Serialize)]
pub struct SwitchPreview {
    pub stopwatches: Vec<Labeled>,
    #[serde(rename = "break")]
    pub break_: Option<BreakPreview>,
}

#[tauri::command]
pub fn switch_preview(app: AppHandle) -> Result<SwitchPreview, String> {
    let timers = app
        .state::<AppState>()
        .store
        .lock()
        .map_err(|e| e.to_string())?
        .snapshot()?;
    Ok(SwitchPreview {
        stopwatches: timers
            .into_iter()
            .filter(|timer| timer.is_running())
            .map(|timer| Labeled {
                id: timer.id,
                label: timer.label,
            })
            .collect(),
        break_: breaks::running_break(&app).map(|running| BreakPreview {
            label: running.label,
            remaining_ms: running.remaining_ms,
        }),
    })
}

fn write_handoff(app: &AppHandle, to: Option<&str>, adopt: bool) -> Result<(), String> {
    let (show, window) = main_window(app);
    Handoff {
        to: to.map(str::to_string),
        adopt,
        show,
        window,
    }
    .write(&active(app).root)
}

#[cfg(windows)]
pub(crate) fn keep_window_across_restart(app: &AppHandle) -> Result<(), String> {
    let current = active(app).id.clone();
    write_handoff(app, current.as_deref(), false)
}

fn restart_when_due(app: AppHandle, started: Instant, to: Option<String>, adopt: bool) {
    std::thread::spawn(move || {
        if let Some(rest) = Duration::from_millis(SWITCH_MIN_MS).checked_sub(started.elapsed()) {
            std::thread::sleep(rest);
        }
        if !adopt {
            if let Err(error) = pause_for_switch(&app) {
                eprintln!("could not pause the work before switching: {error}");
            }
        }
        if let Err(error) = write_handoff(&app, to.as_deref(), adopt) {
            eprintln!("could not update the handoff: {error}");
        }
        app.request_restart();
    });
}

fn editable(root: &Path) -> Result<(), String> {
    if Registry::peek(root).is_read_only() {
        return Err(
            "These accounts were made by a newer version of OpenRize. Update OpenRize to change them."
                .to_string(),
        );
    }
    Ok(())
}

#[tauri::command]
pub fn switch_account(app: AppHandle, to: Option<String>) -> Result<(), String> {
    let started = Instant::now();
    let (root, current) = {
        let active = active(&app);
        (active.root.clone(), active.id.clone())
    };
    if to == current {
        return Ok(());
    }
    editable(&root)?;
    if let Some(id) = &to {
        if !accounts::is_healthy(&root, id) {
            return Err("That account's data folder is missing.".to_string());
        }
    }
    pause_for_switch(&app)?;
    accounts::set_current(&root, to.as_deref())?;
    write_handoff(&app, to.as_deref(), false)?;
    restart_when_due(app, started, to, false);
    Ok(())
}

#[tauri::command]
pub fn create_account(
    app: AppHandle,
    name: String,
    move_existing: bool,
) -> Result<Account, String> {
    let started = Instant::now();
    let (root, current) = {
        let active = active(&app);
        (active.root.clone(), active.id.clone())
    };
    editable(&root)?;
    if move_existing && current.is_some() {
        return Err("Only the data with no account can be moved into a new account.".to_string());
    }
    if move_existing {
        let account = accounts::register(&root, &name)?;
        if let Err(error) = write_handoff(&app, Some(&account.id), true) {
            let _ = accounts::remove_entry(&root, &account.id);
            return Err(error);
        }
        restart_when_due(app, started, Some(account.id.clone()), true);
        return Ok(account);
    }
    let account = accounts::create(&root, &name)?;
    let opened = pause_for_switch(&app)
        .and_then(|()| accounts::set_current(&root, Some(&account.id)))
        .and_then(|()| write_handoff(&app, Some(&account.id), false));
    if let Err(error) = opened {
        let _ = accounts::remove_entry(&root, &account.id);
        return Err(error);
    }
    restart_when_due(app, started, Some(account.id.clone()), false);
    Ok(account)
}

#[tauri::command]
pub fn rename_account(app: AppHandle, id: String, name: String) -> Result<Account, String> {
    let account = accounts::rename(&active(&app).root, &id, &name)?;
    changed(&app);
    Ok(account)
}

#[tauri::command]
pub fn delete_account(app: AppHandle, id: String) -> Result<(), String> {
    let root = active(&app).root.clone();
    if active(&app).id.as_deref() == Some(id.as_str()) {
        return Err("Switch to another account first.".to_string());
    }
    editable(&root)?;
    if Registry::peek(&root).get(&id).is_none() {
        return Err(format!("There is no account {id}."));
    }
    let dir = accounts::data_dir(&root, Some(&id));
    if dir.exists() {
        match lock_stores(&dir, false).map_err(|error| error.to_string())? {
            Some(lock) => drop(lock),
            None => {
                return Err(
                    "rize is working on this account right now. Try again in a moment.".to_string(),
                )
            }
        }
        move_to_trash(&dir)?;
    }
    accounts::remove_entry(&root, &id)?;
    changed(&app);
    Ok(())
}

fn move_to_trash(path: &Path) -> Result<(), String> {
    #[allow(unused_mut)]
    let mut context = trash::TrashContext::default();
    #[cfg(target_os = "macos")]
    {
        use trash::macos::{DeleteMethod, TrashContextExtMacos};
        context.set_delete_method(DeleteMethod::NsFileManager);
    }
    context
        .delete(path)
        .map_err(|error| format!("Couldn't move the account to the Trash or Recycle Bin: {error}"))
}

#[tauri::command]
pub fn dismiss_missing_account(app: AppHandle) {
    if let Ok(mut missing) = active(&app).missing.lock() {
        *missing = None;
    }
    changed(&app);
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    at: u64,
    #[serde(default)]
    stopwatches: Vec<String>,
    #[serde(default, rename = "break")]
    break_: Option<RecordedBreak>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecordedBreak {
    at: u64,
    label: String,
    source: String,
    schedule_id: Option<String>,
    remaining_ms: u64,
    paused_stopwatches: Vec<(String, String)>,
}

impl Record {
    fn is_empty(&self) -> bool {
        self.stopwatches.is_empty() && self.break_.is_none()
    }

    fn merge(&mut self, later: Record) {
        self.at = later.at;
        for id in later.stopwatches {
            if !self.stopwatches.contains(&id) {
                self.stopwatches.push(id);
            }
        }
        if later.break_.is_some() {
            self.break_ = later.break_;
        }
    }
}

impl RecordedBreak {
    fn from_ended(ended: SwitchedBreak, at: u64) -> Self {
        Self {
            at,
            label: ended.label,
            source: ended.source.as_str().to_string(),
            schedule_id: ended.schedule_id,
            remaining_ms: ended.remaining_ms,
            paused_stopwatches: ended.paused,
        }
    }

    fn into_ended(self) -> SwitchedBreak {
        SwitchedBreak {
            label: self.label,
            source: Source::parse(&self.source).unwrap_or(Source::Manual),
            schedule_id: self.schedule_id,
            remaining_ms: self.remaining_ms,
            paused: self.paused_stopwatches,
        }
    }

    fn resumable(&self, now: u64) -> bool {
        self.remaining_ms > 0 && breaks::same_local_day(self.at, now)
    }
}

fn read_record(app: &AppHandle) -> Option<Record> {
    let value = app
        .state::<AppState>()
        .activity
        .lock()
        .ok()?
        .read_setting(SWITCH_PAUSED_KEY)?;
    serde_json::from_str(&value).ok()
}

fn write_record(app: &AppHandle, record: &Record) -> Result<(), String> {
    let state = app.state::<AppState>();
    let store = state.activity.lock().map_err(|e| e.to_string())?;
    if record.is_empty() {
        return store
            .conn()
            .execute("DELETE FROM settings WHERE key = ?1", [SWITCH_PAUSED_KEY])
            .map(|_| ())
            .map_err(|e| e.to_string());
    }
    let json = serde_json::to_string(record).map_err(|e| e.to_string())?;
    store.write_setting(SWITCH_PAUSED_KEY, &json)
}

pub fn pause_for_switch(app: &AppHandle) -> Result<(), String> {
    let now = now_epoch_ms();
    let ended = breaks::pause_for_switch(app);
    let mut paused = Record {
        at: now,
        stopwatches: breaks::pause_running_timers(app)
            .into_iter()
            .map(|(id, _)| id)
            .collect(),
        break_: None,
    };
    if let Some(ended) = ended {
        if ended.remaining_ms > 0 {
            paused.break_ = Some(RecordedBreak::from_ended(ended, now));
        } else {
            paused
                .stopwatches
                .extend(ended.paused.into_iter().map(|(id, _)| id));
        }
    }
    if paused.is_empty() {
        return Ok(());
    }
    let mut record = read_record(app).unwrap_or_default();
    record.merge(paused);
    write_record(app, &record)
}

pub fn forget_paused_stopwatches(app: &AppHandle, ids: &[String]) {
    let Some(mut record) = read_record(app) else {
        return;
    };
    let before = record.clone();
    record.stopwatches.retain(|paused| !ids.contains(paused));
    if let Some(recorded) = &mut record.break_ {
        recorded
            .paused_stopwatches
            .retain(|(paused, _)| !ids.contains(paused));
    }
    if record != before {
        if let Err(error) = write_record(app, &record) {
            eprintln!("could not update the paused work: {error}");
        }
    }
}

struct Offer {
    at: u64,
    stopwatches: Vec<Labeled>,
    ended: Option<SwitchedBreak>,
}

fn offer(app: &AppHandle) -> Result<Option<Offer>, String> {
    let Some(record) = read_record(app) else {
        return Ok(None);
    };
    let timers = app
        .state::<AppState>()
        .store
        .lock()
        .map_err(|e| e.to_string())?
        .snapshot()?;
    let now = now_epoch_ms();
    let stopwatches: Vec<Labeled> = record
        .stopwatches
        .iter()
        .filter_map(|id| timers.iter().find(|timer| &timer.id == id))
        .filter(|timer| !timer.is_running())
        .map(|timer| Labeled {
            id: timer.id.clone(),
            label: timer.label.clone(),
        })
        .collect();
    let ended = record
        .break_
        .filter(|recorded| recorded.resumable(now))
        .map(RecordedBreak::into_ended);
    if stopwatches.is_empty() && ended.is_none() {
        write_record(app, &Record::default())?;
        return Ok(None);
    }
    Ok(Some(Offer {
        at: record.at,
        stopwatches,
        ended,
    }))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PausedOnSwitch {
    pub at: u64,
    pub stopwatches: Vec<Labeled>,
    #[serde(rename = "break")]
    pub break_: Option<BreakPreview>,
}

#[tauri::command]
pub fn paused_on_switch(app: AppHandle) -> Result<Option<PausedOnSwitch>, String> {
    Ok(offer(&app)?.map(|offer| PausedOnSwitch {
        at: offer.at,
        stopwatches: offer.stopwatches,
        break_: offer.ended.map(|ended| BreakPreview {
            label: ended.label,
            remaining_ms: ended.remaining_ms,
        }),
    }))
}

#[tauri::command]
pub fn resume_paused(app: AppHandle) -> Result<(), String> {
    let Some(offer) = offer(&app)? else {
        return Ok(());
    };
    write_record(&app, &Record::default())?;
    for stopwatch in &offer.stopwatches {
        let _ = commands::start_timer_by_id(&app, &stopwatch.id);
    }
    match &offer.ended {
        Some(ended) => breaks::resume_switched_break(&app, ended),
        None => Ok(()),
    }
}

#[tauri::command]
pub fn dismiss_paused(app: AppHandle) -> Result<(), String> {
    write_record(&app, &Record::default())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn recorded(at: u64, remaining_ms: u64) -> RecordedBreak {
        RecordedBreak {
            at,
            label: "Lunch".into(),
            source: "scheduled".into(),
            schedule_id: Some("lunch".into()),
            remaining_ms,
            paused_stopwatches: vec![("t2".into(), "Design".into())],
        }
    }

    #[test]
    fn a_repeated_switch_away_adds_to_the_record_instead_of_replacing_it() {
        let mut record = Record {
            at: 100,
            stopwatches: vec!["t1".into()],
            break_: Some(recorded(100, 8 * 60_000)),
        };
        record.merge(Record {
            at: 200,
            stopwatches: vec!["t1".into(), "t3".into()],
            break_: None,
        });
        assert_eq!(record.at, 200);
        assert_eq!(record.stopwatches, ["t1", "t3"]);
        assert_eq!(record.break_.as_ref().map(|b| b.at), Some(100));

        record.merge(Record {
            at: 300,
            stopwatches: Vec::new(),
            break_: Some(recorded(300, 60_000)),
        });
        assert_eq!(
            record.break_.map(|b| (b.at, b.remaining_ms)),
            Some((300, 60_000))
        );
    }

    #[test]
    fn the_record_reads_back_as_written_and_holds_only_what_it_needs() {
        let record = Record {
            at: 5,
            stopwatches: vec!["t1".into()],
            break_: Some(recorded(5, 1)),
        };
        let json = serde_json::to_string(&record).unwrap();
        assert_eq!(serde_json::from_str::<Record>(&json).unwrap(), record);
        let value: serde_json::Value = serde_json::from_str(&json).unwrap();
        let mut keys: Vec<&String> = value.as_object().unwrap().keys().collect();
        keys.sort();
        assert_eq!(keys, ["at", "break", "stopwatches"]);
        let older: Record = serde_json::from_str(r#"{"at": 1}"#).unwrap();
        assert!(older.is_empty());
    }

    #[test]
    fn a_paused_break_is_resumable_on_the_same_local_day_only() {
        let hour = 60 * 60 * 1000;
        let at = 1_790_000_000_000;
        let paused = recorded(at, 8 * 60_000);
        assert!(paused.resumable(at + 1_000));
        assert!(!paused.resumable(at + 48 * hour));
        assert!(!recorded(at, 0).resumable(at));
    }

    #[test]
    fn a_break_survives_the_record_with_its_source_and_stopwatches() {
        let ended = recorded(5, 7).into_ended();
        assert_eq!(ended.source, Source::Scheduled);
        assert_eq!(ended.paused, [("t2".to_string(), "Design".to_string())]);
        let again = RecordedBreak::from_ended(ended, 5);
        assert_eq!(again, recorded(5, 7));
    }
}
