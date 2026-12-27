use serde_json::Value;
use shootnote_backup::notebook_media_ids;
use std::{env, fs};

#[test]
fn matches_typescript_local_media_order_and_filtering() {
    let Some(path) = env::var_os("SHOOTNOTE_MEDIA_FIXTURES") else {
        assert!(
            env::var_os("CI").is_none(),
            "CI must generate a media reference"
        );
        return;
    };
    let source = fs::read_to_string(path).expect("read generated media reference");
    assert_eq!(source.lines().count(), 11);
    for line in source.lines() {
        let row: Value = serde_json::from_str(line).expect("parse fixture");
        let raw = row["raw"].as_str().expect("input");
        let ids = notebook_media_ids(raw).expect("valid notebook");
        assert_eq!(
            serde_json::to_value(ids).unwrap(),
            row["expected"],
            "{}",
            row["name"]
        );
    }
}
