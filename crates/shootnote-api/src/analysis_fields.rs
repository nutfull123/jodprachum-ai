//! Native pilot for the deterministic fields of the AI meeting summary.
//! Transcript seconds and mind-map construction remain with the existing host.
use crate::js_trim;
use serde_json::{json, Value};
use std::collections::HashSet;

fn string(value: &Value) -> &str {
    value.as_str().map(js_trim).unwrap_or("")
}

fn default_string(value: &Value, fallback: &str) -> String {
    let value = string(value);
    if value.is_empty() {
        fallback.to_owned()
    } else {
        value.to_owned()
    }
}

fn array(value: &Value) -> &[Value] {
    value.as_array().map(Vec::as_slice).unwrap_or(&[])
}

fn strings(value: &Value) -> Vec<&str> {
    array(value)
        .iter()
        .map(string)
        .filter(|value| !value.is_empty())
        .collect()
}

fn priority(value: &Value) -> &str {
    match value.as_str() {
        Some("high") => "high",
        Some("low") => "low",
        _ => "medium",
    }
}

fn add_topic_id<'a>(
    output: &mut Value,
    raw: &Value,
    ids: &HashSet<&'a str>,
    fallback: Option<&'a str>,
) {
    let candidate = string(&raw["topicId"]);
    let selected = if ids.contains(candidate) {
        Some(candidate)
    } else {
        fallback
    };
    // JSON.stringify omits the original TypeScript undefined property.
    if let Some(id) = selected {
        output["topicId"] = json!(id);
    }
}

/// Preserve the current output for JSON data representable in serde_json.
/// IDs, task order, duplicate topics, defaults and missing link semantics are
/// intentionally unchanged. The host will derive seconds and mindMap later.
pub fn normalize_analysis_fields(raw: &Value) -> Value {
    let topics: Vec<Value> = array(&raw["topics"])
        .iter()
        .enumerate()
        .map(|(i, topic)| {
            json!({
                "id": default_string(&topic["id"], &format!("topic-{}", i + 1)),
                "title": default_string(&topic["title"], &format!("หัวข้อที่ {}", i + 1)),
                "startTime": string(&topic["startTime"]),
                "endTime": string(&topic["endTime"]),
                "summary": string(&topic["summary"]),
                "keyPoints": strings(&topic["keyPoints"]),
                "decisions": strings(&topic["decisions"]),
                "colorIndex": i % 6,
            })
        })
        .collect();
    let ids: HashSet<&str> = topics.iter().filter_map(|t| t["id"].as_str()).collect();
    let fallback = topics.first().and_then(|t| t["id"].as_str());
    let tasks: Vec<Value> = array(&raw["tasks"])
        .iter()
        .enumerate()
        .map(|(i, task)| {
            let mut output = json!({
                "id": default_string(&task["id"], &format!("task-{}", i + 1)),
                "title": default_string(&task["title"], &format!("งานติดตาม {}", i + 1)),
                "description": string(&task["description"]),
                "assignee": default_string(&task["assignee"], "ไม่ระบุ"),
                "dueDate": string(&task["dueDate"]),
                "priority": priority(&task["priority"]),
                "status": "todo",
                "timestamp": string(&task["timestamp"]),
            });
            add_topic_id(&mut output, task, &ids, fallback);
            output
        })
        .collect();
    let transcript: Vec<Value> = array(&raw["transcript"])
        .iter()
        .enumerate()
        .map(|(i, segment)| {
            let mut output = json!({
                "id": format!("seg-{}", i + 1),
                "timestamp": default_string(&segment["timestamp"], "00:00"),
                "speaker": default_string(&segment["speaker"], "ผู้พูด"),
                "text": string(&segment["text"]),
            });
            add_topic_id(&mut output, segment, &ids, fallback);
            output
        })
        .collect();
    json!({
        "meetingTitle": default_string(&raw["meetingTitle"], "สรุปผลการประชุม"),
        "executiveSummary": default_string(&raw["executiveSummary"], "สรุปใจความสำคัญจากการถอดเสียงประชุม"),
        "participants": strings(&raw["participants"]),
        "keyDecisions": strings(&raw["keyDecisions"]),
        "blockers": strings(&raw["blockers"]),
        "topics": topics,
        "tasks": tasks,
        "transcript": transcript,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_topics_omits_links() {
        let result = normalize_analysis_fields(&json!({"tasks":[{}], "transcript":[{}]}));
        assert!(result["tasks"][0].get("topicId").is_none());
        assert!(result["transcript"][0].get("topicId").is_none());
    }

    #[test]
    fn invalid_topic_uses_first_default_id() {
        let result = normalize_analysis_fields(
            &json!({"topics":[null, {"id":"valid"}], "tasks":[{"topicId":"missing"},{"topicId":" valid "}]}),
        );
        assert_eq!(result["tasks"][0]["topicId"], "topic-1");
        assert_eq!(result["tasks"][1]["topicId"], "valid");
    }
}
