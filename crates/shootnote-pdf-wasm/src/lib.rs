//! Experimental scalar ABI for building vector PDF in the browser.
//! No raw pointers cross the boundary; all writes are synchronous.
use shootnote_core::{centerline::InputPoint, pen_input::InkTool};
use shootnote_render::{build_vector_pdf, Ink, Page, Paper};
use std::cell::RefCell;

const MAX_PAGES: usize = 64;
const MAX_POINTS: usize = 20_000;
const MAX_STROKES: usize = 10_000;
const MAX_DOTS: usize = 50_000;
const MAX_BYTES: usize = 25_000_000;

#[derive(Default)]
struct Document {
    pages: Vec<Page>,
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
        self.poisoned = true;
        0
    }
}

thread_local! {
    static DOC: RefCell<Document> = const { RefCell::new(Document {
        pages: Vec::new(), stroke: None, points: 0, strokes: 0,
        dots: 0, bytes: Vec::new(), poisoned: false
    }) };
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_pdf_abi_version() -> u32 {
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_pdf_begin() {
    DOC.with(|slot| *slot.borrow_mut() = Document::default());
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_pdf_page(width: f64, height: f64, paper: u32) -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        if doc.poisoned
            || doc.stroke.is_some()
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
pub extern "C" fn shootnote_pdf_stroke(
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
pub extern "C" fn shootnote_pdf_point(x: f64, y: f64, pressure: f64, has_pressure: u32) -> u32 {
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
pub extern "C" fn shootnote_pdf_end_stroke() -> u32 {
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
pub extern "C" fn shootnote_pdf_render() -> u32 {
    DOC.with(|slot| {
        let mut doc = slot.borrow_mut();
        doc.bytes.clear();
        if doc.poisoned || doc.stroke.is_some() {
            return doc.reject();
        }
        match build_vector_pdf(&doc.pages) {
            Ok(bytes) if bytes.len() <= MAX_BYTES => {
                doc.bytes = bytes;
                1
            }
            _ => doc.reject(),
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_pdf_len() -> u32 {
    DOC.with(|slot| slot.borrow().bytes.len() as u32)
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_pdf_byte(index: u32) -> i32 {
    DOC.with(|slot| {
        slot.borrow()
            .bytes
            .get(index as usize)
            .map_or(-1, |byte| i32::from(*byte))
    })
}
