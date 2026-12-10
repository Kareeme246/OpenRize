use std::time::Instant;

use chrono::{Local, NaiveDateTime, TimeZone};
use openrize_core::ai::chat::{
    self, Action, Catalog, CatalogCategory, CatalogProject, CatalogTimer, Link, Plan, Slot,
};
use serde::Deserialize;

use super::bench::{env, parse_providers, sidecar_path, start};

const BUNDLED: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/src/ai/bench/chat.json");

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Set {
    version: u32,
    now: String,
    projects: Vec<CatalogProject>,
    categories: Vec<CatalogCategory>,
    timers: Vec<CatalogTimer>,
    cases: Vec<Case>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Case {
    text: String,
    reply: Option<String>,
    action: Option<Action>,
    project_id: Option<String>,
    timer_id: Option<String>,
    start: Option<String>,
    end: Option<String>,
    description: Option<String>,
    #[serde(default)]
    needs: Vec<Slot>,
}

fn local_ms(text: &str) -> Result<u64, String> {
    let naive = NaiveDateTime::parse_from_str(text, "%Y-%m-%dT%H:%M")
        .or_else(|_| NaiveDateTime::parse_from_str(text, "%Y-%m-%dT%H:%M:%S"))
        .map_err(|error| format!("bad time {text}: {error}"))?;
    Local
        .from_local_datetime(&naive)
        .earliest()
        .map(|time| time.timestamp_millis() as u64)
        .ok_or_else(|| format!("{text} does not exist here"))
}

fn judge(case: &Case, plan: &Plan) -> Result<(), String> {
    let card = match (plan, case.reply.as_deref()) {
        (Plan::Reply { link, .. }, Some(wanted)) => {
            let got = match link {
                Some(Link::Entries) => "entries",
                Some(Link::Timesheets) => "timesheets",
                None => "none",
            };
            return (wanted == "any" || wanted == got)
                .then_some(())
                .ok_or_else(|| format!("replied with link {got}, wanted {wanted}"));
        }
        (Plan::Reply { message, .. }, None) => return Err(format!("replied \"{message}\"")),
        (Plan::Card { card }, Some(_)) => {
            return Err(format!("made a {:?} card instead of replying", card.action))
        }
        (Plan::Card { card }, None) => card,
    };
    let mut wrong = Vec::new();
    if let Some(action) = case.action {
        if card.action != action {
            wrong.push(format!("action {:?}", card.action));
        }
    }
    let mut same = |name: &str, got: Option<&str>, wanted: Option<&str>| {
        if wanted.is_some() && got != wanted {
            wrong.push(format!("{name} {got:?}"));
        }
    };
    same(
        "project",
        card.draft.project_id.as_deref(),
        case.project_id.as_deref(),
    );
    same(
        "timer",
        card.draft.timer_id.as_deref(),
        case.timer_id.as_deref(),
    );
    same(
        "description",
        card.draft.description.as_deref(),
        case.description.as_deref(),
    );
    for (name, got, wanted) in [
        ("start", card.draft.started_at, &case.start),
        ("end", card.draft.ended_at, &case.end),
    ] {
        if let Some(wanted) = wanted {
            if got != Some(local_ms(wanted)?) {
                wrong.push(format!("{name} {got:?}"));
            }
        }
    }
    for slot in &case.needs {
        if !card.facts.get(slot).is_some_and(|fact| fact.needs) {
            wrong.push(format!("{slot:?} does not need the person"));
        }
    }
    if case.needs.is_empty() && case.action.is_some() && !card.ready {
        wrong.push("not ready".to_string());
    }
    if wrong.is_empty() {
        Ok(())
    } else {
        Err(wrong.join(", "))
    }
}

fn run() -> Result<(), String> {
    let path = env("OPENRIZE_CHAT_SET").unwrap_or_else(|| BUNDLED.to_string());
    let text = std::fs::read_to_string(&path).map_err(|e| format!("{path}: {e}"))?;
    let set: Set = serde_json::from_str(&text).map_err(|e| format!("{path}: {e}"))?;
    if set.version != 1 {
        return Err(format!("chat set version {} is not supported", set.version));
    }
    let now = Local
        .timestamp_millis_opt(local_ms(&set.now)? as i64)
        .earliest()
        .ok_or("bad now")?;
    let catalog = Catalog {
        projects: set.projects,
        categories: set.categories,
        timers: set.timers,
        busy: Vec::new(),
    };
    let sidecar = sidecar_path().filter(|path| path.exists());
    let verbose = env("OPENRIZE_BENCH_VERBOSE").is_some();
    let specs =
        parse_providers(&env("OPENRIZE_BENCH_PROVIDERS").unwrap_or_else(|| "apple".to_string()))?;
    for spec in &specs {
        let mut started = start(spec, sidecar.as_deref())?;
        started.provider.start()?;
        println!(
            "\n{} (prompt v{})",
            started.label,
            chat::CHAT_PROMPT_VERSION
        );
        let mut passed = 0;
        let mut latencies = Vec::new();
        for case in &set.cases {
            let clock = Instant::now();
            let mut turns = 0;
            let result = chat::converse(&case.text, |prompt| {
                turns += 1;
                let proposal = started.provider.parse(prompt);
                if verbose {
                    match &proposal {
                        Ok(proposal) => println!("      turn {turns}: {}", proposal.command_line()),
                        Err(error) => println!("      turn {turns}: error {error}"),
                    }
                }
                proposal
            })
            .map(|assessed| chat::plan(&case.text, &assessed, &catalog, &now));
            let ms = clock.elapsed().as_millis();
            latencies.push(ms);
            let verdict = result.and_then(|plan| judge(case, &plan));
            if verdict.is_ok() {
                passed += 1;
            }
            println!(
                "{:<4} {ms:>5} ms {turns} turn(s)  {}{}",
                if verdict.is_ok() { "ok" } else { "MISS" },
                case.text,
                verdict
                    .err()
                    .map(|why| format!("  -> {why}"))
                    .unwrap_or_default()
            );
        }
        latencies.sort_unstable();
        println!(
            "{passed}/{} cases, median {} ms, max {} ms",
            set.cases.len(),
            latencies[latencies.len() / 2],
            latencies.last().copied().unwrap_or_default()
        );
    }
    Ok(())
}

#[test]
#[ignore = "asks real models; set OPENRIZE_BENCH_PROVIDERS and OPENRIZE_ML_SIDECAR, and OPENRIZE_BENCH_VERBOSE to print each answer"]
fn chat_golden_set() {
    if let Err(error) = run() {
        panic!("chat benchmark failed: {error}");
    }
}
