//! Native parity pilot for the math recognition API response.
//! No provider communication or credentials; not wired into production yet.
use crate::js_trim;
use serde_json::{json, Value};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NormalizeError {
    NullPayload,
    NonStringField,
}

fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(value) => *value,
        Value::Number(value) => value.as_f64().is_some_and(|n| n != 0.0),
        Value::String(value) => !value.is_empty(),
        Value::Array(_) | Value::Object(_) => true,
    }
}

fn trimmed(value: &Value) -> Result<&str, NormalizeError> {
    if !truthy(value) {
        return Ok("");
    }
    value
        .as_str()
        .map(js_trim)
        .ok_or(NormalizeError::NonStringField)
}

/// Mirror the JS projection for parsed, representable JSON. In particular,
/// displayText falls back before trimming, and steps are not coerced or filtered.
/// Reject values for which JS would throw, instead of inventing a result.
pub fn normalize_math_recognition(parsed: &Value) -> Result<Value, NormalizeError> {
    if parsed.is_null() {
        return Err(NormalizeError::NullPayload);
    }
    let expression = &parsed["expression"];
    let display = &parsed["displayText"];
    let display = if truthy(display) { display } else { expression };
    let steps = parsed["steps"].as_array().cloned().unwrap_or_default();
    Ok(json!({
        "expression": trimmed(expression)?,
        "displayText": trimmed(display)?,
        "solution": trimmed(&parsed["solution"])?,
        "steps": steps,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_null_and_truthy_nonstrings() {
        assert_eq!(
            normalize_math_recognition(&Value::Null),
            Err(NormalizeError::NullPayload)
        );
        for input in [
            json!({"expression":true}),
            json!({"displayText":[]}),
            json!({"solution":7}),
        ] {
            assert_eq!(
                normalize_math_recognition(&input),
                Err(NormalizeError::NonStringField)
            );
        }
    }

    #[test]
    fn whitespace_display_does_not_fall_back() {
        assert_eq!(
            normalize_math_recognition(
                &json!({"expression":" x = 3 ", "displayText":" \u{feff}\n"})
            )
            .unwrap(),
            json!({"expression":"x = 3","displayText":"","solution":"","steps":[]})
        );
    }
}
