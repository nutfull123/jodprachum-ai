use shootnote_render::{build_vector_pdf, Page, Paper};

fn main() {
    let path = std::env::args().nth(1).expect("output PDF path");
    let pages = [
        Paper::Plain,
        Paper::Lined,
        Paper::Grid,
        Paper::Dotted,
        Paper::Cream,
        Paper::Cornell,
        Paper::DarkLined,
        Paper::DarkGrid,
        Paper::DarkDotted,
    ]
    .map(|paper| Page {
        width: 320.0,
        height: 240.0,
        paper,
        ink: vec![],
    });
    std::fs::write(path, build_vector_pdf(&pages).unwrap()).unwrap();
}
