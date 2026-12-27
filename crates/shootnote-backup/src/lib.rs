//! Compatibility reader for current and legacy ShootNote JSON backups.
use serde_json::value::RawValue;
use std::collections::BTreeMap;

pub const MAX_BACKUP_BYTES: usize = 16 * 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub enum BackupError {
    TooLarge,
    InvalidJson,
    InvalidNotebook,
}

#[derive(Debug, PartialEq, Eq)]
pub enum BackupLayout {
    Envelope,
    Legacy,
}

#[derive(Debug, PartialEq, Eq)]
pub struct NotebookBackup<'a> {
    pub layout: BackupLayout,
    /// The original notebook JSON object, without reserialization.
    pub notebook_json: &'a str,
}

type Fields<'a> = BTreeMap<String, &'a RawValue>;

fn object_fields(raw: &RawValue) -> Result<Fields<'_>, BackupError> {
    if !raw.get().starts_with('{') {
        return Err(BackupError::InvalidNotebook);
    }
    serde_json::from_str(raw.get()).map_err(|_| BackupError::InvalidJson)
}

fn js_truthy(raw: &RawValue) -> bool {
    match raw.get() {
        "false" | "null" | "\"\"" => false,
        number
            if number
                .as_bytes()
                .first()
                .is_some_and(|b| matches!(*b, b'-' | b'0'..=b'9')) =>
        {
            !number.parse::<f64>().is_ok_and(|value| value == 0.0)
        }
        _ => true,
    }
}

/// Validates the original import shape and borrows the selected notebook JSON.
/// The existing web importer remains the fallback for inputs this parser cannot handle.
pub fn read_notebook_backup(json: &str) -> Result<NotebookBackup<'_>, BackupError> {
    if json.len() > MAX_BACKUP_BYTES {
        return Err(BackupError::TooLarge);
    }
    let root: &RawValue = serde_json::from_str(json).map_err(|_| BackupError::InvalidJson)?;
    let root_fields = object_fields(root)?;
    let (layout, notebook, fields) = match root_fields.get("notebook").filter(|v| js_truthy(v)) {
        Some(wrapped) => (BackupLayout::Envelope, *wrapped, object_fields(wrapped)?),
        None => (BackupLayout::Legacy, root, root_fields),
    };
    let has_array = |key| fields.get(key).is_some_and(|v| v.get().starts_with('['));
    if !has_array("strokes") || !has_array("items") {
        return Err(BackupError::InvalidNotebook);
    }
    Ok(NotebookBackup {
        layout,
        notebook_json: notebook.get(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_original_notebook_slice() {
        let notebook = r#"{ "strokes": [], "title": "สมุด 📝", "future": 1e2, "items": [] }"#;
        let raw = format!(r#"{{"notebook": {notebook}}}"#);
        let result = read_notebook_backup(&raw).unwrap();
        assert_eq!(result.layout, BackupLayout::Envelope);
        assert_eq!(result.notebook_json, notebook);
        assert!(std::ptr::eq(
            result.notebook_json.as_ptr(),
            raw[raw.find(notebook).unwrap()..].as_ptr()
        ));
    }

    #[test]
    fn caps_input_size_in_bytes_before_parsing() {
        let json = " ".repeat(MAX_BACKUP_BYTES + 1);
        assert_eq!(read_notebook_backup(&json), Err(BackupError::TooLarge));
    }

    #[test]
    fn rejects_truncated_and_wrong_shape_input() {
        assert_eq!(read_notebook_backup("{"), Err(BackupError::InvalidJson));
        assert_eq!(
            read_notebook_backup(r#"{"items":[],"strokes":{}}"#),
            Err(BackupError::InvalidNotebook),
        );
    }
}

#[cfg(any(not(target_arch = "wasm32"), feature = "writer"))]
mod writer;

#[cfg(any(not(target_arch = "wasm32"), feature = "writer"))]
pub use writer::write_notebook_backup;

#[cfg(any(not(target_arch = "wasm32"), feature = "media"))]
mod media;

#[cfg(any(not(target_arch = "wasm32"), feature = "media"))]
pub use media::{notebook_media_ids, notebook_media_json};
