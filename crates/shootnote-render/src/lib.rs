#![forbid(unsafe_code)]

//! Native vector PDF prototype for ink and built-in paper templates. No browser or
//! storage changes, and no support yet for attached content or embedded fonts.
use shootnote_core::{
    centerline::InputPoint, ink_outline::ink_outline, pen_input::InkTool,
    stroke_path::outline_to_svg_path,
};
use std::collections::BTreeSet;
use std::fmt::Write;

const MAX_COORD: f64 = 1e7;
const MAX_PAGE: f64 = 20_000.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RenderError {
    InvalidPage,
    InvalidStroke,
    InvalidPath,
}

pub mod paper;
pub use paper::Paper;
use paper::{paper_primitives, Primitive};

pub struct Ink {
    pub points: Vec<InputPoint>,
    pub size: f64,
    pub tool: InkTool,
    pub stylus: bool,
    pub rgb: [u8; 3],
    /// 0..=1000; avoids invalid or nonfinite PDF transparency.
    pub opacity: u16,
}

pub struct Page {
    pub width: f64,
    pub height: f64,
    pub paper: Paper,
    pub ink: Vec<Ink>,
}

fn number(tokens: &mut std::str::SplitWhitespace<'_>) -> Result<f64, RenderError> {
    let n: f64 = tokens
        .next()
        .ok_or(RenderError::InvalidPath)?
        .parse()
        .map_err(|_| RenderError::InvalidPath)?;
    if !n.is_finite() || n.abs() > MAX_COORD {
        return Err(RenderError::InvalidPath);
    }
    Ok(n)
}

fn point(tokens: &mut std::str::SplitWhitespace<'_>) -> Result<[f64; 2], RenderError> {
    Ok([number(tokens)?, number(tokens)?])
}

/// Convert only the core's closed M/Q/Z outline grammar. The exact quadratic
/// curve is represented by a cubic in PDF, with six decimal places of precision.
pub fn svg_to_pdf_path(svg: &str) -> Result<String, RenderError> {
    if svg.is_empty() {
        return Ok(String::new());
    }
    let mut tokens = svg.split_whitespace();
    if tokens.next() != Some("M") {
        return Err(RenderError::InvalidPath);
    }
    let mut current = point(&mut tokens)?;
    let mut path = format!("{:.6} {:.6} m\n", current[0], current[1]);
    loop {
        match tokens.next() {
            Some("Q") => {
                let control = point(&mut tokens)?;
                let end = point(&mut tokens)?;
                let c1 = [
                    current[0] + (control[0] - current[0]) * 2.0 / 3.0,
                    current[1] + (control[1] - current[1]) * 2.0 / 3.0,
                ];
                let c2 = [
                    end[0] + (control[0] - end[0]) * 2.0 / 3.0,
                    end[1] + (control[1] - end[1]) * 2.0 / 3.0,
                ];
                writeln!(
                    path,
                    "{:.6} {:.6} {:.6} {:.6} {:.6} {:.6} c",
                    c1[0], c1[1], c2[0], c2[1], end[0], end[1]
                )
                .unwrap();
                current = end;
            }
            Some("Z") if tokens.next().is_none() => {
                path.push_str("h\n");
                return Ok(path);
            }
            _ => return Err(RenderError::InvalidPath),
        }
    }
}

fn valid_dimension(value: f64) -> bool {
    value.is_finite() && (1.0..=MAX_PAGE).contains(&value)
}

fn color(rgb: [u8; 3]) -> String {
    format!(
        "{:.8} {:.8} {:.8}",
        f64::from(rgb[0]) / 255.0,
        f64::from(rgb[1]) / 255.0,
        f64::from(rgb[2]) / 255.0
    )
}

