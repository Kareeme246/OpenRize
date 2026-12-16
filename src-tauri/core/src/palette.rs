use std::sync::LazyLock;

pub static PALETTE: LazyLock<Vec<String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../src/lib/palette.json")).unwrap_or_default()
});

pub fn pick(index: usize) -> String {
    PALETTE
        .get(index % PALETTE.len().max(1))
        .cloned()
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_palette_is_the_shared_file_of_distinct_hex_colours() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../src/lib/palette.json");
        let file: Vec<String> =
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        assert_eq!(*PALETTE, file);
        assert_eq!(PALETTE.len(), 10);
        for colour in PALETTE.iter() {
            assert!(
                colour.len() == 7
                    && colour.starts_with('#')
                    && colour[1..].chars().all(|c| c.is_ascii_hexdigit()),
                "{colour}"
            );
        }
        let mut distinct = PALETTE.clone();
        distinct.sort();
        distinct.dedup();
        assert_eq!(distinct.len(), PALETTE.len());
    }
}
