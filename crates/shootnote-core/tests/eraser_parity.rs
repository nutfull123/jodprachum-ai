use shootnote_core::{
    eraser::{erase_partially, PartialErase},
    stroke::StrokePoint,
};
use std::collections::HashMap;

fn points(raw: &str) -> Vec<StrokePoint> {
    if raw == "-" {
        return Vec::new();
    }
    raw.split(';')
        .map(|p| {
            let v: Vec<f64> = p.split(',').map(|n| n.parse().unwrap()).collect();
            StrokePoint {
                x: v[0],
                y: v[1],
                pressure: v[2],
            }
        })
        .collect()
}

#[test]
fn matches_typescript_partial_eraser() {
    let Ok(path) = std::env::var("SHOOTNOTE_ERASER_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        eprintln!("Set SHOOTNOTE_ERASER_FIXTURES for live parity");
        return;
    };
    let reference = std::fs::read_to_string(path).unwrap();
    let expected: HashMap<_, _> = reference
        .lines()
        .map(|line| line.split_once('\t').unwrap())
        .collect();
    let source = include_str!("../../../tests/fixtures/eraser-circle-input.tsv");
    let mut count = 0;
    for line in source.lines().filter(|line| !line.starts_with('#')) {
        let f: Vec<_> = line.split('\t').collect();
        let actual = erase_partially(
            &points(f[6]),
            f[1].parse().unwrap(),
            f[2] == "true",
            [f[3].parse().unwrap(), f[4].parse().unwrap()],
            f[5].parse().unwrap(),
        )
        .unwrap();
        let (changed, raw) = expected[f[0]].split_once('\t').unwrap();
        match actual {
            PartialErase::Unchanged => assert_eq!(changed, "false", "{}", f[0]),
            PartialErase::Erased(fragments) => {
                assert_eq!(changed, "true", "{}", f[0]);
                let target: Vec<_> = if raw == "-" {
                    Vec::new()
                } else {
                    raw.split('|').map(points).collect()
                };
                assert_eq!(fragments.len(), target.len(), "{}", f[0]);
                for (a, b) in fragments.iter().zip(target) {
                    assert_eq!(a.len(), b.len(), "{}", f[0]);
                    for (a, b) in a.iter().zip(b) {
                        for (x, y) in [(a.x, b.x), (a.y, b.y), (a.pressure, b.pressure)] {
                            assert!((x - y).abs() <= 1e-9, "{}: {x} != {y}", f[0]);
                        }
                    }
                }
            }
        }
        count += 1;
    }
    assert_eq!(count, 20);
    assert_eq!(count, expected.len());
}
