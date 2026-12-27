//! Vector paper primitives matching the existing raster export background.
use crate::{valid_dimension, RenderError};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Paper {
    Plain,
    Lined,
    Grid,
    Dotted,
    Cream,
    Cornell,
    DarkLined,
    DarkGrid,
    DarkDotted,
}

impl Paper {
    pub fn from_template(template: &str) -> Option<Self> {
        Some(match template {
            "blank" => Self::Plain,
            "lined" => Self::Lined,
            "grid" => Self::Grid,
            "dotted" => Self::Dotted,
            "cream" => Self::Cream,
            "cornell" => Self::Cornell,
            "dark_lined" => Self::DarkLined,
            "dark_grid" => Self::DarkGrid,
            "dark_dotted" => Self::DarkDotted,
            _ => return None,
        })
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Primitive {
    Background {
        rgb: [u8; 3],
        width: f64,
        height: f64,
    },
    Line {
        rgb: [u8; 3],
        width: f64,
        from: [f64; 2],
        to: [f64; 2],
    },
    Dot {
        rgb: [u8; 3],
        center: [f64; 2],
        radius: f64,
    },
}

pub fn paper_primitives(paper: Paper, w: f64, h: f64) -> Result<Vec<Primitive>, RenderError> {
    if !valid_dimension(w) || !valid_dimension(h) {
        return Err(RenderError::InvalidPage);
    }
    let dark = matches!(
        paper,
        Paper::DarkLined | Paper::DarkGrid | Paper::DarkDotted
    );
    let bg = if dark {
        [24, 27, 32]
    } else if paper == Paper::Cream {
        [253, 248, 236]
    } else {
        [255, 255, 255]
    };
    let mut result = vec![Primitive::Background {
        rgb: bg,
        width: w,
        height: h,
    }];
    if matches!(
        paper,
        Paper::Lined | Paper::Cream | Paper::Cornell | Paper::DarkLined
    ) {
        let rgb = if dark {
            [42, 48, 59]
        } else if paper == Paper::Cream {
            [237, 226, 200]
        } else {
            [226, 232, 240]
        };
        let mut y = 36.0;
        while y < h {
            result.push(Primitive::Line {
                rgb,
                width: 1.0,
                from: [0.0, y],
                to: [w, y],
            });
            y += 36.0;
        }
        if paper != Paper::Cream {
            let x = if paper == Paper::Cornell {
                239.0
            } else {
                84.0
            };
            result.push(Primitive::Line {
                rgb: if dark {
                    [127, 29, 29]
                } else {
                    [252, 165, 165]
                },
                width: 1.5,
                from: [x, 0.0],
                to: [x, h],
            });
        }
    } else if matches!(paper, Paper::Grid | Paper::DarkGrid) {
        let rgb = if dark { [42, 48, 59] } else { [229, 231, 235] };
        let mut x = 28.0;
        while x < w {
            result.push(Primitive::Line {
                rgb,
                width: 1.0,
                from: [x, 0.0],
                to: [x, h],
            });
            x += 28.0;
        }
        let mut y = 28.0;
        while y < h {
            result.push(Primitive::Line {
                rgb,
                width: 1.0,
                from: [0.0, y],
                to: [w, y],
            });
            y += 28.0;
        }
    } else if matches!(paper, Paper::Dotted | Paper::DarkDotted) {
        // Avoid allocating unbounded vector content for pathological pages.
        if ((w / 24.0).ceil() - 1.0) * ((h / 24.0).ceil() - 1.0) > 100_000.0 {
            return Err(RenderError::InvalidPage);
        }
        let rgb = if dark { [59, 66, 82] } else { [203, 213, 225] };
        let mut x = 24.0;
        while x < w {
            let mut y = 24.0;
            while y < h {
                result.push(Primitive::Dot {
                    rgb,
                    center: [x, y],
                    radius: 1.3,
                });
                y += 24.0;
            }
            x += 24.0;
        }
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_bounds_or_excessive_dots_fail_closed() {
        assert_eq!(Paper::from_template("unknown"), None);
        assert_eq!(
            paper_primitives(Paper::Grid, f64::NAN, 30.0),
            Err(RenderError::InvalidPage)
        );
        assert_eq!(
            paper_primitives(Paper::Dotted, 20_000.0, 20_000.0),
            Err(RenderError::InvalidPage)
        );
    }
}
