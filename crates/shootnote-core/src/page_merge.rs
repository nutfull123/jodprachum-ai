//! Merge page geometry and optional fields. Display sorting (localeCompare)
//! remains a browser responsibility; the original page payload is identified by tag.
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq)]
pub struct PageVersion {
    pub id: String,
    pub updated_at: f64,
    pub order: f64,
    pub height: Option<f64>,
    pub width: Option<f64>,
    pub orientation: Option<String>,
    pub paper_size: Option<String>,
    pub template: Option<String>,
    pub background: Option<String>,
    pub blob: Option<String>,
    pub source_tag: String,
}

#[derive(Debug, PartialEq, Eq)]
pub struct InvalidPageNumber;

fn height_or_default(height: Option<f64>) -> f64 {
    height.filter(|h| *h != 0.0).unwrap_or(1600.0)
}

fn merge_pair(existing: &PageVersion, incoming: &PageVersion) -> PageVersion {
    let winner = if incoming.updated_at >= existing.updated_at {
        incoming
    } else {
        existing
    };
    let same_geometry = existing.orientation.as_deref().unwrap_or("portrait")
        == incoming.orientation.as_deref().unwrap_or("portrait")
        && existing
            .paper_size
            .as_deref()
            .unwrap_or("goodnotes_standard")
            == incoming
                .paper_size
                .as_deref()
                .unwrap_or("goodnotes_standard");
    let mut result = winner.clone();
    result.width = winner.width.or(existing.width);
    result.height = Some(if same_geometry {
        height_or_default(existing.height).max(height_or_default(incoming.height))
    } else {
        height_or_default(winner.height)
    });
    result.orientation = winner
        .orientation
        .clone()
        .or_else(|| existing.orientation.clone());
    result.paper_size = winner
        .paper_size
        .clone()
        .or_else(|| existing.paper_size.clone());
    result.template = winner
        .template
        .clone()
        .or_else(|| existing.template.clone());
    result.background = winner
        .background
        .clone()
        .or_else(|| existing.background.clone());
    result.blob = winner.blob.clone().or_else(|| existing.blob.clone());
    result
}

pub fn merge_pages(
    local: &[PageVersion],
    remote: &[PageVersion],
) -> Result<Vec<PageVersion>, InvalidPageNumber> {
    if local.iter().chain(remote).any(|p| {
        !p.updated_at.is_finite()
            || !p.order.is_finite()
            || p.height.is_some_and(|n| !n.is_finite())
            || p.width.is_some_and(|n| !n.is_finite())
    }) {
        return Err(InvalidPageNumber);
    }
    let mut result = Vec::new();
    let mut positions = HashMap::new();
    for page in local {
        let len = result.len();
        let position = *positions.entry(page.id.clone()).or_insert(len);
        if position == len {
            result.push(page.clone());
        } else {
            result[position] = page.clone();
        }
    }
    for page in remote {
        let len = result.len();
        let position = *positions.entry(page.id.clone()).or_insert(len);
        if position == len {
            result.push(page.clone());
        } else {
            result[position] = merge_pair(&result[position], page);
        }
    }
    Ok(result)
}
