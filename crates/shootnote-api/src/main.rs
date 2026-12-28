#![forbid(unsafe_code)]

use axum::{extract::State, http::header, routing::get, Json, Router};
use serde_json::Value;
use shootnote_api::{public_config, PublicConfig};
use std::{collections::HashMap, env, net::Ipv4Addr};

const CONFIG_KEYS: [&str; 7] = [
    "GEMINI_API_KEY",
    "ACCESS_PASSCODE",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
    "BLOB_READ_WRITE_TOKEN",
];

fn read_config() -> PublicConfig {
    let values: HashMap<_, _> = CONFIG_KEYS
        .into_iter()
        .filter_map(|key| env::var(key).ok().map(|value| (key, value)))
        .collect();
    public_config(|key| values.get(key).map(String::as_str))
}

async fn config(
    State(config): State<PublicConfig>,
) -> ([(header::HeaderName, &'static str); 1], Json<Value>) {
    (
        [(header::CACHE_CONTROL, "no-store")],
        Json(config.to_json()),
    )
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let port = match env::var("SHOOTNOTE_API_PORT") {
        Ok(value) => value.parse::<u16>()?,
        Err(env::VarError::NotPresent) => 3001,
        Err(error) => return Err(error.into()),
    };
    let app = Router::new()
        .route("/api/config", get(config))
        .with_state(read_config());

    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(async {
            let listener = tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await?;
            println!(
                "ShootNote API listening on http://{}",
                listener.local_addr()?
            );
            axum::serve(listener, app).await
        })?;
    Ok(())
}
