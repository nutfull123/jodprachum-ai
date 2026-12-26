//! Ordered drag-erasure plan. The UI allocates actual fragment IDs and timestamps
//! when applying the plan, preserving existing notebook storage and CRDT format.
use crate::eraser::{erase_partially, InvalidEraseInput, PartialErase};
use crate::stroke::StrokePoint;

#[derive(Debug, Clone)]
pub struct DragStroke {
    pub page_id: Option<String>,
    pub size: f64,
    pub deleted: bool,
    pub points: Vec<StrokePoint>,
}

#[derive(Debug, PartialEq)]
pub enum DragEntry {
    Original {
        source: usize,
        deleted: bool,
    },
    Fragment {
        source: usize,
        points: Vec<StrokePoint>,
    },
}

#[derive(Debug, PartialEq)]
pub struct DragPlan {
    pub entries: Vec<DragEntry>,
    pub tombstones: Vec<usize>,
    pub any_changed: bool,
}

#[derive(Debug, Clone, Copy)]
pub struct DragRequest<'a> {
    pub page_id: &'a str,
    pub is_first_page: bool,
    pub start: [f64; 2],
    pub end: [f64; 2],
    pub radius: f64,
}

/// Inputs are indexed original stroke records (unique IDs at the caller).
/// Newly created fragments preserve the source index and never become tombstones.
pub fn erase_drag(
    strokes: &[DragStroke],
    request: DragRequest<'_>,
) -> Result<DragPlan, InvalidEraseInput> {
    if request
        .start
        .iter()
        .chain(request.end.iter())
        .chain(std::iter::once(&request.radius))
        .any(|n| !n.is_finite() || n.abs() > 1e15)
    {
        return Err(InvalidEraseInput);
    }
    let dx = request.end[0] - request.start[0];
    let dy = request.end[1] - request.start[1];
    let step = (request.radius * 0.4).max(3.0);
    let steps = (dx.hypot(dy) / step).ceil().clamp(1.0, 48.0) as u32;
    let mut entries: Vec<_> = strokes
        .iter()
        .enumerate()
        .map(|(source, stroke)| DragEntry::Original {
            source,
            deleted: stroke.deleted,
        })
        .collect();
    let mut tombstones = Vec::new();
    let mut any_changed = false;
    for s in 0..=steps {
        let t = f64::from(s) / f64::from(steps);
        let center = [request.start[0] + dx * t, request.start[1] + dy * t];
        let mut next = Vec::new();
        for entry in entries {
            let (source, deleted, points) = match &entry {
                DragEntry::Original { source, deleted } => {
                    (*source, *deleted, strokes[*source].points.as_slice())
                }
                DragEntry::Fragment { source, points } => (*source, false, points.as_slice()),
            };
            let stroke = &strokes[source];
            let page = stroke.page_id.as_deref();
            let on_page = !deleted
                && (page == Some(request.page_id)
                    || (page.unwrap_or("").is_empty() && request.is_first_page));
            if !on_page {
                next.push(entry);
                continue;
            }
            match erase_partially(points, stroke.size, false, center, request.radius)? {
                PartialErase::Unchanged => next.push(entry),
                PartialErase::Erased(runs) => {
                    any_changed = true;
                    if matches!(entry, DragEntry::Original { .. }) {
                        tombstones.push(source);
                        next.push(DragEntry::Original {
                            source,
                            deleted: true,
                        });
                    }
                    next.extend(
                        runs.into_iter()
                            .map(|points| DragEntry::Fragment { source, points }),
                    );
                }
            }
        }
        entries = next;
    }
    Ok(DragPlan {
        entries,
        tombstones,
        any_changed,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_invalid_drag() {
        assert_eq!(
            erase_drag(
                &[],
                DragRequest {
                    page_id: "p1",
                    is_first_page: true,
                    start: [f64::NAN, 0.0],
                    end: [0.0, 0.0],
                    radius: 4.0,
                }
            ),
            Err(InvalidEraseInput)
        );
    }
}
