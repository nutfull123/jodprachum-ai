use shootnote_core::pen_input::{
    ink_render_options, normalize_pointer_pressure, should_append_stroke_point, InkRenderOptions,
    InkTool,
};
use shootnote_core::stroke::StrokePoint;

fn number(value: &str) -> f64 {
    match value {
        "NaN" => f64::NAN,
        "Infinity" => f64::INFINITY,
        _ => value.parse().expect("Valid fixture number"),
    }
}

fn rows(text: &str, width: usize) -> Vec<Vec<&str>> {
    text.lines()
        .skip(1)
        .filter(|line| !line.is_empty())
        .map(|line| {
            let fields: Vec<_> = line.split('\t').collect();
            assert_eq!(fields.len(), width);
            fields
        })
        .collect()
}

#[test]
fn matches_shared_pressure_fixtures() {
    let cases = rows(include_str!("../../../tests/fixtures/pen-pressure.tsv"), 4);
    assert_eq!(cases.len(), 12);
    for f in cases {
        assert_eq!(
            normalize_pointer_pressure(f[1] == "1", number(f[2])),
            number(f[3]),
            "case {}",
            f[0]
        );
    }
}

#[test]
fn matches_shared_spacing_fixtures() {
    let cases = rows(include_str!("../../../tests/fixtures/pen-spacing.tsv"), 6);
    assert_eq!(cases.len(), 12);
    for f in cases {
        let last = (f[1] != "-").then(|| StrokePoint {
            x: number(f[1]),
            y: number(f[2]),
            pressure: 0.5,
        });
        assert_eq!(
            should_append_stroke_point(last, number(f[3]), number(f[4])),
            f[5] == "1",
            "case {}",
            f[0]
        );
    }
}

#[test]
fn matches_shared_render_option_fixtures() {
    let cases = rows(include_str!("../../../tests/fixtures/pen-options.tsv"), 8);
    assert_eq!(cases.len(), 6);
    for f in cases {
        let tool = match f[2] {
            "pen" => InkTool::Pen,
            "highlighter" => InkTool::Highlighter,
            _ => panic!("Unknown tool"),
        };
        let expected = InkRenderOptions {
            size: number(f[1]),
            thinning: number(f[4]),
            smoothing: number(f[5]),
            streamline: number(f[6]),
            simulate_pressure: f[7] == "1",
        };
        assert_eq!(
            ink_render_options(number(f[1]), tool, f[3] == "1"),
            expected,
            "case {}",
            f[0]
        );
    }
}
