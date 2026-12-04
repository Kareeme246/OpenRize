use super::*;
use chrono::{Local, TimeZone};

const MIN: u64 = 60_000;

fn day_at(day: u32, hour: u32, minute: u32, second: u32) -> u64 {
    Local
        .with_ymd_and_hms(2026, 6, day, hour, minute, second)
        .earliest()
        .expect("local time")
        .timestamp_millis() as u64
}

fn at(hour: u32, minute: u32) -> u64 {
    day_at(15, hour, minute, 0)
}

fn midnight() -> u64 {
    day_at(16, 0, 0, 0)
}

fn open() -> (&'static str, u64, u64) {
    ("open", at(10, 20), at(10, 40))
}

fn store_of(entries: &[(&str, u64, u64)]) -> ActivityStore {
    let store = ActivityStore::from_conn(Connection::open_in_memory().expect("in-memory db"))
        .expect("schema");
    for (id, started, ended) in entries {
        store
            .conn()
            .execute(
                "INSERT INTO time_entries (id, started_at, ended_at, description, created_at, updated_at, source)
                 VALUES (?1, ?2, ?3, ?1, 1, 1, 'auto');",
                params![id, *started as i64, *ended as i64],
            )
            .expect("entry");
    }
    store
}

fn candidates(store: &ActivityStore, id: &str) -> MergeCandidates {
    store.get_entry_detail(id).expect("detail").merge
}

fn sides(merge: &MergeCandidates) -> (Option<&str>, Option<u64>, Option<&str>, Option<u64>) {
    (
        merge.prev.as_ref().map(|entry| entry.id.as_str()),
        merge.prev_gap_ms,
        merge.next.as_ref().map(|entry| entry.id.as_str()),
        merge.next_gap_ms,
    )
}

#[test]
fn the_tolerance_is_sent_with_the_candidates() {
    let store = store_of(&[open()]);
    let merge = candidates(&store, "open");
    assert_eq!(merge.max_gap_ms, MERGE_GAP_MS);
    assert_eq!(MERGE_GAP_MS, 5 * MIN);
    assert_eq!(sides(&merge), (None, None, None, None));
}

#[test]
fn an_entry_that_abuts_on_either_side_is_a_neighbour() {
    let store = store_of(&[
        ("before", at(10, 0), at(10, 20)),
        open(),
        ("after", at(10, 40), at(11, 0)),
    ]);
    assert_eq!(
        sides(&candidates(&store, "open")),
        (Some("before"), Some(0), Some("after"), Some(0))
    );
}

#[test]
fn a_gap_inside_or_at_the_tolerance_is_a_neighbour() {
    let store = store_of(&[
        ("before", at(9, 55), at(10, 17)),
        open(),
        ("after", at(10, 40) + MERGE_GAP_MS, at(11, 0)),
    ]);
    assert_eq!(
        sides(&candidates(&store, "open")),
        (
            Some("before"),
            Some(3 * MIN),
            Some("after"),
            Some(MERGE_GAP_MS)
        )
    );
}

#[test]
fn a_gap_beyond_the_tolerance_is_not_a_neighbour() {
    let store = store_of(&[
        ("before", at(10, 0), at(10, 20) - MERGE_GAP_MS - 1),
        open(),
        ("after", at(10, 40) + MERGE_GAP_MS + 1, at(11, 0)),
    ]);
    assert_eq!(sides(&candidates(&store, "open")), (None, None, None, None));
}

#[test]
fn an_overlap_is_a_neighbour_with_no_gap_from_either_side() {
    let store = store_of(&[
        ("after", at(10, 40) - 5_000, at(11, 0)),
        open(),
        ("before", at(9, 30), at(10, 20) + 8_000),
    ]);
    assert_eq!(
        sides(&candidates(&store, "open")),
        (Some("before"), Some(0), Some("after"), Some(0))
    );
    assert_eq!(sides(&candidates(&store, "after")).0, Some("open"));
}

