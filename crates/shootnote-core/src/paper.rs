//! Paper geometry matching the existing TypeScript notebook model.
//! Coordinates are logical editor units, not physical print dimensions.

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum PaperSize {
    #[default]
    Standard,
    A4,
    A5,
    A3,
    B5,
    Letter,
    Square,
    Slide16x9,
    PdfCustom,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum Orientation {
    #[default]
    Portrait,
    Landscape,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum Aspect {
    #[default]
    Portrait,
    Slide16x9,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct PageInput {
    pub paper_size: Option<PaperSize>,
    pub orientation: Option<Orientation>,
    pub aspect: Option<Aspect>,
    pub width: Option<f64>,
    pub height: Option<f64>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PageDimensions {
    pub width: f64,
    pub height: f64,
    pub orientation: Orientation,
    pub paper_size: PaperSize,
}

pub fn paper_dimensions(size: PaperSize, orientation: Orientation) -> (f64, f64) {
    let (short, long) = match size {
        PaperSize::Standard => (1000.0, 1600.0),
        PaperSize::A4 | PaperSize::PdfCustom => (1000.0, 1414.0),
        PaperSize::A5 => (800.0, 1131.0),
        PaperSize::A3 => (1414.0, 2000.0),
        PaperSize::B5 => (920.0, 1307.0),
        PaperSize::Letter => (1000.0, 1294.0),
        PaperSize::Square => (1100.0, 1100.0),
        PaperSize::Slide16x9 => (720.0, 1280.0),
    };
    match orientation {
        Orientation::Portrait => (short, long),
        Orientation::Landscape => (long, short),
    }
}

fn positive_dimension(value: Option<f64>, fallback: f64) -> f64 {
    value
        .filter(|n| n.is_finite() && *n > 0.0)
        .map(f64::round)
        .unwrap_or(fallback)
}

fn is_truthy_number(value: Option<f64>) -> bool {
    value.is_some_and(|n| n.is_finite() && n != 0.0)
}

/// Preserve legacy slide behavior and explicitly stored paper orientation.
/// Non-finite input is treated as missing; JSON backups cannot contain it.
pub fn resolve_page_dimensions(page: Option<PageInput>) -> PageDimensions {
    let page = page.unwrap_or_default();
    let is_slide = page.aspect == Some(Aspect::Slide16x9);
    if is_slide && page.paper_size.is_none() && !is_truthy_number(page.width) {
        return PageDimensions {
            width: 1280.0,
            height: 720.0,
            orientation: Orientation::Landscape,
            paper_size: PaperSize::Slide16x9,
        };
    }
    let size = page.paper_size.unwrap_or(if is_slide {
        PaperSize::Slide16x9
    } else {
        PaperSize::Standard
    });
    let inferred_landscape = is_slide
        || (is_truthy_number(page.width)
            && is_truthy_number(page.height)
            && page.width > page.height);
    let inferred = if inferred_landscape {
        Orientation::Landscape
    } else {
        Orientation::Portrait
    };
    let (fallback_width, fallback_height) =
        paper_dimensions(size, page.orientation.unwrap_or(inferred));
    let width = positive_dimension(page.width, fallback_width);
    let height = positive_dimension(page.height, fallback_height);
    let orientation = page.orientation.unwrap_or(if width > height {
        Orientation::Landscape
    } else {
        Orientation::Portrait
    });
    PageDimensions {
        width,
        height,
        orientation,
        paper_size: size,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn non_finite_inputs_are_not_propagated() {
        let dimensions = resolve_page_dimensions(Some(PageInput {
            width: Some(f64::INFINITY),
            height: Some(f64::NAN),
            ..PageInput::default()
        }));
        assert_eq!((dimensions.width, dimensions.height), (1000.0, 1600.0));
    }
}
