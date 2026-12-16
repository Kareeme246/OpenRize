pub mod accounts;
pub mod activity;
pub mod ai;
pub mod capture;
pub mod categories;
pub mod data_location;
pub mod entry_builder;
pub mod ipc;
pub mod migrations;
pub mod models;
pub mod palette;
pub mod paths;
mod pattern;
pub mod private_fs;
pub mod projects;
pub mod protocol;
pub mod reports;
pub mod rpc;
pub mod settings;
pub mod state;
pub mod timers;
#[cfg(any(windows, test))]
pub mod user_path;

pub const APP_IDENTIFIER: &str = "com.offlinestudios.openrize";

use models::TimeEntry;
use rusqlite::{params_from_iter, types::Value, Connection, Row};
use serde::{Deserialize, Serialize};

pub const NONE: &str = "none";
pub const MAX_QUERY_ROWS: u32 = 5_000;
const MAX_SEARCH_TERMS: usize = 8;

pub const APP_KEY: &str = "COALESCE(NULLIF(s.domain, ''), s.app)";
fn err(error: rusqlite::Error) -> String {
    error.to_string()
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct EntryFilter {
    pub start_ms: u64,
    pub end_ms: u64,
    pub category_id: Option<String>,
    pub project_id: Option<String>,
    pub client_id: Option<String>,
    pub app: Option<String>,
    pub status: Option<String>,
    pub billable: Option<bool>,
    pub search: Option<String>,
}

pub struct Clause {
    pub sql: String,
    pub params: Vec<Value>,
}

fn id_condition(column: &str, value: &Option<String>, sql: &mut Vec<String>, out: &mut Vec<Value>) {
    match value.as_deref() {
        None | Some("") => {}
        Some(NONE) => sql.push(format!("{column} IS NULL")),
        Some(id) => {
            sql.push(format!("{column} = ?"));
            out.push(id.to_string().into());
        }
    }
}

fn search_terms(search: &str) -> Vec<String> {
    search
        .split_whitespace()
        .map(|term| term.replace('%', ""))
        .filter(|term| !term.is_empty())
        .take(MAX_SEARCH_TERMS)
        .collect()
}

impl EntryFilter {
    pub fn clause(&self) -> Result<Clause, String> {
        if self.end_ms > i64::MAX as u64 {
            return Err("range exceeds the supported timestamp".to_string());
        }
        if self.end_ms <= self.start_ms {
            return Err("the range must end after it starts".to_string());
        }
        let mut sql = vec![
            "te.deleted_at IS NULL".to_string(),
            "te.started_at >= ?".to_string(),
            "te.started_at < ?".to_string(),
        ];
        let mut values: Vec<Value> =
            vec![(self.start_ms as i64).into(), (self.end_ms as i64).into()];

        id_condition("te.category_id", &self.category_id, &mut sql, &mut values);
        id_condition("te.project_id", &self.project_id, &mut sql, &mut values);
        id_condition("p.client_id", &self.client_id, &mut sql, &mut values);

        if let Some(app) = self.app.as_deref().filter(|app| !app.is_empty()) {
            sql.push(format!(
                "EXISTS (SELECT 1 FROM segments s WHERE s.entry_id = te.id AND s.kind != 'break' AND {APP_KEY} = ?)"
            ));
            values.push(app.to_string().into());
        }
        match self.status.as_deref() {
            None | Some("") => {}
            Some("approved") => sql.push("te.status = 'approved'".to_string()),
            Some("pending") => sql.push("te.status != 'approved'".to_string()),
            Some(other) => return Err(format!("unknown status filter {other}")),
        }
        if let Some(billable) = self.billable {
            sql.push("te.billable = ?".to_string());
            values.push((billable as i64).into());
        }
        for term in search_terms(self.search.as_deref().unwrap_or("")) {
            let pattern = format!("%{term}%");
            sql.push(
                "(te.description LIKE ? OR te.id IN (
                   SELECT s.entry_id FROM segments s
                   WHERE s.entry_id IS NOT NULL
                     AND s.id IN (SELECT rowid FROM segments_fts WHERE title LIKE ?)))"
                    .to_string(),
            );
            values.push(pattern.clone().into());
            values.push(pattern.into());
        }

        Ok(Clause {
            sql: sql.join(" AND "),
            params: values,
        })
    }
}

pub fn time_entry_from_row(row: &Row<'_>) -> rusqlite::Result<TimeEntry> {
    Ok(TimeEntry {
        id: row.get(0)?,
        started_at: row.get::<_, i64>(1)? as u64,
        ended_at: row.get::<_, i64>(2)? as u64,
        description: row.get(3)?,
        category_id: row.get(4)?,
        project_id: row.get(5)?,
        status: row.get(6)?,
        approved_by: row.get(7)?,
        source: row.get(8)?,
        billable: row.get::<_, i64>(9)? != 0,
        invoice_id: row.get(10)?,
        created_at: row.get::<_, i64>(11)? as u64,
        updated_at: row.get::<_, i64>(12)? as u64,
        deleted_at: row.get::<_, Option<i64>>(13)?.map(|v| v as u64),
        description_origin: row.get(14)?,
        ai: None,
        dominant_app: None,
    })
}

pub fn query_entries(
    conn: &Connection,
    filter: &EntryFilter,
    limit: u32,
) -> Result<Vec<TimeEntry>, String> {
    let clause = filter.clause()?;
    let mut values = clause.params;
    values.push((limit.clamp(1, MAX_QUERY_ROWS) as i64).into());
    let mut stmt = conn
        .prepare(&format!(
            "SELECT te.id, te.started_at, te.ended_at, te.description, te.category_id, te.project_id,
                    te.status, te.approved_by, te.source, te.billable, te.invoice_id, te.created_at,
                    te.updated_at, te.deleted_at, te.description_origin
             FROM time_entries te LEFT JOIN projects p ON p.id = te.project_id
             WHERE {}
             ORDER BY te.started_at DESC, te.id ASC
             LIMIT ?;",
            clause.sql
        ))
        .map_err(err)?;
    let rows = stmt
        .query_map(params_from_iter(values), time_entry_from_row)
        .map_err(err)?;
    let entries: Vec<TimeEntry> = rows.collect::<rusqlite::Result<_>>().map_err(err)?;

    Ok(entries)
}
