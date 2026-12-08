pub mod arbiter;
pub mod calibration;
pub mod chat;
pub mod knn;
pub mod prompt;
pub mod rules;
pub mod store;

use serde::{Deserialize, Serialize};

pub const FIELD_CATEGORY: &str = "category";
pub const FIELD_PROJECT: &str = "project";

pub const PREFILL_THRESHOLD: f64 = 0.60;
pub const HIGH_THRESHOLD: f64 = 0.85;
pub const COLD_START_OUTCOMES: u32 = 50;
pub const COLD_START_CAP: f64 = 0.90;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Band {
    High,
    Medium,
    Low,
}

impl Band {
    pub fn of(confidence: f64) -> Self {
        if confidence >= HIGH_THRESHOLD {
            Band::High
        } else if confidence >= PREFILL_THRESHOLD {
            Band::Medium
        } else {
            Band::Low
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Field {
    Category,
    Project,
}

impl Field {
    pub fn as_str(self) -> &'static str {
        match self {
            Field::Category => FIELD_CATEGORY,
            Field::Project => FIELD_PROJECT,
        }
    }

    pub fn parse(value: &str) -> Result<Self, String> {
        match value {
            FIELD_CATEGORY => Ok(Field::Category),
            FIELD_PROJECT => Ok(Field::Project),
            other => Err(format!("unknown suggestion field {other}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_confidence_is_prefilled_from_the_medium_band_up() {
        assert_eq!(Band::of(0.0), Band::Low);
        assert_eq!(Band::of(PREFILL_THRESHOLD - 0.001), Band::Low);
        assert_eq!(Band::of(PREFILL_THRESHOLD), Band::Medium);
        assert_eq!(Band::of(HIGH_THRESHOLD - 0.001), Band::Medium);
        assert_eq!(Band::of(HIGH_THRESHOLD), Band::High);
        assert_eq!(Band::of(1.0), Band::High);
        assert_eq!(serde_json::to_value(Band::Low).unwrap(), "low");
    }
}
