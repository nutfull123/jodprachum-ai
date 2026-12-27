use shootnote_core::{centerline::InputPoint, pen_input::InkTool};
use shootnote_render::{build_vector_pdf, Ink, Page, Paper};

fn stroke(y: f64, tool: InkTool, size: f64, rgb: [u8; 3], opacity: u16) -> Ink {
    Ink {
        points: (0..=20)
            .map(|i| InputPoint {
                position: [100.0 + f64::from(i) * 10.0, y],
                pressure: Some(0.5 + f64::from(i) * 0.01),
            })
            .collect(),
        size,
        tool,
        stylus: true,
        rgb,
        opacity,
    }
}

fn main() {
    let path = std::env::args().nth(1).expect("PDF output path");
    let pages = [
        Page {
            width: 400.0,
            height: 300.0,
            paper: Paper::Lined,
            ink: vec![
                stroke(100.0, InkTool::Pen, 12.0, [0, 0, 0], 1000),
                stroke(170.0, InkTool::Highlighter, 28.0, [255, 255, 0], 360),
            ],
        },
        Page {
            width: 300.0,
            height: 400.0,
            paper: Paper::Plain,
            ink: vec![stroke(170.0, InkTool::Pen, 8.0, [0, 40, 200], 1000)],
        },
    ];
    std::fs::write(path, build_vector_pdf(&pages).expect("vector PDF")).unwrap();
}