fn content(page: &Page) -> Result<(String, String), RenderError> {
    if !valid_dimension(page.width) || !valid_dimension(page.height) {
        return Err(RenderError::InvalidPage);
    }
    let (w, h) = (page.width, page.height);
    let h_pt = h * 0.75;
    let mut commands = format!("q\n0.75 0 0 -0.75 0 {h_pt:.2} cm\n0 0 {w:.6} {h:.6} re W n\n");
    for primitive in paper_primitives(page.paper, w, h)? {
        match primitive {
            Primitive::Background { rgb, width, height } => {
                writeln!(
                    commands,
                    "{} rg\n0 0 {width:.6} {height:.6} re f",
                    color(rgb)
                )
                .unwrap();
            }
            Primitive::Line {
                rgb,
                width,
                from,
                to,
            } => {
                writeln!(
                    commands,
                    "{} RG\n{width:.6} w\n{:.6} {:.6} m {:.6} {:.6} l S",
                    color(rgb),
                    from[0],
                    from[1],
                    to[0],
                    to[1]
                )
                .unwrap();
            }
            Primitive::Dot {
                rgb,
                center,
                radius,
            } => {
                // Four cubic segments approximate a circle to <0.03% of radius.
                let [x, y] = center;
                let d = radius * 0.552_284_749_830_793_6;
                let (l, r, t, b) = (x - radius, x + radius, y - radius, y + radius);
                writeln!(
                    commands,
                    "{} rg\n{r:.6} {y:.6} m\n{r:.6} {:.6} {:.6} {b:.6} {x:.6} {b:.6} c\n{:.6} {b:.6} {l:.6} {:.6} {l:.6} {y:.6} c\n{l:.6} {:.6} {:.6} {t:.6} {x:.6} {t:.6} c\n{:.6} {t:.6} {r:.6} {:.6} {r:.6} {y:.6} c\nh f",
                    color(rgb), y + d, x + d, x - d, y + d, y - d, x - d, x + d, y - d
                )
                .unwrap();
            }
        }
    }

    let mut alphas = BTreeSet::new();
    for ink in &page.ink {
        if ink.opacity > 1000
            || !ink.size.is_finite()
            || !(0.01..=5000.0).contains(&ink.size)
            || ink.points.len() > 100_000
            || ink.points.iter().any(|p| {
                p.position
                    .iter()
                    .any(|n| !n.is_finite() || n.abs() > MAX_COORD)
                    || p.pressure
                        .is_some_and(|n| !n.is_finite() || n.abs() > 1000.0)
            })
        {
            return Err(RenderError::InvalidStroke);
        }
        let outline = ink_outline(&ink.points, ink.size, ink.tool, ink.stylus)
            .map_err(|_| RenderError::InvalidStroke)?;
        let svg = outline_to_svg_path(&outline).map_err(|_| RenderError::InvalidStroke)?;
        let path = svg_to_pdf_path(&svg)?;
        if path.is_empty() {
            continue;
        }
        alphas.insert(ink.opacity);
        writeln!(
            commands,
            "q\n/GS{} gs\n{} rg\n{}f\nQ",
            ink.opacity,
            color(ink.rgb),
            path
        )
        .unwrap();
    }
    commands.push_str("Q\n");
    let mut resources = String::from("<< /ExtGState <<");
    for opacity in alphas {
        write!(
            resources,
            " /GS{opacity} << /Type /ExtGState /ca {:.3} >>",
            f64::from(opacity) / 1000.0
        )
        .unwrap();
    }
    resources.push_str(" >> >>");
    Ok((commands, resources))
}

fn object(pdf: &mut String, offsets: &mut Vec<usize>, body: &str) {
    let n = offsets.len();
    offsets.push(pdf.len());
    writeln!(pdf, "{n} 0 obj\n{body}\nendobj").unwrap();
}

/// The old raster export uses logical px × 0.75 for its PDF MediaBox. Keep
/// that physical size independent of viewing zoom or raster DPI.
pub fn build_vector_pdf(pages: &[Page]) -> Result<Vec<u8>, RenderError> {
    if pages.is_empty() || pages.len() > 1000 {
        return Err(RenderError::InvalidPage);
    }
    let mut pdf = String::from("%PDF-1.4\n");
    let mut offsets = vec![0];
    object(&mut pdf, &mut offsets, "<< /Type /Catalog /Pages 2 0 R >>");
    let kids = (0..pages.len())
        .map(|i| format!("{} 0 R", 3 + 2 * i))
        .collect::<Vec<_>>()
        .join(" ");
    object(
        &mut pdf,
        &mut offsets,
        &format!("<< /Type /Pages /Kids [{kids}] /Count {} >>", pages.len()),
    );
    for (i, page) in pages.iter().enumerate() {
        let (commands, resources) = content(page)?;
        let content_id = 4 + 2 * i;
        object(
            &mut pdf,
            &mut offsets,
            &format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {:.2} {:.2}] /Resources {resources} /Contents {content_id} 0 R >>",
                page.width * 0.75,
                page.height * 0.75
            ),
        );
        object(
            &mut pdf,
            &mut offsets,
            &format!(
                "<< /Length {} >>\nstream\n{commands}endstream",
                commands.len()
            ),
        );
    }
    let xref = pdf.len();
    writeln!(pdf, "xref\n0 {}\n0000000000 65535 f ", offsets.len()).unwrap();
    for offset in offsets.iter().skip(1) {
        writeln!(pdf, "{offset:010} 00000 n ").unwrap();
    }
    writeln!(
        pdf,
        "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF",
        offsets.len()
    )
    .unwrap();
    Ok(pdf.into_bytes())
}

// Native-only prototype until the hybrid WASM ABI is separately verified.
#[cfg(any(not(target_arch = "wasm32"), feature = "hybrid"))]
pub mod hybrid;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quadratic_to_cubic_exact_geometry() {
        assert_eq!(
            svg_to_pdf_path("M 0 0 Q 3 6 9 0 Z").unwrap(),
            "0.000000 0.000000 m\n2.000000 4.000000 5.000000 4.000000 9.000000 0.000000 c\nh\n"
        );
        assert_eq!(svg_to_pdf_path("").unwrap(), "");
        assert_eq!(
            svg_to_pdf_path("M 1 2 Z").unwrap(),
            "1.000000 2.000000 m\nh\n"
        );
        for bad in [
            "Z",
            "M 0 NaN Z",
            "M 0 0 L 2 2 Z",
            "M 0 0 Q 1 2 Z",
            "M 1 1 Z q",
        ] {
            assert_eq!(svg_to_pdf_path(bad), Err(RenderError::InvalidPath));
        }
    }

    #[test]
    fn invalid_pages_are_rejected() {
        assert_eq!(build_vector_pdf(&[]), Err(RenderError::InvalidPage));
        let page = Page {
            width: f64::NAN,
            height: 200.0,
            paper: Paper::Plain,
            ink: vec![],
        };
        assert_eq!(build_vector_pdf(&[page]), Err(RenderError::InvalidPage));
    }
}