#[test]
fn an_entry_inside_another_or_around_it_is_a_neighbour() {
    let store = store_of(&[open(), ("inside", at(10, 25), at(10, 30))]);
    assert_eq!(sides(&candidates(&store, "open")).2, Some("inside"));
    let store = store_of(&[open(), ("around", at(10, 0), at(11, 0))]);
    assert_eq!(sides(&candidates(&store, "open")).0, Some("around"));
}

#[test]
fn an_overlap_on_one_side_does_not_widen_the_other_side() {
    let store = store_of(&[
        ("overlapping", at(10, 30), at(11, 0)),
        ("too_far", at(9, 0), at(10, 20) - MERGE_GAP_MS - 1),
        open(),
    ]);
    assert_eq!(
        sides(&candidates(&store, "open")),
        (None, None, Some("overlapping"), Some(0))
    );
}

#[test]
fn the_closest_neighbour_on_a_side_wins() {
    let store = store_of(&[
        ("gapped", at(10, 43), at(11, 0)),
        ("overlapping", at(10, 39), at(11, 0)),
        open(),
    ]);
    let merge = candidates(&store, "open");
    assert_eq!(
        (sides(&merge).2, sides(&merge).3),
        (Some("overlapping"), Some(0))
    );
    let store = store_of(&[
        ("far", at(10, 44), at(10, 50)),
        ("near", at(10, 42), at(10, 50)),
        open(),
    ]);
    let merge = candidates(&store, "open");
    assert_eq!(
        (sides(&merge).2, sides(&merge).3),
        (Some("near"), Some(2 * MIN))
    );
}

#[test]
fn midnight_bounds_every_neighbour() {
    let midnight = midnight();
    let store = store_of(&[
        ("late", midnight - 5 * MIN, midnight + 5 * MIN),
        ("early", midnight - 2 * MIN, midnight + 10 * MIN),
    ]);
    assert_eq!(sides(&candidates(&store, "late")).2, None);
    assert_eq!(sides(&candidates(&store, "early")).0, None);

    let store = store_of(&[
        ("evening", midnight - 60 * MIN, midnight),
        ("late", midnight - 10 * MIN, midnight - MIN),
    ]);
    assert_eq!(sides(&candidates(&store, "evening")).2, Some("late"));

    let store = store_of(&[
        ("late", midnight - 2 * MIN, midnight - MIN),
        ("early", midnight + MIN, midnight + 5 * MIN),
    ]);
    assert_eq!(sides(&candidates(&store, "late")), (None, None, None, None));
    assert_eq!(
        sides(&candidates(&store, "early")),
        (None, None, None, None)
    );

    let store = store_of(&[
        ("earlier", midnight - 8 * MIN, midnight - 6 * MIN),
        ("late", midnight - 5 * MIN, midnight - 3 * MIN),
    ]);
    assert_eq!(
        sides(&candidates(&store, "late")),
        (Some("earlier"), Some(MIN), None, None)
    );
}

#[test]
fn a_deleted_entry_is_never_a_neighbour() {
    let store = store_of(&[open(), ("after", at(10, 40), at(11, 0))]);
    store
        .conn()
        .execute(
            "UPDATE time_entries SET deleted_at = 1 WHERE id = 'after';",
            [],
        )
        .unwrap();
    assert_eq!(sides(&candidates(&store, "open")).2, None);
}

#[test]
fn every_candidate_offered_is_one_the_store_merges() {
    let entries = [
        ("before", at(9, 55), at(10, 17)),
        open(),
        ("after", at(10, 39), at(11, 0)),
        ("far", at(11, 6), at(11, 20)),
    ];
    for (id, _, _) in entries {
        let merge = candidates(&store_of(&entries), id);
        for other in [merge.prev, merge.next].into_iter().flatten() {
            let mut store = store_of(&entries);
            assert!(
                store.merge_time_entries(id, &other.id, 1).is_ok(),
                "{id} with {}",
                other.id
            );
        }
    }
}
