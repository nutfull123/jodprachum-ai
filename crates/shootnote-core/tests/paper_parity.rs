use shootnote_core::paper::{
    resolve_page_dimensions, Aspect, Orientation, PageDimensions, PageInput, PaperSize,
};

fn paper_size(value: &str) -> Option<PaperSize> {
    Some(match value {
        "-" => return None,
        "goodnotes_standard" => PaperSize::Standard,
        "a4" => PaperSize::A4,
        "a5" => PaperSize::A5,
        "a3" => PaperSize::A3,
        "b5" => PaperSize::B5,
        "letter" => PaperSize::Letter,
        "square" => PaperSize::Square,
        "slide16x9" => PaperSize::Slide16x9,
        "pdf_custom" => PaperSize::PdfCustom,
        _ => panic!("Unknown paper size: {value}"),
    })
}

fn orientation(value: &str) -> Option<Orientation> {
    Some(match value {
        "-" => return None,
        "portrait" => Orientation::Portrait,
        "landscape" => Orientation::Landscape,
        _ => panic!("Unknown orientation: {value}"),
    })
}

fn aspect(value: &str) -> Option<Aspect> {
    Some(match value {
        "-" => return None,
        "portrait" => Aspect::Portrait,
        "slide16x9" => Aspect::Slide16x9,
        _ => panic!("Unknown aspect: {value}"),
    })
}

fn number(value: &str) -> Option<f64> {
    if value == "-" {
        None
    } else {
        Some(value.parse().expect("Valid number"))
    }
}

#[test]
fn matches_shared_typescript_geometry_fixtures() {
    let fixture = include_str!("../../../tests/fixtures/paper-geometry.tsv");
    let mut cases = 0;
    for line in fixture.lines().skip(1).filter(|line| !line.is_empty()) {
        let fields: Vec<_> = line.split('\t').collect();
        assert_eq!(fields.len(), 10);
        let page = (fields[0] != "null").then(|| PageInput {
            paper_size: paper_size(fields[1]),
            orientation: orientation(fields[2]),
            aspect: aspect(fields[3]),
            width: number(fields[4]),
            height: number(fields[5]),
        });
        let expected = PageDimensions {
            width: number(fields[6]).unwrap(),
            height: number(fields[7]).unwrap(),
            orientation: orientation(fields[8]).unwrap(),
            paper_size: paper_size(fields[9]).unwrap(),
        };
        assert_eq!(
            resolve_page_dimensions(page),
            expected,
            "case {}",
            fields[0]
        );
        cases += 1;
    }
    assert_eq!(cases, 22);
}
