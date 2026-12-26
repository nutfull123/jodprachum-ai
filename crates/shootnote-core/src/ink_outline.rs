//! Round-capped ink outlines for ShootNote's existing pen/highlighter settings.
//! Adapted from MIT-licensed perfect-freehand (Steve Ruiz); see notice.
use crate::centerline::{centerline, CenterlineError, InputPoint};
use crate::pen_input::{ink_render_options, InkTool};

type Point = [f64; 2];
const FIXED_PI: f64 = std::f64::consts::PI + 0.0001;

fn add(a: Point, b: Point) -> Point {
    [a[0] + b[0], a[1] + b[1]]
}
fn sub(a: Point, b: Point) -> Point {
    [a[0] - b[0], a[1] - b[1]]
}
fn scale(a: Point, s: f64) -> Point {
    [a[0] * s, a[1] * s]
}
fn perpendicular(a: Point) -> Point {
    [a[1], -a[0]]
}
fn dot(a: Point, b: Point) -> f64 {
    a[0] * b[0] + a[1] * b[1]
}
fn norm(a: Point) -> Point {
    scale(a, 1.0 / a[0].hypot(a[1]))
}
fn mix(a: Point, b: Point, t: f64) -> Point {
    add(a, scale(sub(b, a), t))
}
fn distance_squared(a: Point, b: Point) -> f64 {
    let d = sub(a, b);
    dot(d, d)
}
fn rotate(point: Point, center: Point, radians: f64) -> Point {
    let [x, y] = sub(point, center);
    let (sin, cos) = radians.sin_cos();
    add([x * cos - y * sin, x * sin + y * cos], center)
}
fn simulated(previous: f64, distance: f64, size: f64) -> f64 {
    let speed = (distance / size).min(1.0);
    let target = (1.0 - speed).min(1.0);
    (previous + (target - previous) * (speed * 0.275)).min(1.0)
}
fn radius_for(size: f64, thinning: f64, pressure: f64) -> f64 {
    size * (0.5 - thinning * (0.5 - pressure))
}

/// Same limited option set as the existing app, with default round caps and no taper.
pub fn ink_outline(
    input: &[InputPoint],
    size: f64,
    tool: InkTool,
    is_stylus: bool,
) -> Result<Vec<Point>, CenterlineError> {
    let options = ink_render_options(size, tool, is_stylus);
    let points = centerline(input, size, options.streamline, false)?;
    let Some(first) = points.first() else {
        return Ok(Vec::new());
    };
    let last = points.last().expect("nonempty centerline");
    let min_distance = (size * options.smoothing).powi(2);
    let mut left = Vec::new();
    let mut right = Vec::new();
    let mut prev_pressure = points.iter().take(10).fold(first.pressure, |acc, p| {
        let pressure = if options.simulate_pressure {
            simulated(acc, p.distance, size)
        } else {
            p.pressure
        };
        (acc + pressure) / 2.0
    });
    let mut radius = radius_for(size, options.thinning, last.pressure);
    let mut first_radius = None;
    let mut prev_vector = first.direction;
    let mut prev_left = first.position;
    let mut prev_right = first.position;
    let mut prev_sharp = false;
    for (i, p) in points.iter().enumerate() {
        let is_last = i == points.len() - 1;
        if !is_last && last.running_length - p.running_length < 3.0 {
            continue;
        }
        let pressure = if options.simulate_pressure {
            simulated(prev_pressure, p.distance, size)
        } else {
            p.pressure
        };
        radius = radius_for(size, options.thinning, pressure);
        first_radius.get_or_insert(radius);
        radius = radius.max(0.01);
        let next = points.get(i + 1).map_or(p.direction, |p| p.direction);
        let next_dot = if is_last { 1.0 } else { dot(p.direction, next) };
        let next_sharp = next_dot < 0.0;
        if (dot(p.direction, prev_vector) < 0.0 && !prev_sharp) || next_sharp {
            let offset = scale(perpendicular(prev_vector), radius);
            let mut t = 0.0;
            while t <= 1.0 {
                prev_left = rotate(sub(p.position, offset), p.position, FIXED_PI * t);
                prev_right = rotate(add(p.position, offset), p.position, -FIXED_PI * t);
                left.push(prev_left);
                right.push(prev_right);
                t += 1.0 / 13.0;
            }
            if next_sharp {
                prev_sharp = true;
            }
            continue;
        }
        prev_sharp = false;
        if is_last {
            let offset = scale(perpendicular(p.direction), radius);
            left.push(sub(p.position, offset));
            right.push(add(p.position, offset));
            continue;
        }
        let offset = scale(perpendicular(mix(next, p.direction, next_dot)), radius);
        let l = sub(p.position, offset);
        let r = add(p.position, offset);
        if i <= 1 || distance_squared(prev_left, l) > min_distance {
            left.push(l);
            prev_left = l;
        }
        if i <= 1 || distance_squared(prev_right, r) > min_distance {
            right.push(r);
            prev_right = r;
        }
        prev_pressure = pressure;
        prev_vector = p.direction;
    }
    if points.len() == 1 {
        let dot_radius = first_radius.filter(|n| *n != 0.0).unwrap_or(radius);
        let start = add(
            first.position,
            scale(
                norm(perpendicular(sub(
                    first.position,
                    add(first.position, [1.0, 1.0]),
                ))),
                -dot_radius,
            ),
        );
        let mut outline = Vec::new();
        let mut t = 1.0 / 13.0;
        while t <= 1.0 {
            outline.push(rotate(start, first.position, FIXED_PI * 2.0 * t));
            t += 1.0 / 13.0;
        }
        return Ok(outline);
    }
    let start_right = right[0];
    let end_start = add(
        last.position,
        scale(perpendicular(scale(last.direction, -1.0)), radius),
    );
    let mut t = 1.0 / 29.0;
    while t < 1.0 {
        left.push(rotate(end_start, last.position, FIXED_PI * 3.0 * t));
        t += 1.0 / 29.0;
    }
    left.extend(right.into_iter().rev());
    let mut t = 1.0 / 13.0;
    while t <= 1.0 {
        left.push(rotate(start_right, first.position, FIXED_PI * t));
        t += 1.0 / 13.0;
    }
    Ok(left)
}
