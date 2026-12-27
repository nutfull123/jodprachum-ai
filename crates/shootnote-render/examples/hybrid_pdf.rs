use shootnote_core::{centerline::InputPoint, pen_input::InkTool};
use shootnote_render::{
    hybrid::{build_hybrid_pdf, RgbLayer},
    Ink, Page, Paper,
};

fn ink(y: f64, tool: InkTool, color: [u8; 3], opacity: u16) -> Ink {
    Ink {
        points: (0..=20)
            .map(|i| InputPoint {
                position: [40.0 + f64::from(i) * 10.0, y],
                pressure: Some(0.5 + f64::from(i) * 0.01),
            })
            .collect(),
        size: 20.0,
        tool,
        stylus: true,
        rgb: color,
        opacity,
    }
}

fn layer() -> RgbLayer {
    let mut pixels = Vec::new();
    for y in 0..240 {
        for x in 0..320 {
            let color = match (x < 160, y < 120) {
                (true, true) => [255, 0, 0],
                (false, true) => [0, 255, 0],
                (true, false) => [0, 0, 255],
                (false, false) => [255, 255, 255],
            };
            pixels.extend_from_slice(&color);
        }
    }
    RgbLayer {
        width: 320,
        height: 240,
        pixels,
    }
}

fn main() {
    let path = std::env::args().nth(1).expect("output PDF path");
    let pages = [
        Page {
            width: 320.0,
            height: 240.0,
            paper: Paper::Lined,
            ink: vec![
                ink(60.0, InkTool::Pen, [0, 0, 0], 1000),
                ink(180.0, InkTool::Highlighter, [255, 255, 0], 360),
            ],
        },
        Page {
            width: 240.0,
            height: 320.0,
            paper: Paper::Grid,
            ink: vec![],
        },
        Page {
            width: 320.0,
            height: 240.0,
            paper: Paper::DarkDotted,
            ink: vec![],
        },
    ];
    std::fs::write(
        path,
        build_hybrid_pdf(&pages, &[Some(layer()), None, Some(layer())]).unwrap(),
    )
    .unwrap();
}
