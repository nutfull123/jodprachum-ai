#!/usr/bin/env bash
set -euo pipefail
# Remap build-machine paths embedded by serde_json panic locations.
# Do not affect the pinned browser WASM builds.
export RUSTFLAGS="--remap-path-prefix=$(pwd -P)=/shootnote --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo"
CARGO_PROFILE_RELEASE_STRIP=true CARGO_PROFILE_RELEASE_LTO=true CARGO_PROFILE_RELEASE_CODEGEN_UNITS=1 CARGO_PROFILE_RELEASE_OPT_LEVEL=s cargo +1.101.0 build --release --target wasm32-unknown-unknown --locked -p shootnote-analysis-wasm
