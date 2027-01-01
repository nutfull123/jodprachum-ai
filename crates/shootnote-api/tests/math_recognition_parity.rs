use serde_json::{json, Value};
use shootnote_api::math_recognition::normalize_math_recognition;

#[test]
fn math_recognition_matches_typescript() {
    let Ok(path) = std::env::var("SHOOTNOTE_MATH_RECOGNITION_FIXTURES") else {
        if std::env::var_os("CI").is_some() {
            panic!("Missing TypeScript math recognition fixtures");
        }
        return;
    };
    let source = std::fs::read_to_string(path).expect("read TypeScript fixtures");
    let mut count = 0;
    for line in source.lines() {
        let record: Value = serde_json::from_str(line).expect("valid fixture");
        let actual = match normalize_math_recognition(&record["input"]) {
            Ok(result) => json!({"ok":true,"result":result}),
            Err(_) => json!({"ok":false}),
        };
        assert_eq!(actual, record["expected"], "case: {}", record["id"]);
        count += 1;
    }
    assert_eq!(count, 30);
}
