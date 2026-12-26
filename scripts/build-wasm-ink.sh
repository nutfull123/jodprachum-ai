#!/usr/bin/env bash
set -euo pipefail
# Reproducible pinned compiler for the distributable WASM adapter.
rustup toolchain install 1.101.0 --profile minimal --target wasm32-unknown-unknown
CARGO_PROFILE_RELEASE_STRIP=true CARGO_PROFILE_RELEASE_LTO=true CARGO_PROFILE_RELEASE_CODEGEN_UNITS=1 CARGO_PROFILE_RELEASE_OPT_LEVEL=s cargo +1.101.0 build --release --target wasm32-unknown-unknown --locked -p shootnote-wasm
