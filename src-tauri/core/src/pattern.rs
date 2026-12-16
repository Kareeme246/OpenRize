use std::sync::LazyLock;

use regex::Regex;

pub(crate) type Pattern = LazyLock<Result<Regex, regex::Error>>;

pub(crate) fn matches(pattern: &Pattern, text: &str) -> bool {
    pattern.as_ref().is_ok_and(|re| re.is_match(text))
}

#[cfg(test)]
mod tests {
    use super::*;

    static DIGITS: Pattern = LazyLock::new(|| Regex::new(r"^\d+$"));
    static BROKEN: Pattern = LazyLock::new(|| Err(regex::Error::Syntax("unclosed group".into())));

    #[test]
    fn a_pattern_that_does_not_compile_matches_nothing() {
        assert!(matches(&DIGITS, "42"));
        assert!(!matches(&DIGITS, "4a"));
        assert!(BROKEN.is_err());
        assert!(!matches(&BROKEN, "("));
    }
}
