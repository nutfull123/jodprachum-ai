//! SVG serialization of an already-computed closed stroke outline.
//! The pressure-dependent outline itself is deliberately not computed here.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StrokePathError {
    InvalidCoordinate,
}

// Logical editor coordinates are far smaller than this bound. It also keeps
// the decimal conversion and point averaging safely within supported limits.
const MAX_COORDINATE: f64 = 1e15;

fn valid(value: f64) -> bool {
    value.is_finite() && value.abs() <= MAX_COORDINATE
}

// Match JavaScript Number.toFixed(1), including ties away from zero, binary
// representation around decimal ties and negative values rounding to -0.0.
// Use exact IEEE-754 significand arithmetic before rounding to tenths.
fn fixed_one(value: f64) -> String {
    let bits = value.abs().to_bits();
    let exponent = ((bits >> 52) & 0x7ff) as i32;
    let fraction = bits & ((1_u64 << 52) - 1);
    let (significand, shift) = if exponent == 0 {
        (fraction, -1074)
    } else {
        (fraction | (1_u64 << 52), exponent - 1023 - 52)
    };
    let numerator = u128::from(significand) * 10;
    let tenths = if shift >= 0 {
        numerator << (shift as u32)
    } else {
        let denominator_shift = (-shift) as u32;
        if denominator_shift >= 128 {
            0
        } else {
            (numerator + (1_u128 << (denominator_shift - 1))) >> denominator_shift
        }
    };
    let sign = if value < 0.0 { "-" } else { "" };
    format!("{sign}{}.{:01}", tenths / 10, tenths % 10)
}

/// Convert the outline points into the same M/Q/Z path as the legacy renderer.
pub fn outline_to_svg_path(points: &[[f64; 2]]) -> Result<String, StrokePathError> {
    if points.iter().flatten().any(|value| !valid(*value)) {
        return Err(StrokePathError::InvalidCoordinate);
    }
    let Some(first) = points.first() else {
        return Ok(String::new());
    };
    let [x, y] = *first;
    let mut path = format!("M {} {}", fixed_one(x), fixed_one(y));
    if points.len() == 1 {
        path.push_str(" Z");
        return Ok(path);
    }
    for pair in points.windows(2) {
        let [x0, y0] = pair[0];
        let [x1, y1] = pair[1];
        path.push_str(&format!(
            " Q {} {} {} {}",
            fixed_one(x0),
            fixed_one(y0),
            fixed_one((x0 + x1) / 2.0),
            fixed_one((y0 + y1) / 2.0)
        ));
    }
    let last = points.last().expect("Nonempty outline");
    path.push_str(&format!(
        " Q {} {} {} {} Z",
        fixed_one(last[0]),
        fixed_one(last[1]),
        fixed_one(x),
        fixed_one(y)
    ));
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_outline_coordinates_are_rejected() {
        for point in [[f64::NAN, 0.0], [0.0, f64::INFINITY], [1e16, 0.0]] {
            assert_eq!(
                outline_to_svg_path(&[point]),
                Err(StrokePathError::InvalidCoordinate)
            );
        }
    }

    #[test]
    fn negative_zero_and_decimal_ties_match_js() {
        assert_eq!(fixed_one(-0.0), "0.0");
        assert_eq!(fixed_one(-0.01), "-0.0");
        assert_eq!(fixed_one(1.25), "1.3");
        assert_eq!(fixed_one(-1.25), "-1.3");
        assert_eq!(fixed_one(2.55), "2.5");
        assert_eq!(fixed_one(2.65), "2.6");
    }
}
