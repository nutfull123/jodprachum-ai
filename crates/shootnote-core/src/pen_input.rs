//! Pointer pressure and sampling policy matching the existing browser UI.

use crate::stroke::StrokePoint;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum InkTool {
    Pen,
    Highlighter,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct InkRenderOptions {
    pub size: f64,
    pub thinning: f64,
    pub smoothing: f64,
    pub streamline: f64,
    pub simulate_pressure: bool,
}

/// Browser pen pressure is retained; invalid or unavailable pressure uses 0.5.
pub fn normalize_pointer_pressure(is_stylus: bool, pressure: f64) -> f64 {
    if is_stylus && pressure.is_finite() && pressure > 0.0 {
        pressure
    } else {
        0.5
    }
}

/// Filter redundant samples using the same squared-distance cutoff as the web UI.
/// Nonfinite coordinates are explicitly rejected at the experimental Rust boundary.
pub fn should_append_stroke_point(last: Option<StrokePoint>, x: f64, y: f64) -> bool {
    if !x.is_finite() || !y.is_finite() {
        return false;
    }
    let Some(last) = last else {
        return true;
    };
    if !last.x.is_finite() || !last.y.is_finite() {
        return false;
    }
    let dx = x - last.x;
    let dy = y - last.y;
    dx * dx + dy * dy >= 1.44
}

/// Renderer settings are data only; the Rust outline engine is a later stage.
pub fn ink_render_options(size: f64, tool: InkTool, is_stylus: bool) -> InkRenderOptions {
    let highlighter = tool == InkTool::Highlighter;
    InkRenderOptions {
        size,
        thinning: if highlighter { 0.1 } else { 0.55 },
        smoothing: 0.55,
        streamline: 0.45,
        simulate_pressure: !is_stylus && !highlighter,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_sample_coordinates_are_rejected() {
        assert!(!should_append_stroke_point(None, f64::NAN, 0.0));
        assert!(!should_append_stroke_point(
            Some(StrokePoint {
                x: f64::INFINITY,
                y: 0.0,
                pressure: 0.5,
            }),
            1.0,
            2.0
        ));
    }
}
