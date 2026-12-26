//! Single-circle partial eraser geometry matching the TypeScript editor.
//! IDs, timestamps and collaborative tombstones remain the caller's responsibility.
use crate::stroke::StrokePoint;

#[derive(Debug, PartialEq)]
pub enum PartialErase {
    Unchanged,
    Erased(Vec<Vec<StrokePoint>>),
}

#[derive(Debug, PartialEq, Eq)]
pub struct InvalidEraseInput;

fn densify(points: &[StrokePoint], max_step: f64) -> Vec<StrokePoint> {
    let Some(first) = points.first() else {
        return Vec::new();
    };
    let mut out = vec![*first];
    for pair in points.windows(2) {
        let [a, b] = [pair[0], pair[1]];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = dx.hypot(dy);
        if distance > max_step {
            let steps = (distance / max_step).ceil().min(200.0) as u32;
            for s in 1..steps {
                let t = f64::from(s) / f64::from(steps);
                out.push(StrokePoint {
                    x: a.x + dx * t,
                    y: a.y + dy * t,
                    pressure: a.pressure + (b.pressure - a.pressure) * t,
                });
            }
        }
        out.push(b);
    }
    out
}

/// Return retained runs only when the circle hits the stroke. An erased result
/// with no runs means the original is fully removed. Runs of one point are
/// discarded exactly as in the existing editor.
pub fn erase_partially(
    points: &[StrokePoint],
    size: f64,
    deleted: bool,
    center: [f64; 2],
    radius: f64,
) -> Result<PartialErase, InvalidEraseInput> {
    if deleted || points.is_empty() {
        return Ok(PartialErase::Unchanged);
    }
    if ![size, center[0], center[1], radius]
        .iter()
        .all(|n| n.is_finite() && n.abs() <= 1e15)
        || points.iter().any(|p| {
            [p.x, p.y, p.pressure]
                .iter()
                .any(|n| !n.is_finite() || n.abs() > 1e15)
        })
    {
        return Err(InvalidEraseInput);
    }
    let effective_radius = (radius + size * 0.2).max(4.0);
    let step_size = (effective_radius * 0.45).clamp(4.0, 8.0);
    let dense = densify(points, step_size);
    let hit = |p: &StrokePoint| (p.x - center[0]).hypot(p.y - center[1]) <= effective_radius;
    if !dense.iter().any(hit) {
        return Ok(PartialErase::Unchanged);
    }
    let mut fragments = Vec::new();
    let mut current = Vec::new();
    for point in dense {
        if hit(&point) {
            if current.len() >= 2 {
                fragments.push(std::mem::take(&mut current));
            } else {
                current.clear();
            }
        } else {
            current.push(point);
        }
    }
    if current.len() >= 2 {
        fragments.push(current);
    }
    Ok(PartialErase::Erased(fragments))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_nonfinite_inputs() {
        let p = StrokePoint {
            x: 0.0,
            y: 0.0,
            pressure: 0.5,
        };
        assert_eq!(
            erase_partially(&[p], 3.0, false, [f64::NAN, 0.0], 4.0),
            Err(InvalidEraseInput)
        );
    }
}
