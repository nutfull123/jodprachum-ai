//! Experimental scalar-only WASM ABI. No raw pointer or borrowed memory crosses
//! the boundary; the caller must finish a synchronous stroke per instance.
use shootnote_core::{
    centerline::InputPoint, ink_outline::ink_outline, pen_input::InkTool,
    stroke_path::outline_to_svg_path,
};
use std::cell::RefCell;

const MAX_POINTS: usize = 100_000;
const MAX_COORD: f64 = 1e7;

#[derive(Default)]
struct InkBuffer {
    points: Vec<InputPoint>,
    path: Vec<u8>,
    poisoned: bool,
}

thread_local! {
    static INK: RefCell<InkBuffer> = const { RefCell::new(InkBuffer {
        points: Vec::new(), path: Vec::new(), poisoned: false
    }) };
}

/// ABI version, independent of the app's storage format.
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_abi_version() -> u32 {
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_ink_begin() {
    INK.with(|slot| {
        let mut ink = slot.borrow_mut();
        ink.points.clear();
        ink.path.clear();
        ink.poisoned = false;
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_ink_push(x: f64, y: f64, pressure: f64, has_pressure: u32) -> u32 {
    INK.with(|slot| {
        let mut ink = slot.borrow_mut();
        ink.path.clear();
        if ink.poisoned
            || ink.points.len() >= MAX_POINTS
            || !x.is_finite()
            || !y.is_finite()
            || x.abs() > MAX_COORD
            || y.abs() > MAX_COORD
            || has_pressure > 1
            || (has_pressure == 1 && (!pressure.is_finite() || pressure.abs() > 1000.0))
        {
            ink.poisoned = true;
            return 0;
        }
        ink.points.push(InputPoint {
            position: [x, y],
            pressure: (has_pressure == 1).then_some(pressure),
        });
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_ink_render(size: f64, tool: u32, stylus: u32) -> u32 {
    INK.with(|slot| {
        let mut ink = slot.borrow_mut();
        ink.path.clear();
        if ink.poisoned || !size.is_finite() || size <= 0.0 || size > 5000.0 || stylus > 1 {
            return 0;
        }
        let tool = match tool {
            0 => InkTool::Pen,
            1 => InkTool::Highlighter,
            _ => return 0,
        };
        let Ok(outline) = ink_outline(&ink.points, size, tool, stylus == 1) else {
            return 0;
        };
        let Ok(path) = outline_to_svg_path(&outline) else {
            return 0;
        };
        ink.path = path.into_bytes();
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_ink_path_len() -> u32 {
    INK.with(|slot| slot.borrow().path.len() as u32)
}

/// -1 indicates an out-of-range index (including when rendering failed).
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_ink_path_byte(index: u32) -> i32 {
    INK.with(|slot| {
        slot.borrow()
            .path
            .get(index as usize)
            .map_or(-1, |byte| i32::from(*byte))
    })
}
