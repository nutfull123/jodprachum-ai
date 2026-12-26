use shootnote_core::{
    eraser_drag::{erase_drag, DragEntry, DragRequest, DragStroke},
    stroke::StrokePoint,
};
use std::collections::HashMap;

fn points(raw: &str) -> Vec<StrokePoint> {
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
fn matches_typescript_drag_plan() {
    let Ok(path) = std::env::var("SHOOTNOTE_ERASER_DRAG_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        eprintln!("Set SHOOTNOTE_ERASER_DRAG_FIXTURES for live parity");
        return;
    };
    let reference = std::fs::read_to_string(path).unwrap();
    let expected: HashMap<_, _> = reference
        .lines()
        .map(|line| line.split_once('\t').unwrap())
        .collect();
    let source = include_str!("../../../tests/fixtures/eraser-drag-input.tsv");
    let mut count = 0;
    for line in source.lines().filter(|line| !line.starts_with('#')) {
        let f: Vec<_> = line.split('\t').collect();
        let strokes: Vec<DragStroke> = if f[5] == "-" {
            Vec::new()
        } else {
            f[5].split('|')
                .map(|r| {
                    let (meta, raw) = r.split_once(':').unwrap();
                    let m: Vec<_> = meta.split(',').collect();
                    DragStroke {
                        page_id: (m[0] != "-").then(|| m[0].to_owned()),
                        size: m[1].parse().unwrap(),
                        deleted: m[2] == "true",
                        points: points(raw),
                    }
                })
                .collect()
        };
        let c: Vec<f64> = f[3].split(',').map(|n| n.parse().unwrap()).collect();
        let result = erase_drag(
            &strokes,
            DragRequest {
                page_id: f[1],
                is_first_page: f[2] == "true",
                start: [c[0], c[1]],
                end: [c[2], c[3]],
                radius: f[4].parse().unwrap(),
            },
        )
        .unwrap();
        let target: Vec<_> = expected[f[0]].split('\t').collect();
        assert_eq!(result.any_changed, target[0] == "true", "{}", f[0]);
        let tombstones: Vec<usize> = if target[1] == "-" {
            Vec::new()
        } else {
            target[1].split(',').map(|n| n.parse().unwrap()).collect()
        };
        assert_eq!(result.tombstones, tombstones, "{}", f[0]);
        let entries: Vec<_> = if target[2] == "-" {
            Vec::new()
        } else {
            target[2].split('|').collect()
        };
        assert_eq!(result.entries.len(), entries.len(), "{}", f[0]);
        for (entry, expected) in result.entries.iter().zip(entries) {
            let e: Vec<_> = expected.splitn(3, ',').collect();
            let source: usize = e[1].parse().unwrap();
            match entry {
                DragEntry::Original {
                    source: actual,
                    deleted,
                } => {
                    assert_eq!(e[0], "O");
                    assert_eq!(*actual, source);
                    assert_eq!(*deleted, e[2] == "true");
                }
                DragEntry::Fragment {
                    source: actual,
                    points: actual_points,
                } => {
                    assert_eq!(e[0], "F");
                    assert_eq!(*actual, source);
                    let target_points = points(e[2]);
                    assert_eq!(actual_points.len(), target_points.len(), "{}", f[0]);
                    for (a, b) in actual_points.iter().zip(target_points) {
                        for (x, y) in [(a.x, b.x), (a.y, b.y), (a.pressure, b.pressure)] {
                            assert!((x - y).abs() <= 1e-8, "{}: {x} != {y}", f[0]);
                        }
                    }
                }
            }
        }
        count += 1;
    }
    assert_eq!(count, 14);
    assert_eq!(count, expected.len());
}
