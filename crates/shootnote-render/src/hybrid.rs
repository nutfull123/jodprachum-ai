//! Mixed vector ink plus opaque, lossless RGB page underlays.
//! Underlays are supplied by the existing Canvas renderer (excluding ink).
use crate::{build_vector_pdf, content, Page, RenderError};
use std::io::Write;

const MAX_PIXELS: usize = 10_000_000;
const MAX_RGB_BYTES: usize = 60_000_000;

pub struct RgbLayer {
    pub width: u32,
    pub height: u32,
    pub pixels: Vec<u8>,
}

impl RgbLayer {
    fn validate(&self) -> Result<(), RenderError> {
        let pixels = (self.width as usize)
            .checked_mul(self.height as usize)
            .ok_or(RenderError::InvalidPage)?;
        if self.width == 0
            || self.height == 0
            || self.width > 4096
            || self.height > 4096
            || pixels > MAX_PIXELS
            || self.pixels.len() != pixels * 3
        {
            return Err(RenderError::InvalidPage);
        }
        Ok(())
    }
}

fn run_length(bytes: &[u8]) -> Vec<u8> {
    fn repeat(bytes: &[u8]) -> usize {
        bytes
            .iter()
            .take(128)
            .take_while(|b| **b == bytes[0])
            .count()
    }
    let mut result = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let n = repeat(&bytes[i..]);
        if n >= 3 {
            result.push((257 - n) as u8);
            result.push(bytes[i]);
            i += n;
        } else {
            let start = i;
            i += 1;
            while i < bytes.len() && i - start < 128 && repeat(&bytes[i..]) < 3 {
                i += 1;
            }
            result.push((i - start - 1) as u8);
            result.extend_from_slice(&bytes[start..i]);
        }
    }
    result.push(128);
    result
}

fn object(pdf: &mut Vec<u8>, offsets: &mut Vec<usize>, body: &str) {
    start_object(pdf, offsets);
    writeln!(pdf, "{body}\nendobj").unwrap();
}

fn start_object(pdf: &mut Vec<u8>, offsets: &mut Vec<usize>) {
    let n = offsets.len();
    offsets.push(pdf.len());
    writeln!(pdf, "{n} 0 obj").unwrap();
}

/// Inserts a full-page RGB layer between the generated paper and the first ink
/// path. The old vector stream always begins each stroke with q + /GS; the
/// terminal Q restores the page transform when there are no strokes.
fn insert_underlay(
    commands: &mut String,
    resources: &mut String,
    page: &Page,
    image_id: usize,
) -> Result<(), RenderError> {
    let index = commands
        .find("q\n/GS")
        .or_else(|| commands.rfind("Q\n"))
        .ok_or(RenderError::InvalidPath)?;
    let (w, h) = (page.width, page.height);
    commands.insert_str(
        index,
        &format!("q\n{w:.6} 0 0 -{h:.6} 0 {h:.6} cm\n/Bg Do\nQ\n"),
    );
    let index = resources.rfind(" >>").ok_or(RenderError::InvalidPath)?;
    resources.insert_str(index, &format!(" /XObject << /Bg {image_id} 0 R >>"));
    Ok(())
}

/// Mixed pages retain their original dimensions and the vector ink overlay.
/// Each optional layer is opaque, full-page RGB8; no font embedding yet.
/// Untrusted or oversized data fails before a PDF is returned.
pub fn build_hybrid_pdf(pages: &[Page], layers: &[Option<RgbLayer>]) -> Result<Vec<u8>, RenderError> {
    if pages.len() != layers.len() || pages.is_empty() || pages.len() > 1000 {
        return Err(RenderError::InvalidPage);
    }
    if layers.iter().all(Option::is_none) {
        return build_vector_pdf(pages);
    }
    let mut total = 0usize;
    for layer in layers.iter().flatten() {
        layer.validate()?;
        total = total
            .checked_add(layer.pixels.len())
            .ok_or(RenderError::InvalidPage)?;
        if total > MAX_RGB_BYTES {
            return Err(RenderError::InvalidPage);
        }
    }

    let mut pdf = b"%PDF-1.4\n%\xff\xff\xff\xff\n".to_vec();
    let mut offsets = vec![0];
    object(&mut pdf, &mut offsets, "<< /Type /Catalog /Pages 2 0 R >>");
    let mut next_id = 3;
    let mut kids = Vec::new();
    for layer in layers {
        kids.push(format!("{next_id} 0 R"));
        next_id += if layer.is_some() { 3 } else { 2 };
    }
    object(
        &mut pdf,
        &mut offsets,
        &format!(
            "<< /Type /Pages /Kids [{}] /Count {} >>",
            kids.join(" "),
            pages.len()
        ),
    );
    for (page, layer) in pages.iter().zip(layers) {
        let (mut commands, mut resources) = content(page)?;
        let content_id = offsets.len() + 1;
        let image_id = content_id + 1;
        if layer.is_some() {
            insert_underlay(&mut commands, &mut resources, page, image_id)?;
        }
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
        if let Some(layer) = layer {
            let encoded = run_length(&layer.pixels);
            start_object(&mut pdf, &mut offsets);
            writeln!(
                pdf,
                "<< /Type /XObject /Subtype /Image /Width {} /Height {} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /RunLengthDecode /Interpolate false /Length {} >>\nstream",
                layer.width,
                layer.height,
                encoded.len()
            )
            .unwrap();
            pdf.extend_from_slice(&encoded);
            pdf.extend_from_slice(b"\nendstream\nendobj\n");
        }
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
    Ok(pdf)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Paper;

    fn decode(encoded: &[u8]) -> Vec<u8> {
        let mut result = Vec::new();
        let mut i = 0;
        loop {
            let tag = encoded[i];
            i += 1;
            match tag {
                128 => return result,
                0..=127 => {
                    let n = usize::from(tag) + 1;
                    result.extend_from_slice(&encoded[i..i + n]);
                    i += n;
                }
                129..=255 => {
                    let n = 257 - usize::from(tag);
                    result.extend(std::iter::repeat_n(encoded[i], n));
                    i += 1;
                }
            }
        }
    }

    #[test]
    fn run_length_roundtrips_binary_and_boundaries() {
        let cases = [
            vec![],
            vec![0],
            vec![0; 127],
            vec![0; 128],
            vec![255; 129],
            vec![10; 257],
            (0..=255).collect(),
            vec![0, 0, 1, 1, 1, 2, 3, 3, 128, 255],
        ];
        for data in cases {
            assert_eq!(decode(&run_length(&data)), data);
        }
    }

    #[test]
    fn layer_bounds_reject_and_pure_vector_stays_unchanged() {
        let page = Page {
            width: 320.0,
            height: 240.0,
            paper: Paper::Plain,
            ink: vec![],
        };
        let pages = [page];
        assert_eq!(build_hybrid_pdf(&pages, &[None]), build_vector_pdf(&pages));
        assert_eq!(
            build_hybrid_pdf(&pages, &[]),
            Err(RenderError::InvalidPage)
        );
        for (w, h, pixels) in [(0, 1, vec![]), (2, 2, vec![0; 11]), (4097, 1, vec![])] {
            let layer = RgbLayer {
                width: w,
                height: h,
                pixels,
            };
            assert_eq!(
                build_hybrid_pdf(&pages, &[Some(layer)]),
                Err(RenderError::InvalidPage)
            );
        }
    }
}
