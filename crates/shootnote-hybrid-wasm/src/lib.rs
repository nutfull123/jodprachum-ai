//! Independent hybrid PDF ABI. A bounded, owned RGB buffer is exposed in WASM
//! linear memory for an immediate synchronous JS copy; no pointer is accepted from JS.
use shootnote_core::{centerline::InputPoint, pen_input::InkTool};
use shootnote_render::{
    Ink, Page, Paper,
    hybrid::{RgbLayer, build_hybrid_pdf},
};
use std::cell::RefCell;

const MAX_PAGES: usize = 64;
const MAX_POINTS: usize = 20_000;
const MAX_STROKES: usize = 10_000;
const MAX_DOTS: usize = 50_000;
const MAX_BYTES: usize = 35_000_000;
const MAX_RGB_BYTES: usize = 40_000_000;
const MAX_PIXELS: usize = 10_000_000;

#[derive(Default)]
struct Document {
    pages: Vec<Page>,
    layers: Vec<Option<RgbLayer>>,
    pending_layer: Option<RgbLayer>,
    rgb_bytes: usize,
    stroke: Option<Ink>,
    points: usize,
    strokes: usize,
    dots: usize,
    bytes: Vec<u8>,
    poisoned: bool,
}

impl Document {
    fn reject(&mut self) -> u32 {
        self.bytes.clear();
        self.pending_layer = None;
        self.poisoned = true;
        0
    }
}

thread_local! {
    static DOC: RefCell<Document> = const { RefCell::new(Document {
        pages: Vec::new(), layers: Vec::new(), pending_layer: None, rgb_bytes: 0,
        stroke: None, points: 0, strokes: 0,
        dots: 0, bytes: Vec::new(), poisoned: false
    }) };
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_abi_version() -> u32 {
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_begin() {
    DOC.with(|slot| *slot.borrow_mut() = Document::default());
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_page(width: f64, height: f64, paper: u32) -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        if doc.poisoned
            || doc.stroke.is_some()
            || doc.pending_layer.is_some()
            || doc.pages.len() >= MAX_PAGES
            || !(1.0..=4000.0).contains(&width)
            || !(1.0..=4000.0).contains(&height)
        {
            return doc.reject();
        }
        let paper = match paper {
            0 => Paper::Plain,
            1 => Paper::Lined,
            2 => Paper::Grid,
            3 => Paper::Dotted,
            4 => Paper::Cream,
            5 => Paper::Cornell,
            6 => Paper::DarkLined,
            7 => Paper::DarkGrid,
            8 => Paper::DarkDotted,
            _ => return doc.reject(),
        };
        if matches!(paper, Paper::Dotted | Paper::DarkDotted) {
            let dots = (((width / 24.0).ceil() - 1.0) * ((height / 24.0).ceil() - 1.0)) as usize;
            if doc.dots + dots > MAX_DOTS {
                return doc.reject();
            }
            doc.dots += dots;
        }
        doc.layers.push(None);
        doc.pages.push(Page {
            width,
            height,
            paper,
            ink: Vec::new(),
        });
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_stroke(
    size: f64,
    tool: u32,
    stylus: u32,
    rgb: u32,
    alpha: u32,
) -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        if doc.poisoned
            || doc.pages.is_empty()
            || doc.stroke.is_some()
            || doc.strokes >= MAX_STROKES
            || !(0.01..=5000.0).contains(&size)
            || stylus > 1
            || rgb > 0xff_ffff
            || alpha > 1000
        {
            return doc.reject();
        }
        let tool = match tool {
            0 => InkTool::Pen,
            1 => InkTool::Highlighter,
            _ => return doc.reject(),
        };
        doc.stroke = Some(Ink {
            points: Vec::new(),
            size,
            tool,
            stylus: stylus == 1,
            rgb: [(rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8],
            opacity: alpha as u16,
        });
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_point(x: f64, y: f64, pressure: f64, has_pressure: u32) -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        if doc.poisoned
            || doc.points >= MAX_POINTS
            || !(-1e7..=1e7).contains(&x)
            || !(-1e7..=1e7).contains(&y)
            || has_pressure > 1
            || (has_pressure == 1 && !(-1000.0..=1000.0).contains(&pressure))
        {
            return doc.reject();
        }
        let Some(stroke) = doc.stroke.as_mut() else {
            return doc.reject();
        };
        stroke.points.push(InputPoint {
            position: [x, y],
            pressure: (has_pressure == 1).then_some(pressure),
        });
        doc.points += 1;
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_end_stroke() -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        if doc.poisoned {
            return doc.reject();
        }
        let Some(stroke) = doc.stroke.take() else {
            return doc.reject();
        };
        let Some(page) = doc.pages.last_mut() else {
            return doc.reject();
        };
        page.ink.push(stroke);
        doc.strokes += 1;
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_render() -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        if doc.poisoned || doc.stroke.is_some() || doc.pending_layer.is_some() {
            return doc.reject();
        }
        match build_hybrid_pdf(&doc.pages, &doc.layers) {
            Ok(bytes) if bytes.len() <= MAX_BYTES => {
                doc.bytes = bytes;
                1
            }
            _ => doc.reject(),
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_len() -> u32 {
    DOC.with(|slot| slot.borrow().bytes.len() as u32)
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_byte(index: u32) -> i32 {
    DOC.with(|slot| {
        slot.borrow()
            .bytes
            .get(index as usize)
            .map_or(-1, |byte| i32::from(*byte))
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_layer_begin(width: u32, height: u32) -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        let Some(pixels) = (width as usize).checked_mul(height as usize) else {
            return doc.reject();
        };
        if doc.poisoned
            || doc.stroke.is_some()
            || doc.pending_layer.is_some()
            || doc.layers.last().is_none_or(Option::is_some)
            || width == 0
            || height == 0
            || width > 4096
            || height > 4096
            || pixels > MAX_PIXELS
            || doc.rgb_bytes + pixels * 3 > MAX_RGB_BYTES
        {
            return doc.reject();
        }
        doc.pending_layer = Some(RgbLayer {
            width,
            height,
            pixels: vec![0; pixels * 3],
        });
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_layer_len() -> u32 {
    DOC.with(|slot| {
        slot.borrow()
            .pending_layer
            .as_ref()
            .map_or(0, |layer| layer.pixels.len() as u32)
    })
}

/// This offset refers only to the currently owned staging buffer. It is valid
/// until the next mutating API call. JS must not retain a view across calls.
#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_layer_ptr() -> u32 {
    DOC.with(|slot| {
        slot.borrow_mut()
            .pending_layer
            .as_mut()
            .map_or(0, |layer| layer.pixels.as_mut_ptr() as u32)
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_layer_finish(written: u32) -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        if doc.poisoned {
            return doc.reject();
        }
        let Some(layer) = doc.pending_layer.take() else {
            return doc.reject();
        };
        if layer.pixels.len() != written as usize {
            return doc.reject();
        }
        let n = layer.pixels.len();
        let Some(target) = doc.layers.last_mut() else {
            return doc.reject();
        };
        if target.is_some() {
            return doc.reject();
        }
        *target = Some(layer);
        doc.rgb_bytes += n;
        1
    })
}

/// Copy result bytes synchronously before resetting or mutating the document.
#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_hybrid_output_ptr() -> u32 {
    DOC.with(|slot| {
        let doc = slot.borrow();
        if doc.bytes.is_empty() {
            0
        } else {
            doc.bytes.as_ptr() as u32
        }
    })
}
