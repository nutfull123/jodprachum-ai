use serde_json::Value;
use shootnote_api::analysis_fields::normalize_analysis_fields;

#[test]
fn meeting_analysis_fields_match_typescript() {
    let Ok(path) = std::env::var("SHOOTNOTE_ANALYSIS_FIELDS_FIXTURES") else {
        if std::env::var_os("CI").is_some() {
            panic!("Missing TypeScript meeting analysis fixtures");
        }
        return;
    };
    let source = std::fs::read_to_string(path).expect("read TypeScript fixtures");
    let mut count = 0;
    for line in source.lines() {
        let row: Value = serde_json::from_str(line).expect("valid fixture");
        let actual = normalize_analysis_fields(&row["input"]);
        assert_eq!(actual, row["expected"], "case: {}", row["id"]);
        count += 1;
    }
    assert_eq!(count, 26);
}
