use shootnote_core::page_merge::{merge_pages, PageVersion};
use std::collections::HashMap;

fn text(s: &str) -> Option<String> {
    (s != "-").then(|| s.to_owned())
}
fn number(s: &str) -> Option<f64> {
    (s != "-").then(|| s.parse().unwrap())
}
fn parse(raw: &str) -> Vec<PageVersion> {
    if raw == "-" {
        return Vec::new();
    }
    raw.split('|')
        .map(|entry| {
            let f: Vec<_> = entry.split(',').collect();
            PageVersion {
                id: f[0].to_owned(),
                updated_at: f[1].parse().unwrap(),
                order: f[2].parse().unwrap(),
                height: number(f[3]),
                width: number(f[4]),
                orientation: text(f[5]),
                paper_size: text(f[6]),
                template: text(f[7]),
                background: text(f[8]),
                blob: text(f[9]),
                source_tag: f[10].to_owned(),
            }
        })
        .collect()
}
#[test]
fn matches_typescript_page_fields() {
    let Ok(path) = std::env::var("SHOOTNOTE_PAGE_MERGE_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        return;
    };
    let reference = std::fs::read_to_string(path).unwrap();
    let expected: HashMap<_, _> = reference
        .lines()
        .map(|line| line.split_once('\t').unwrap())
        .collect();
    let source = include_str!("../../../tests/fixtures/page-merge-input.tsv");
    let mut count = 0;
    for line in source.lines().filter(|line| !line.starts_with('#')) {
        let f: Vec<_> = line.split('\t').collect();
        let mut actual = merge_pages(&parse(f[1]), &parse(f[2])).unwrap();
        let mut target = parse(expected[f[0]]);
        actual.sort_by(|a, b| a.id.cmp(&b.id));
        target.sort_by(|a, b| a.id.cmp(&b.id));
        assert_eq!(actual, target, "{}", f[0]);
        count += 1;
    }
    assert_eq!(count, 16);
    assert_eq!(count, expected.len());
}
