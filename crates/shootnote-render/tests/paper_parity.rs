use shootnote_render::paper::{paper_primitives, Paper, Primitive};

fn hex(rgb: [u8; 3]) -> String {
    format!("#{:02X}{:02X}{:02X}", rgb[0], rgb[1], rgb[2])
}

fn serialize(p: Primitive) -> String {
    match p {
        Primitive::Background { rgb, width, height } => {
            format!("B,{},{width},{height}", hex(rgb))
        }
        Primitive::Line {
            rgb,
            width,
            from,
            to,
        } => {
            format!(
                "L,{},{width},{},{},{},{}",
                hex(rgb),
                from[0],
                from[1],
                to[0],
                to[1]
            )
        }
        Primitive::Dot {
            rgb,
            center,
            radius,
        } => {
            format!("D,{},{},{},{radius}", hex(rgb), center[0], center[1])
        }
    }
}

#[test]
fn matches_all_live_canvas_backgrounds() {
    let Ok(path) = std::env::var("SHOOTNOTE_VECTOR_PAPER_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        return;
    };
    let data = std::fs::read_to_string(path).unwrap();
    let mut count = 0;
    for line in data.lines() {
        let f: Vec<&str> = line.split('\t').collect();
        let paper = Paper::from_template(f[0]).unwrap();
        let primitives =
            paper_primitives(paper, f[1].parse().unwrap(), f[2].parse().unwrap()).unwrap();
        let actual = primitives
            .into_iter()
            .map(serialize)
            .collect::<Vec<_>>()
            .join(";");
        assert_eq!(actual, f[3], "{} {}x{}", f[0], f[1], f[2]);
        count += 1;
    }
    assert_eq!(count, 36);
}
