use shootnote_core::centerline::{centerline, InputPoint};
use std::collections::HashMap;

#[test]
fn matches_real_perfect_freehand_reference() {
    let Ok(path) = std::env::var("SHOOTNOTE_CENTERLINE_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        eprintln!("Set SHOOTNOTE_CENTERLINE_FIXTURES to run live reference parity");
        return;
    };
    let reference = std::fs::read_to_string(path).expect("JS reference file");
    let expected: HashMap<_, _> = reference
        .lines()
        .map(|line| line.split_once('\t').unwrap())
        .collect();
    let input = include_str!("../../../tests/fixtures/centerline-input.tsv");
    let mut count = 0;
    for line in input.lines().filter(|line| !line.starts_with('#')) {
        let fields: Vec<_> = line.split('\t').collect();
        let raw: Vec<InputPoint> = if fields[4] == "-" {
            Vec::new()
        } else {
            fields[4]
                .split(';')
                .map(|p| {
                    let v: Vec<f64> = p.split(',').map(|n| n.parse().unwrap()).collect();
                    InputPoint {
                        position: [v[0], v[1]],
                        pressure: v.get(2).copied(),
                    }
                })
                .collect()
        };
        let result = centerline(
            &raw,
            fields[1].parse().unwrap(),
            fields[2].parse().unwrap(),
            fields[3] == "true",
        )
        .unwrap();
        let target = expected[fields[0]];
        let target: Vec<Vec<f64>> = if target == "-" {
            Vec::new()
        } else {
            target
                .split(';')
                .map(|p| p.split(',').map(|n| n.parse().unwrap()).collect())
                .collect()
        };
        assert_eq!(result.len(), target.len(), "{}", fields[0]);
        for (actual, expected) in result.iter().zip(target) {
            let values = [
                actual.position[0],
                actual.position[1],
                actual.pressure,
                actual.direction[0],
                actual.direction[1],
                actual.distance,
                actual.running_length,
            ];
            assert_eq!(expected.len(), values.len());
            for (a, b) in values.into_iter().zip(expected) {
                assert!(
                    (a - b).abs() <= 1e-9,
                    "{}: actual {a}, expected {b}",
                    fields[0]
                );
            }
        }
        count += 1;
    }
    assert_eq!(count, expected.len());
    assert_eq!(count, 18);
}
