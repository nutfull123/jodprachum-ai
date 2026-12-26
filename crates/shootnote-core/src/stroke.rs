//! Stroke hit-testing, matching the current TypeScript centerline test.

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct StrokePoint {
    pub x: f64,
    pub y: f64,
    pub pressure: f64,
}

fn point_to_segment_distance(x: f64, y: f64, a: StrokePoint, b: StrokePoint) -> f64 {
    let vx = b.x - a.x;
    let vy = b.y - a.y;
    let len2 = vx * vx + vy * vy;
    if len2 == 0.0 {
        return (x - a.x).hypot(y - a.y);
    }
    let t = (((x - a.x) * vx + (y - a.y) * vy) / len2).clamp(0.0, 1.0);
    (x - (a.x + t * vx)).hypot(y - (a.y + t * vy))
}

/// Pressure is retained in the point but intentionally not used for radius,
/// because the original centerline hit test uses only x/y and stroke size.
pub fn hit_test_stroke(
    points: &[StrokePoint],
    size: f64,
    deleted: bool,
    x: f64,
    y: f64,
    radius: f64,
) -> bool {
    if deleted || points.is_empty() || ![size, x, y, radius].iter().all(|n| n.is_finite()) {
        return false;
    }
    // Non-finite coordinates are not valid in a JSON stroke; reject them safely.
    if points.iter().any(|p| !p.x.is_finite() || !p.y.is_finite()) {
        return false;
    }
    let effective_radius = radius.max(size * 0.75);
    if points.len() == 1 {
        return (x - points[0].x).hypot(y - points[0].y) <= effective_radius;
    }
    points
        .windows(2)
        .any(|segment| point_to_segment_distance(x, y, segment[0], segment[1]) <= effective_radius)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_numbers_are_rejected() {
        let point = StrokePoint {
            x: 0.0,
            y: 0.0,
            pressure: 0.5,
        };
        assert!(!hit_test_stroke(&[point], 4.0, false, f64::NAN, 0.0, 14.0));
        assert!(!hit_test_stroke(
            &[StrokePoint {
                x: f64::INFINITY,
                ..point
            }],
            4.0,
            false,
            0.0,
            0.0,
            14.0
        ));
    }
}
