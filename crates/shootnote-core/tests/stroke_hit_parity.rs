use shootnote_core::stroke::{hit_test_stroke, StrokePoint};

fn number(value: &str) -> f64 {
    value.parse().expect("Valid fixture number")
}

#[test]
fn matches_shared_typescript_stroke_hit_fixtures() {
    let fixture = include_str!("../../../tests/fixtures/stroke-hit.tsv");
    let mut cases = 0;
    for line in fixture.lines().skip(1).filter(|line| !line.is_empty()) {
        let f: Vec<_> = line.split('\t').collect();
        assert_eq!(f.len(), 8);
        let points: Vec<StrokePoint> = if f[6] == "-" {
            Vec::new()
        } else {
            f[6].split(';')
                .map(|p| {
                    let coords: Vec<_> = p.split(',').map(number).collect();
                    assert_eq!(coords.len(), 3);
                    StrokePoint {
                        x: coords[0],
                        y: coords[1],
                        pressure: coords[2],
                    }
                })
                .collect()
        };
        let hit = hit_test_stroke(
            &points,
            number(f[2]),
            f[1] == "1",
            number(f[4]),
            number(f[5]),
            number(f[3]),
        );
        assert_eq!(hit, f[7] == "1", "case {}", f[0]);
        cases += 1;
    }
    assert_eq!(cases, 20);
}
