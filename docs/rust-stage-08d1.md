# Stage 08D1 — server-side Rust /api/version

Use WebAssembly in the existing Node.js Next.js route instead of provisioning a separate backend. The route defaults to Rust for the version payload and retains the original TypeScript fallback, cache header, and JSON schema. The standalone Axum pilot remains available. Only three public build metadata strings enter WASM; no account data, keys, storage or cloud changes. `/api/config` and other API routes remain TypeScript in this step.

- The server-only artifact is in `server/wasm/`, not in the public directory. Verify SHA-256, size, ABI, memory bounds and the four-field output; instantiate separate memory each request.
- `X-ShootNote-API-Engine: rust` confirms actual Rust execution; `typescript` identifies a fallback. Set server environment variable `SHOOTNOTE_API_ENGINE=typescript` to roll back without changing the endpoint contract.
- Use the *actual* Next.js client build metadata (not the Rust build's SHA). The shared release JSON remains the source of truth; rebuild the committed WASM when it changes.
- Required: pinned compiler reproduction and byte comparison, 12 parity cases, concurrent isolation, malformed and oversized input, damaged artifact, explicit rollback, 25 prior config cases, actual Next.js route response header, previous browser/WASM regressions, preview checks before merging. Verify production header after deploy; do not report activation based on merge alone.

```sh
rustup toolchain install 1.101.0 --profile minimal --target wasm32-unknown-unknown
CARGO_PROFILE_RELEASE_STRIP=true CARGO_PROFILE_RELEASE_LTO=true CARGO_PROFILE_RELEASE_CODEGEN_UNITS=1 CARGO_PROFILE_RELEASE_OPT_LEVEL=s cargo +1.101.0 build --release --target wasm32-unknown-unknown --locked -p shootnote-api-wasm
cmp target/wasm32-unknown-unknown/release/shootnote_api_wasm.wasm server/wasm/api-version-v1.wasm
node --experimental-strip-types tests/generate-api-version-reference.mjs /tmp/version.jsonl
node --experimental-strip-types tests/verify-rust-version-wasm.mjs /tmp/version.jsonl
```
