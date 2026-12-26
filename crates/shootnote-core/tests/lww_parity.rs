use shootnote_core::lww::{merge_by_id, MergeSource, VersionedId};
use std::collections::HashMap;

fn parse(raw: &str) -> Vec<VersionedId<'_>> {
    if raw == "-" {
        return Vec::new();
    }
    raw.split(';')
        .map(|entry| {
            let fields: Vec<_> = entry.split(',').collect();
            VersionedId {
                id: fields[0],
                updated_at: fields[1].parse().unwrap(),
            }
        })
        .collect()
}

#[test]
fn matches_typescript_lww_order_and_winners() {
    let Ok(path) = std::env::var("SHOOTNOTE_LWW_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        eprintln!("Set SHOOTNOTE_LWW_FIXTURES for live parity");
        return;
    };
    let reference = std::fs::read_to_string(path).unwrap();
    let expected: HashMap<_, _> = reference
        .lines()
        .map(|line| line.split_once('\t').unwrap())
        .collect();
    let source = include_str!("../../../tests/fixtures/lww-input.tsv");
    let mut count = 0;
    for line in source.lines().filter(|line| !line.starts_with('#')) {
        let f: Vec<_> = line.split('\t').collect();
        let actual = merge_by_id(&parse(f[1]), &parse(f[2])).unwrap();
        let target: Vec<_> = if expected[f[0]] == "-" {
            Vec::new()
        } else {
            expected[f[0]]
                .split(',')
                .map(|s| {
                    let index = s[1..].parse().unwrap();
                    if s.starts_with('L') {
                        MergeSource::Local(index)
                    } else {
                        MergeSource::Remote(index)
                    }
                })
                .collect()
        };
        assert_eq!(actual, target, "{}", f[0]);
        count += 1;
    }
    assert_eq!(count, 16);
    assert_eq!(count, expected.len());
}
