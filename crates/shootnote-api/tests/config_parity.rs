use serde_json::Value;
use shootnote_api::public_config;
use std::{env, fs};

#[test]
fn matches_live_typescript_public_config() {
    let Some(path) = env::var_os("SHOOTNOTE_API_CONFIG_FIXTURES") else {
        assert!(
            env::var_os("CI").is_none(),
            "CI must generate the config reference"
        );
        return;
    };

    let input = fs::read_to_string(path).expect("read config reference");
    assert_eq!(input.lines().count(), 25);
    for line in input.lines() {
        let case: Value = serde_json::from_str(line).expect("parse config fixture");
        let config = public_config(|key| case["env"][key].as_str());
        assert_eq!(config.to_json(), case["expected"], "{}", case["name"]);
    }
}

#[test]
fn a_passcode_alone_does_not_enable_the_ai_endpoint() {
    let config = public_config(|key| (key == "ACCESS_PASSCODE").then_some("test passcode"));
    assert!(!config.has_server_key);
    assert!(!config.requires_passcode);
    assert_eq!(config.to_json().as_object().unwrap().len(), 4);
}
