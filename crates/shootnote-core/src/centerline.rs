//! Centerline preprocessing compatible with the app's perfect-freehand 1.2.3.
//! Derived from the MIT-licensed perfect-freehand project by Steve Ruiz.
//! Only the app's array input, streamline and size options are supported.

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct InputPoint {
    pub position: [f64; 2],
    pub pressure: Option<f64>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CenterPoint {
    pub position: [f64; 2],
    pub pressure: f64,
    pub direction: [f64; 2],
    pub distance: f64,
    pub running_length: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CenterlineError {
    InvalidInput,
}

fn mix(a: [f64; 2], b: [f64; 2], t: f64) -> [f64; 2] {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

fn pressure(p: Option<f64>, default: f64) -> f64 {
    p.filter(|p| *p >= 0.0).unwrap_or(default)
}

/// Compute the adjusted points used by the outline algorithm; never mutates input.
pub fn centerline(
    input: &[InputPoint],
    size: f64,
    streamline: f64,
    complete: bool,
) -> Result<Vec<CenterPoint>, CenterlineError> {
    if !size.is_finite()
        || size <= 0.0
        || !(0.0..=1.0).contains(&streamline)
        || input.iter().any(|p| {
            p.position.iter().any(|n| !n.is_finite() || n.abs() > 1e15)
                || p.pressure.is_some_and(|n| !n.is_finite())
        })
    {
        return Err(CenterlineError::InvalidInput);
    }
    if input.is_empty() {
        return Ok(Vec::new());
    }
    let mut points = input.to_vec();
    if input.len() == 2 {
        points.truncate(1);
        for i in 1..=4 {
            points.push(InputPoint {
                position: mix(input[0].position, input[1].position, f64::from(i) / 4.0),
                pressure: None,
            });
        }
    } else if input.len() == 1 {
        let [x, y] = input[0].position;
        points.push(InputPoint {
            position: [x + 1.0, y + 1.0],
            pressure: input[0].pressure,
        });
    }
    let t = 0.15 + (1.0 - streamline) * 0.85;
    let mut result = vec![CenterPoint {
        position: points[0].position,
        pressure: pressure(points[0].pressure, 0.25),
        direction: [1.0, 1.0],
        distance: 0.0,
        running_length: 0.0,
    }];
    let mut length = 0.0;
    let mut reached = false;
    let last = points.len() - 1;
    for (i, raw) in points.iter().enumerate().skip(1) {
        let previous = result.last().expect("first centerline point").position;
        let point = if complete && i == last {
            raw.position
        } else {
            mix(previous, raw.position, t)
        };
        if previous == point {
            continue;
        }
        let delta = [previous[0] - point[0], previous[1] - point[1]];
        let distance = delta[0].hypot(delta[1]);
        length += distance;
        if i < last && !reached {
            if length < size {
                continue;
            }
            reached = true;
        }
        result.push(CenterPoint {
            position: point,
            pressure: pressure(raw.pressure, 0.5),
            direction: [delta[0] / distance, delta[1] / distance],
            distance,
            running_length: length,
        });
    }
    result[0].direction = result.get(1).map_or([0.0, 0.0], |p| p.direction);
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_and_invalid_input() {
        assert!(centerline(&[], 4.0, 0.45, false).unwrap().is_empty());
        assert_eq!(
            centerline(&[], 0.0, 0.45, false),
            Err(CenterlineError::InvalidInput)
        );
        let bad = InputPoint {
            position: [f64::NAN, 0.0],
            pressure: None,
        };
        assert_eq!(
            centerline(&[bad], 4.0, 0.45, false),
            Err(CenterlineError::InvalidInput)
        );
    }
}
