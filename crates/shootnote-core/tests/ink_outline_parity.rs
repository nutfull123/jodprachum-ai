use shootnote_core::{
    centerline::InputPoint, ink_outline::ink_outline, pen_input::InkTool,
    stroke_path::outline_to_svg_path,
};

#[test]
fn matches_live_outline_and_svg() {
    let Ok(path) = std::env::var("SHOOTNOTE_OUTLINE_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        eprintln!("Set SHOOTNOTE_OUTLINE_FIXTURES for live parity");
        return;
    };
    let data = std::fs::read_to_string(path).expect("outline reference");
    let mut count = 0;
    for line in data.lines() {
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
        let tool = match fields[2] {
            "pen" => InkTool::Pen,
            "highlighter" => InkTool::Highlighter,
            _ => panic!("unknown tool"),
        };
        let outline = ink_outline(&raw, fields[1].parse().unwrap(), tool, fields[3] == "true")
            .unwrap();
        let target: Vec<Vec<f64>> = if fields[5] == "-" {
            Vec::new()
        } else {
            fields[5]
                .split(';')
                .map(|p| p.split(',').map(|n| n.parse().unwrap()).collect())
                .collect()
        };
        let name = format!("{} {} stylus={}", fields[0], fields[2], fields[3]);
        assert_eq!(outline.len(), target.len(), "{name}");
        for (a, b) in outline.iter().zip(target) {
            for (x, y) in a.iter().zip(b) {
                assert!((x - y).abs() <= 1e-8, "{name}: {x} != {y}");
            }
        }
        let svg = outline_to_svg_path(&outline).unwrap();
        assert_eq!(svg, if fields[6] == "-" { "" } else { fields[6] }, "{name}");
        count += 1;
    }
    assert_eq!(count, 54);
}
