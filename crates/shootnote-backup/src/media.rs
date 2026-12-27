use crate::{js_truthy, object_fields, BackupError, MAX_BACKUP_BYTES};
use serde_json::value::RawValue;
use std::collections::HashSet;

fn append_ids(
    rows: &RawValue,
    key: &str,
    seen: &mut HashSet<String>,
    ids: &mut Vec<String>,
) -> Result<(), BackupError> {
    let values: Vec<&RawValue> =
        serde_json::from_str(rows.get()).map_err(|_| BackupError::InvalidJson)?;
    for value in values {
        if !value.get().starts_with('{') {
            continue;
        }
        let fields = object_fields(value)?;
        if fields
            .get("deleted")
            .is_some_and(|deleted| js_truthy(deleted))
        {
            continue;
        }
        let Some(raw_id) = fields.get(key).filter(|id| js_truthy(id)) else {
            continue;
        };
        let id: String =
            serde_json::from_str(raw_id.get()).map_err(|_| BackupError::InvalidNotebook)?;
        if seen.insert(id.clone()) {
            ids.push(id);
        }
    }
    Ok(())
}

/// List local media in item order, followed by page background order.
/// Cloud URLs and inline data are already carried in the notebook JSON.
pub fn notebook_media_ids(json: &str) -> Result<Vec<String>, BackupError> {
    if json.len() > MAX_BACKUP_BYTES {
        return Err(BackupError::TooLarge);
    }
    let raw: &RawValue = serde_json::from_str(json).map_err(|_| BackupError::InvalidJson)?;
    let root = object_fields(raw)?;
    let items = root
        .get("items")
        .filter(|items| items.get().starts_with('['))
        .ok_or(BackupError::InvalidNotebook)?;
    let mut ids = Vec::new();
    let mut seen = HashSet::new();
    append_ids(items, "mediaBlobId", &mut seen, &mut ids)?;
    if let Some(pages) = root
        .get("pages")
        .filter(|pages| pages.get().starts_with('['))
    {
        append_ids(pages, "backgroundImageBlobId", &mut seen, &mut ids)?;
    }
    Ok(ids)
}

/// Encode the ordered IDs for the browser bridge.
pub fn notebook_media_json(json: &str) -> Result<String, BackupError> {
    let ids = notebook_media_ids(json)?;
    let output = serde_json::to_string(&ids).map_err(|_| BackupError::InvalidNotebook)?;
    if output.len() > MAX_BACKUP_BYTES {
        return Err(BackupError::TooLarge);
    }
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_invalid_structure_and_non_string_reference() {
        assert_eq!(notebook_media_ids("{"), Err(BackupError::InvalidJson));
        assert_eq!(
            notebook_media_ids(r#"{"items":{}}"#),
            Err(BackupError::InvalidNotebook)
        );
        assert_eq!(
            notebook_media_ids(r#"{"items":[{"mediaBlobId":123}]}"#),
            Err(BackupError::InvalidNotebook),
        );
    }
}
