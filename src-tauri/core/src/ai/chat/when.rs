use chrono::{Datelike, Days, NaiveDate, Weekday};

pub const MINUTE: u64 = 60_000;
pub const HOUR: u64 = 60 * MINUTE;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Part {
    Morning,
    Afternoon,
    Evening,
    Night,
}

impl Part {
    pub fn hours(self) -> (u32, u32) {
        match self {
            Part::Morning => (8, 12),
            Part::Afternoon => (12, 17),
            Part::Evening => (17, 21),
            Part::Night => (21, 24),
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Part::Morning => "morning",
            Part::Afternoon => "afternoon",
            Part::Evening => "evening",
            Part::Night => "night",
        }
    }

    fn meridiem(self) -> Meridiem {
        match self {
            Part::Morning => Meridiem::Am,
            _ => Meridiem::Pm,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Meridiem {
    Am,
    Pm,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Clock {
    pub hour: u32,
    pub minute: u32,
    pub meridiem: Option<Meridiem>,
}

impl Clock {
    fn fixed(hour: u32, minute: u32) -> Self {
        Self {
            hour,
            minute,
            meridiem: None,
        }
    }

    pub fn is_ambiguous(self) -> bool {
        self.meridiem.is_none() && (1..=11).contains(&self.hour)
    }

    pub fn minutes_with(self, meridiem: Meridiem) -> u32 {
        let hour = match (self.meridiem, self.is_ambiguous()) {
            (Some(own), _) => twenty_four(own, self.hour),
            (None, true) => twenty_four(meridiem, self.hour),
            (None, false) => self.hour,
        };
        hour * 60 + self.minute
    }

    pub fn minutes(self) -> Option<u32> {
        if self.is_ambiguous() {
            None
        } else {
            Some(self.minutes_with(Meridiem::Am))
        }
    }
}

fn twenty_four(meridiem: Meridiem, hour: u32) -> u32 {
    match (meridiem, hour) {
        (Meridiem::Am, 12) => 0,
        (Meridiem::Pm, hour) if hour < 12 => hour + 12,
        (_, hour) => hour,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Point {
    Clock(Clock),
    Now,
    Ago(u64),
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Reading {
    pub day: Option<NaiveDate>,
    pub part: Option<Part>,
    pub start: Option<Point>,
    pub end: Option<Point>,
    pub length: Option<u64>,
    pub unread: Vec<String>,
    pub conflict: bool,
}

impl Reading {
    pub fn is_empty(&self) -> bool {
        self.day.is_none()
            && self.part.is_none()
            && self.start.is_none()
            && self.end.is_none()
            && self.length.is_none()
    }

    fn set<T: PartialEq + Copy>(slot: &mut Option<T>, value: T, conflict: &mut bool) {
        match slot {
            Some(existing) if *existing != value => *conflict = true,
            _ => *slot = Some(value),
        }
    }

    fn day(&mut self, value: NaiveDate) {
        Self::set(&mut self.day, value, &mut self.conflict);
    }

    fn part(&mut self, value: Part) {
        Self::set(&mut self.part, value, &mut self.conflict);
    }

    fn start(&mut self, value: Point) {
        Self::set(&mut self.start, value, &mut self.conflict);
    }

    fn end(&mut self, value: Point) {
        Self::set(&mut self.end, value, &mut self.conflict);
    }

    fn length(&mut self, value: u64) {
        Self::set(&mut self.length, value, &mut self.conflict);
    }
}

const FILLER: &[&str] = &[
    "on", "at", "the", "for", "of", "in", "this", "and", "from", "a", "an", "around", "about",
    "between", "since", "until", "till", "til", "to", "through", "by", "during", "spent",
];

const POINT_BEFORE: &[&str] = &["at", "from", "since", "between", "around", "about"];
const END_BEFORE: &[&str] = &["until", "till", "til", "to", "through", "by"];
const RANGE: &[&str] = &["to", "until", "till", "til", "through", "and"];

pub fn read(words: &str, today: NaiveDate) -> Reading {
    let tokens = tokenize(words);
    let mut reading = Reading::default();
    let mut i = 0;
    while i < tokens.len() {
        let token = tokens[i].as_str();
        let before = i.checked_sub(1).map(|j| tokens[j].as_str());
        if let Some((length, used)) = duration(&tokens[i..]) {
            if tokens.get(i + used).map(String::as_str) == Some("ago") {
                reading.start(Point::Ago(length));
                i += used + 1;
                continue;
            }
            if matches!(before, Some("last" | "past")) {
                reading.end(Point::Now);
            }
            reading.length(length);
            i += used;
            continue;
        }
        if let Some(unit_ms) = unit(token).filter(|_| matches!(before, Some("last" | "past"))) {
            reading.end(Point::Now);
            reading.length(unit_ms);
            i += 1;
            continue;
        }
        if let Some((day, part, used)) = day_words(&tokens[i..], today) {
            if let Some(day) = day {
                reading.day(day);
            }
            if let Some(part) = part {
                reading.part(part);
            }
            i += used;
            continue;
        }
        if let Some(part) = part_word(token) {
            reading.part(part);
            i += 1;
            continue;
        }
        if token == "now" {
            if before == Some("since") {
                reading.unread.push(token.to_string());
            } else {
                reading.end(Point::Now);
            }
            i += 1;
            continue;
        }
        let bare =
            before.is_some_and(|word| POINT_BEFORE.contains(&word) || END_BEFORE.contains(&word));
        if let Some((first, used)) = clock(&tokens[i..], bare) {
            let mut next = i + used;
            let range_word = tokens.get(next).map(String::as_str);
            let joins = range_word.is_some_and(|word| {
                RANGE.contains(&word) && (word != "and" || before == Some("between"))
            });
            let second = joins.then(|| point(&tokens[next + 1..])).flatten();
            match second {
                Some((second, used)) => {
                    reading.start(Point::Clock(first));
                    reading.end(second);
                    next += 1 + used;
                }
                None if before.is_some_and(|word| END_BEFORE.contains(&word)) => {
                    reading.end(Point::Clock(first));
                }
                None => {
                    reading.start(Point::Clock(first));
                    if before == Some("since") {
                        reading.end(Point::Now);
                    }
                }
            }
            i = next;
            continue;
        }
        if FILLER.contains(&token) || matches!(token, "last" | "past") {
            i += 1;
            continue;
        }
        reading.unread.push(token.to_string());
        i += 1;
    }
    reading
}

fn tokenize(words: &str) -> Vec<String> {
    let lowered = words
        .to_lowercase()
        .replace(['\u{2013}', '\u{2014}'], " to ")
        .replace(['\u{2019}', '\u{2018}'], "'")
        .replace("o'clock", " oclock")
        .replace("a.m.", "am")
        .replace("p.m.", "pm");
    let mut tokens = Vec::new();
    for raw in lowered.split(|c: char| c.is_whitespace() || c == ',' || c == ';') {
        let token = raw.trim_matches(|c: char| !c.is_alphanumeric() && c != ':');
        if token.is_empty() {
            continue;
        }
        match token.split_once('-') {
            Some((left, right))
                if left.ends_with(|c: char| c.is_ascii_digit())
                    && right.starts_with(|c: char| c.is_ascii_digit()) =>
            {
                tokens.push(left.to_string());
                tokens.push("to".to_string());
                tokens.push(right.to_string());
            }
            Some((left, right)) if number_word(left).is_some() && number_word(right).is_some() => {
                tokens.push(left.to_string());
                tokens.push(right.to_string());
            }
            _ => tokens.push(token.to_string()),
        }
    }
    tokens
}

fn unit(word: &str) -> Option<u64> {
    match word {
        "m" | "min" | "mins" | "minute" | "minutes" => Some(MINUTE),
        "h" | "hr" | "hrs" | "hour" | "hours" => Some(HOUR),
        _ => None,
    }
}

fn number_word(word: &str) -> Option<u64> {
    const SMALL: &[&str] = &[
        "zero",
        "one",
        "two",
        "three",
        "four",
        "five",
        "six",
        "seven",
        "eight",
        "nine",
        "ten",
        "eleven",
        "twelve",
        "thirteen",
        "fourteen",
        "fifteen",
        "sixteen",
        "seventeen",
        "eighteen",
        "nineteen",
    ];
    const TENS: &[&str] = &[
        "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
    ];
    if let Some(index) = SMALL.iter().position(|small| *small == word) {
        return Some(index as u64);
    }
    TENS.iter()
        .position(|tens| *tens == word)
        .map(|index| (index as u64 + 2) * 10)
}

fn amount(tokens: &[String]) -> Option<(f64, usize)> {
    let first = tokens.first()?.as_str();
    if matches!(first, "a" | "an") {
        return Some((1.0, 1));
    }
    if let Ok(value) = first.parse::<f64>() {
        return (value.is_finite() && value > 0.0).then_some((value, 1));
    }
    let value = number_word(first)?;
    if value >= 20 && value.is_multiple_of(10) {
        if let Some(ones) = tokens.get(1).and_then(|word| number_word(word)) {
            if (1..10).contains(&ones) {
                return Some(((value + ones) as f64, 2));
            }
        }
    }
    Some((value as f64, 1))
}

fn compact(token: &str) -> Option<u64> {
    let digits_end = token.find(|c: char| !(c.is_ascii_digit() || c == '.'))?;
    let (number, rest) = token.split_at(digits_end);
    let value: f64 = number.parse().ok()?;
    if !value.is_finite() || value <= 0.0 {
        return None;
    }
    let unit_end = rest
        .find(|c: char| c.is_ascii_digit())
        .unwrap_or(rest.len());
    let (unit_word, tail) = rest.split_at(unit_end);
    let unit_ms = unit(unit_word)?;
    let mut total = (value * unit_ms as f64).round() as u64;
    if !tail.is_empty() {
        if unit_ms != HOUR {
            return None;
        }
        let minutes_end = tail
            .find(|c: char| !c.is_ascii_digit())
            .unwrap_or(tail.len());
        let (minutes, suffix) = tail.split_at(minutes_end);
        if !(suffix.is_empty() || unit(suffix) == Some(MINUTE)) {
            return None;
        }
        let minutes: u64 = minutes.parse().ok()?;
        if minutes >= 60 {
            return None;
        }
        total += minutes * MINUTE;
    }
    Some(total)
}

fn words_at(tokens: &[String], expected: &[&str]) -> bool {
    tokens.len() >= expected.len()
        && tokens
            .iter()
            .zip(expected)
            .all(|(token, expected)| token == expected)
}

pub fn duration(tokens: &[String]) -> Option<(u64, usize)> {
    for (phrase, length) in [
        (&["half", "an", "hour"][..], 30 * MINUTE),
        (&["half", "hour"][..], 30 * MINUTE),
        (&["a", "half", "hour"][..], 30 * MINUTE),
        (&["a", "quarter", "of", "an", "hour"][..], 15 * MINUTE),
        (&["quarter", "of", "an", "hour"][..], 15 * MINUTE),
        (&["a", "quarter", "hour"][..], 15 * MINUTE),
        (&["quarter", "hour"][..], 15 * MINUTE),
    ] {
        if words_at(tokens, phrase) {
            return Some((length, phrase.len()));
        }
    }
    if let Some(length) = tokens.first().and_then(|token| compact(token)) {
        let mut used = 1;
        let mut total = length;
        if length.is_multiple_of(HOUR) {
            if let Some(minutes) = tokens.get(1).and_then(|token| compact(token)) {
                if minutes < HOUR {
                    total += minutes;
                    used += 1;
                }
            }
        }
        return Some((total, used));
    }
    let (value, mut used) = amount(tokens)?;
    let mut value = value;
    if words_at(&tokens[used..], &["and", "a", "half"]) {
        value += 0.5;
        used += 3;
    }
    let unit_ms = unit(tokens.get(used)?)?;
    used += 1;
    let mut total = (value * unit_ms as f64).round() as u64;
    if unit_ms == HOUR {
        if words_at(&tokens[used..], &["and", "a", "half"]) {
            total += 30 * MINUTE;
            used += 3;
        } else {
            let skip = usize::from(tokens.get(used).map(String::as_str) == Some("and"));
            let rest = &tokens[used + skip..];
            if let Some((minutes, extra)) = amount(rest) {
                if rest.get(extra).and_then(|word| unit(word)) == Some(MINUTE) && minutes < 60.0 {
                    total += (minutes * MINUTE as f64).round() as u64;
                    used += skip + extra + 1;
                }
            }
        }
    }
    Some((total, used))
}

fn weekday(word: &str) -> Option<Weekday> {
    Some(match word {
        "monday" | "mon" => Weekday::Mon,
        "tuesday" | "tue" | "tues" => Weekday::Tue,
        "wednesday" | "wed" => Weekday::Wed,
        "thursday" | "thu" | "thur" | "thurs" => Weekday::Thu,
        "friday" | "fri" => Weekday::Fri,
        "saturday" | "sat" => Weekday::Sat,
        "sunday" | "sun" => Weekday::Sun,
        _ => return None,
    })
}

fn days_back(today: NaiveDate, day: Weekday, at_least_one: bool) -> NaiveDate {
    let back = (7 + today.weekday().num_days_from_monday() - day.num_days_from_monday()) % 7;
    let back = if back == 0 && at_least_one { 7 } else { back };
    today - Days::new(u64::from(back))
}

type DayWords = (Option<NaiveDate>, Option<Part>, usize);

fn day_words(tokens: &[String], today: NaiveDate) -> Option<DayWords> {
    let first = tokens.first()?.as_str();
    let second = tokens.get(1).map(String::as_str);
    let yesterday = today - Days::new(1);
    Some(match (first, second) {
        ("today", _) => (Some(today), None, 1),
        ("tonight", _) => (Some(today), Some(Part::Night), 1),
        ("yesterday", _) => (Some(yesterday), None, 1),
        ("last", Some("night")) => (Some(yesterday), Some(Part::Night), 2),
        ("last", Some(word)) => (Some(days_back(today, weekday(word)?, true)), None, 2),
        (word, _) => (Some(days_back(today, weekday(word)?, false)), None, 1),
    })
}

fn part_word(word: &str) -> Option<Part> {
    Some(match word {
        "morning" => Part::Morning,
        "afternoon" => Part::Afternoon,
        "evening" => Part::Evening,
        "night" => Part::Night,
        _ => return None,
    })
}

fn meridiem(word: &str) -> Option<Meridiem> {
    match word {
        "am" => Some(Meridiem::Am),
        "pm" => Some(Meridiem::Pm),
        _ => None,
    }
}

fn clock(tokens: &[String], bare_allowed: bool) -> Option<(Clock, usize)> {
    let token = tokens.first()?.as_str();
    match token {
        "noon" | "midday" => return Some((Clock::fixed(12, 0), 1)),
        "midnight" => return Some((Clock::fixed(0, 0), 1)),
        _ => {}
    }
    let digits_end = token
        .find(|c: char| !(c.is_ascii_digit() || c == ':' || c == '.'))
        .unwrap_or(token.len());
    let (time, suffix) = token.split_at(digits_end);
    let (hour_text, minute_text) = match time.split_once([':', '.']) {
        Some((hour, minute)) => (hour, Some(minute)),
        None => (time, None),
    };
    if hour_text.is_empty() || hour_text.len() > 2 {
        return None;
    }
    let hour: u32 = hour_text.parse().ok()?;
    let minute: u32 = match minute_text {
        Some(text) if text.len() == 2 => text.parse().ok()?,
        Some(_) => return None,
        None => 0,
    };
    if hour > 23 || minute > 59 {
        return None;
    }
    let mut used = 1;
    let mut marker = if suffix.is_empty() {
        None
    } else {
        Some(meridiem(suffix)?)
    };
    let mut oclock = false;
    if marker.is_none() {
        match tokens.get(1).map(String::as_str) {
            Some(word) if meridiem(word).is_some() => {
                marker = meridiem(word);
                used += 1;
            }
            Some("oclock") => {
                oclock = true;
                used += 1;
            }
            _ => {}
        }
    }
    if marker.is_some() && !(1..=12).contains(&hour) {
        return None;
    }
    let explicit = marker.is_some() || oclock || minute_text.is_some();
    let range_follows = tokens
        .get(used)
        .is_some_and(|word| RANGE.contains(&word.as_str()) && word != "and")
        && tokens
            .get(used + 1)
            .is_some_and(|next| clock(std::slice::from_ref(next), true).is_some() || next == "now");
    if !(explicit || bare_allowed || range_follows) {
        return None;
    }
    let padded = minute_text.is_some() && hour_text.len() == 2 && hour < 10;
    let clock = if marker.is_none() && (hour == 0 || hour >= 13 || padded) {
        Clock::fixed(hour, minute)
    } else if marker.is_none() && hour == 12 {
        Clock::fixed(12, minute)
    } else {
        Clock {
            hour,
            minute,
            meridiem: marker,
        }
    };
    Some((clock, used))
}

fn point(tokens: &[String]) -> Option<(Point, usize)> {
    if tokens.first().map(String::as_str) == Some("now") {
        return Some((Point::Now, 1));
    }
    clock(tokens, true).map(|(clock, used)| (Point::Clock(clock), used))
}

fn opposite(meridiem: Meridiem) -> Meridiem {
    match meridiem {
        Meridiem::Am => Meridiem::Pm,
        Meridiem::Pm => Meridiem::Am,
    }
}

fn in_order(minutes: u32, other: u32, before: bool) -> bool {
    if before {
        minutes < other
    } else {
        minutes > other
    }
}

fn readings(clock: Clock, other: Clock, before: bool, part: Option<Part>) -> Vec<Meridiem> {
    if !clock.is_ambiguous() {
        return vec![Meridiem::Am];
    }
    if let Some(part) = part {
        return vec![part.meridiem()];
    }
    if let Some(other_meridiem) = other.meridiem {
        let other_minutes = other.minutes_with(other_meridiem);
        let same = clock.minutes_with(other_meridiem);
        return vec![if in_order(same, other_minutes, before) {
            other_meridiem
        } else {
            opposite(other_meridiem)
        }];
    }
    if let Some(other_minutes) = other.minutes() {
        let fitting: Vec<Meridiem> = [Meridiem::Am, Meridiem::Pm]
            .into_iter()
            .filter(|meridiem| in_order(clock.minutes_with(*meridiem), other_minutes, before))
            .collect();
        if fitting.len() == 1 {
            return fitting;
        }
    }
    vec![Meridiem::Am, Meridiem::Pm]
}

pub fn resolve_range(start: Clock, end: Clock, part: Option<Part>) -> Vec<(u32, u32)> {
    let mut pairs = Vec::new();
    for start_meridiem in readings(start, end, true, part) {
        let start_minutes = start.minutes_with(start_meridiem);
        let end_readings = if end.is_ambiguous() && start.is_ambiguous() && part.is_none() {
            vec![start_meridiem]
        } else {
            readings(end, start, false, part)
        };
        for end_meridiem in end_readings {
            let end_minutes = end.minutes_with(end_meridiem);
            if end_minutes > start_minutes && !pairs.contains(&(start_minutes, end_minutes)) {
                pairs.push((start_minutes, end_minutes));
            }
        }
    }
    pairs
}

pub fn resolve_clock(clock: Clock, part: Option<Part>) -> Vec<u32> {
    if !clock.is_ambiguous() {
        return vec![clock.minutes_with(Meridiem::Am)];
    }
    match part {
        Some(part) => vec![clock.minutes_with(part.meridiem())],
        None => vec![
            clock.minutes_with(Meridiem::Am),
            clock.minutes_with(Meridiem::Pm),
        ],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn today() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 4).unwrap()
    }

    fn day(day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, day).unwrap()
    }

    fn at(hour: u32, minute: u32, meridiem: Option<Meridiem>) -> Point {
        Point::Clock(Clock {
            hour,
            minute,
            meridiem,
        })
    }

    fn length(words: &str) -> Option<u64> {
        read(words, today()).length
    }

    #[test]
    fn lengths_from_the_table() {
        assert_eq!(length("40 minutes"), Some(40 * MINUTE));
        assert_eq!(length("40 min"), Some(40 * MINUTE));
        assert_eq!(length("40m"), Some(40 * MINUTE));
        assert_eq!(length("1h30"), Some(90 * MINUTE));
        assert_eq!(length("1h 30m"), Some(90 * MINUTE));
        assert_eq!(length("2h"), Some(2 * HOUR));
        assert_eq!(length("1.5 hours"), Some(90 * MINUTE));
        assert_eq!(length("an hour and a half"), Some(90 * MINUTE));
        assert_eq!(length("one and a half hours"), Some(90 * MINUTE));
        assert_eq!(length("half an hour"), Some(30 * MINUTE));
        assert_eq!(length("a quarter of an hour"), Some(15 * MINUTE));
        assert_eq!(length("an hour"), Some(HOUR));
        assert_eq!(length("two hours"), Some(2 * HOUR));
        assert_eq!(length("twenty five minutes"), Some(25 * MINUTE));
        assert_eq!(length("twenty-five minutes"), Some(25 * MINUTE));
        assert_eq!(length("2 hours and 15 minutes"), Some(135 * MINUTE));
        assert_eq!(length("1 hour 20 minutes"), Some(80 * MINUTE));
        assert_eq!(length("a couple of hours"), None);
    }

    #[test]
    fn days_and_parts() {
        let reading = read("yesterday afternoon", today());
        assert_eq!(reading.day, Some(day(3)));
        assert_eq!(reading.part, Some(Part::Afternoon));
        assert!(reading.start.is_none() && reading.unread.is_empty());

        let reading = read("this morning", today());
        assert_eq!((reading.day, reading.part), (None, Some(Part::Morning)));

        assert_eq!(read("friday", today()).day, Some(day(4)));
        assert_eq!(
            read("last friday", today()).day,
            Some(day(4) - Days::new(7))
        );
        assert_eq!(read("on tuesday", today()).day, Some(day(1)));
        assert_eq!(read("last tuesday", today()).day, Some(day(1)));
        let night = read("last night", today());
        assert_eq!((night.day, night.part), (Some(day(3)), Some(Part::Night)));
    }

    #[test]
    fn clocks_and_ranges() {
        let reading = read("yesterday from 2 to 2:40pm", today());
        assert_eq!(reading.day, Some(day(3)));
        assert_eq!(reading.start, Some(at(2, 0, None)));
        assert_eq!(reading.end, Some(at(2, 40, Some(Meridiem::Pm))));

        let reading = read("12 o'clock to now", today());
        assert_eq!(reading.start, Some(Point::Clock(Clock::fixed(12, 0))));
        assert_eq!(reading.end, Some(Point::Now));

        let reading = read("noon until midnight", today());
        assert_eq!(reading.start, Some(Point::Clock(Clock::fixed(12, 0))));
        assert_eq!(reading.end, Some(Point::Clock(Clock::fixed(0, 0))));

        let reading = read("14:00-15:30", today());
        assert_eq!(reading.start, Some(Point::Clock(Clock::fixed(14, 0))));
        assert_eq!(reading.end, Some(Point::Clock(Clock::fixed(15, 30))));

        let reading = read("since 9am", today());
        assert_eq!(reading.start, Some(at(9, 0, Some(Meridiem::Am))));
        assert_eq!(reading.end, Some(Point::Now));

        let reading = read("at 3pm", today());
        assert_eq!(reading.start, Some(at(3, 0, Some(Meridiem::Pm))));
        assert!(reading.end.is_none());

        let reading = read("between 9 and 11", today());
        assert_eq!(reading.start, Some(at(9, 0, None)));
        assert_eq!(reading.end, Some(at(11, 0, None)));

        let reading = read("until now", today());
        assert_eq!((reading.start, reading.end), (None, Some(Point::Now)));
    }

    #[test]
    fn relative_points() {
        let reading = read("40 minutes ago", today());
        assert_eq!(reading.start, Some(Point::Ago(40 * MINUTE)));
        assert!(reading.length.is_none());

        let reading = read("for the last hour", today());
        assert_eq!(reading.length, Some(HOUR));
        assert_eq!(reading.end, Some(Point::Now));
    }

    #[test]
    fn words_outside_the_table_are_not_read() {
        let reading = read("yesterday arvo", today());
        assert_eq!(reading.day, Some(day(3)));
        assert_eq!(reading.unread, vec!["arvo"]);

        let reading = read("after lunch", today());
        assert!(reading.is_empty());
        assert_eq!(reading.unread, vec!["after", "lunch"]);

        let reading = read("2025-02-01T10:00:00", today());
        assert!(reading.start.is_none());
        assert!(!reading.unread.is_empty());
    }

    #[test]
    fn a_bare_number_is_not_a_time_without_a_cue() {
        assert!(read("2", today()).start.is_none());
        assert_eq!(read("at 2", today()).start, Some(at(2, 0, None)));
    }

    #[test]
    fn two_values_for_one_slot_conflict() {
        assert!(read("40 minutes for an hour", today()).conflict);
        assert!(read("today yesterday", today()).conflict);
    }

    #[test]
    fn meridiem_spreads_across_a_range_and_parts_of_the_day() {
        let clock = |hour, meridiem| Clock {
            hour,
            minute: 0,
            meridiem,
        };
        assert_eq!(
            resolve_range(clock(2, None), clock(3, Some(Meridiem::Pm)), None),
            vec![(14 * 60, 15 * 60)]
        );
        assert_eq!(
            resolve_range(clock(11, None), clock(1, Some(Meridiem::Pm)), None),
            vec![(11 * 60, 13 * 60)]
        );
        assert_eq!(
            resolve_range(clock(2, None), clock(3, None), None),
            vec![(2 * 60, 3 * 60), (14 * 60, 15 * 60)]
        );
        assert_eq!(
            resolve_range(clock(2, None), clock(3, None), Some(Part::Afternoon)),
            vec![(14 * 60, 15 * 60)]
        );
        assert_eq!(
            resolve_range(clock(9, None), Clock::fixed(14, 0), None),
            vec![(9 * 60, 14 * 60)]
        );
        assert_eq!(
            resolve_range(Clock::fixed(14, 0), clock(3, None), None),
            vec![(14 * 60, 15 * 60)]
        );
        assert_eq!(
            resolve_range(clock(9, Some(Meridiem::Am)), clock(5, None), None),
            vec![(9 * 60, 17 * 60)]
        );
        assert_eq!(
            resolve_range(clock(11, None), clock(12, Some(Meridiem::Pm)), None),
            vec![(11 * 60, 12 * 60)]
        );
        assert_eq!(resolve_clock(clock(2, None), None), vec![2 * 60, 14 * 60]);
        assert_eq!(
            resolve_clock(clock(9, None), Some(Part::Morning)),
            vec![9 * 60]
        );
    }
}
