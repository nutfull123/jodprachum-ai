use serde_json::Value;
use shootnote_backup::{read_notebook_backup, BackupError};
use std::{env, fs};

#[test]
fn matches_live_typescript_backup_reader() {
    let Some(path) = env::var_os("SHOOTNOTE_BACKUP_FIXTURES") else {
        assert!(
            env::var_os("CI").is_none(),
            "CI must generate the TypeScript backup reference"
        );
        return;
    };

    let file = fs::read_to_string(path).expect("read generated backup reference");
    let mut count = 0;
    for line in file.lines() {
        let case: Value = serde_json::from_str(line).expect("parse fixture");
        let name = case["name"].as_str().expect("fixture name");
        let raw = case["raw"].as_str().expect("fixture input");
        let outcome = case["outcome"].as_str().expect("fixture outcome");

        let result = read_notebook_backup(raw);
        match outcome {
            "accepted" => {
                let result = result.unwrap_or_else(|error| panic!("{name}: {error:?}"));
                let value: Value = serde_json::from_str(result.notebook_json).unwrap();
                // JS JSON.stringify normalizes negative zero when writing the reference.
                let mut value = value;
                if value["notebook"].as_f64() == Some(0.0) {
                    value["notebook"] = Value::from(0);
                }
                assert_eq!(value, case["notebook"], "{name}");
            }
            "invalid-notebook" => assert_eq!(result, Err(BackupError::InvalidNotebook), "{name}"),
            "invalid-json" => assert_eq!(result, Err(BackupError::InvalidJson), "{name}"),
            _ => panic!("unrecognized fixture outcome: {outcome}"),
        }
        count += 1;
    }
    assert!(count >= 21, "unexpectedly incomplete reference");
}
