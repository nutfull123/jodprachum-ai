use shootnote_api::public_config;

const KEYS: [&str; 7] = [
    "GEMINI_API_KEY",
    "ACCESS_PASSCODE",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
    "BLOB_READ_WRITE_TOKEN",
];

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_config_abi() -> u32 {
    1
}

// Each input is classified on the server before crossing the WASM boundary:
// 0 = absent/empty, 1 = nonempty whitespace, 2 = slash-only, 3 = other.
// Representative literals preserve public_config semantics without credentials.
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_config_flags(states: u32) -> u32 {
    if states >= (1 << (2 * KEYS.len())) {
        return u32::MAX;
    }
    let config = public_config(|key| {
        let index = KEYS.iter().position(|candidate| *candidate == key)?;
        match (states >> (2 * index)) & 3 {
            0 => None,
            1 => Some(" "),
            2 => Some("/"),
            _ => Some("x"),
        }
    });
    u32::from(config.has_server_key)
        | (u32::from(config.requires_passcode) << 1)
        | (u32::from(config.has_cloud_rooms) << 2)
        | (u32::from(config.has_cloud_files) << 3)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_bits_are_rejected() {
        assert_eq!(shootnote_config_flags(1 << 14), u32::MAX);
        assert_eq!(shootnote_config_flags(u32::MAX), u32::MAX);
    }

    #[test]
    fn no_config_and_all_config() {
        assert_eq!(shootnote_config_flags(0), 0);
        assert_eq!(shootnote_config_flags((1 << 14) - 1), 15);
    }
}
