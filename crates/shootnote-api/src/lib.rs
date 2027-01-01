#![forbid(unsafe_code)]

use serde_json::{json, Value};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PublicConfig {
    pub has_server_key: bool,
    pub requires_passcode: bool,
    pub has_cloud_rooms: bool,
    pub has_cloud_files: bool,
}

impl PublicConfig {
    pub fn to_json(self) -> Value {
        json!({
            "hasServerKey": self.has_server_key,
            "requiresPasscode": self.requires_passcode,
            "hasCloudRooms": self.has_cloud_rooms,
            "hasCloudFiles": self.has_cloud_files,
        })
    }
}

fn js_trim(value: &str) -> &str {
    // Match ECMAScript String.trim, including BOM and excluding U+0085.
    value.trim_matches(|c| {
        matches!(c, '\t'..='\r' | ' ' | '\u{2000}'..='\u{200a}')
            || "\u{00a0}\u{1680}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}\u{feff}".contains(c)
    })
}

/// Derive the existing HTTP response from the server's environment.
/// The response type cannot contain credential strings.
pub fn public_config<'a>(get: impl Fn(&str) -> Option<&'a str>) -> PublicConfig {
    let has = |key| get(key).is_some_and(|value| !js_trim(value).is_empty());
    // The established JS fallback is applied before trimming the selected value.
    let redis = |primary, legacy| {
        get(primary)
            .filter(|value| !value.is_empty())
            .or_else(|| get(legacy))
            .map(js_trim)
            .unwrap_or("")
    };
    let has_server_key = has("GEMINI_API_KEY");
    let redis_url = redis("UPSTASH_REDIS_REST_URL", "KV_REST_API_URL").trim_end_matches('/');
    let redis_token = redis("UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_TOKEN");
    PublicConfig {
        has_server_key,
        requires_passcode: has_server_key && has("ACCESS_PASSCODE"),
        has_cloud_rooms: !redis_url.is_empty() && !redis_token.is_empty(),
        has_cloud_files: has("BLOB_READ_WRITE_TOKEN"),
    }
}

/// Match the existing Next.js public release payload, using the same release metadata.
/// For the native pilot, client build metadata is supplied with the server environment.
pub fn public_version(
    server_build_id: Option<&str>,
    client_build_id: Option<&str>,
    built_at: Option<&str>,
) -> Value {
    let release: Value = serde_json::from_str(include_str!("../../../src/lib/app-release.json"))
        .expect("valid embedded release metadata");
    let build_id = server_build_id
        .map(js_trim)
        .filter(|value| !value.is_empty())
        .or_else(|| client_build_id.filter(|value| !value.is_empty()))
        .unwrap_or("dev");
    json!({
        "buildId": build_id,
        "version": release["version"].as_str().expect("release version string"),
        "builtAt": built_at.unwrap_or(""),
        "highlights": release["highlights"].as_array().expect("release highlights array"),
    })
}

pub mod math_recognition;

pub mod analysis_fields;
