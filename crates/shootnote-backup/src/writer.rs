use crate::{object_fields, BackupError, MAX_BACKUP_BYTES};
use serde_json::value::RawValue;

const MAX_FORMAT_DEPTH: usize = 64;

fn is_json_space(c: char) -> bool {
    matches!(c, ' ' | '\n' | '\r' | '\t')
}

fn newline(output: &mut String, depth: usize) {
    output.push('\n');
    output.extend(std::iter::repeat_n(' ', depth * 2));
}

/// Wrap notebook JSON in the existing v1 format and apply two-space indentation.
///
/// The caller's JSON determines field order and string/number spelling. For compact
/// JSON.stringify output this matches the legacy writer without converting numbers
/// or reordering keys. The input must be a bare notebook object.
pub fn write_notebook_backup(json: &str) -> Result<String, BackupError> {
    if json.len() > MAX_BACKUP_BYTES {
        return Err(BackupError::TooLarge);
    }
    let raw: &RawValue = serde_json::from_str(json).map_err(|_| BackupError::InvalidJson)?;
    let fields = object_fields(raw)?;
    if !["strokes", "items"]
        .iter()
        .all(|key| fields.get(*key).is_some_and(|v| v.get().starts_with('[')))
    {
        return Err(BackupError::InvalidNotebook);
    }

    let mut output = String::with_capacity(json.len().saturating_add(64).min(MAX_BACKUP_BYTES));
    output.push_str("{\n  \"format\": \"shootnote-v1\",\n  \"notebook\": ");
    let mut depth = 1;
    let mut in_string = false;
    let mut escaped = false;
    let mut chars = raw.get().chars().peekable();
    while let Some(c) = chars.next() {
        if in_string {
            output.push(c);
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == '"' {
                in_string = false;
            }
        } else if !is_json_space(c) {
            match c {
                '"' => {
                    in_string = true;
                    output.push(c);
                }
                '{' | '[' => {
                    output.push(c);
                    while chars.next_if(|c| is_json_space(*c)).is_some() {}
                    let close = if c == '{' { '}' } else { ']' };
                    if chars.next_if_eq(&close).is_some() {
                        output.push(close);
                    } else {
                        depth += 1;
                        if depth > MAX_FORMAT_DEPTH {
                            return Err(BackupError::TooLarge);
                        }
                        newline(&mut output, depth);
                    }
                }
                '}' | ']' => {
                    depth -= 1;
                    newline(&mut output, depth);
                    output.push(c);
                }
                ',' => {
                    output.push(',');
                    newline(&mut output, depth);
                }
                ':' => output.push_str(": "),
                _ => output.push(c),
            }
        }
        if output.len() > MAX_BACKUP_BYTES {
            return Err(BackupError::TooLarge);
        }
    }
    output.push_str("\n}");
    if output.len() > MAX_BACKUP_BYTES {
        return Err(BackupError::TooLarge);
    }
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::read_notebook_backup;

    #[test]
    fn preserves_original_tokens_and_round_trips() {
        let raw = r#" { "items" : [ ], "strokes" : [ ], "title":"ไทย {[],}\"", "x":1e2 } "#;
        let backup = write_notebook_backup(raw).unwrap();
        assert!(backup.contains("\"x\": 1e2"));
        assert!(backup.contains(r#""title": "ไทย {[],}\"""#));
        assert_eq!(read_notebook_backup(&backup).unwrap().notebook_json, "{\n    \"items\": [],\n    \"strokes\": [],\n    \"title\": \"ไทย {[],}\\\"\",\n    \"x\": 1e2\n  }");
    }

    #[test]
    fn rejects_invalid_shape_and_bounds() {
        assert_eq!(
            write_notebook_backup("{}"),
            Err(BackupError::InvalidNotebook)
        );
        assert_eq!(write_notebook_backup("{"), Err(BackupError::InvalidJson));
        let raw = format!(
            "{{\"items\":[],\"strokes\":[],\"extra\":{}0{}}}",
            "[".repeat(MAX_FORMAT_DEPTH),
            "]".repeat(MAX_FORMAT_DEPTH)
        );
        assert_eq!(write_notebook_backup(&raw), Err(BackupError::TooLarge));
    }
}
