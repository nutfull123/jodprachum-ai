# Stage 08D2 — server-side Rust config API

Keep the existing Next.js route and return only the same four booleans. A server-only adapter classifies seven allowlisted environment variables into two-bit states: absent/empty, whitespace-only, slash-only, other. The WASM ABI takes one 14-bit integer and returns four bits. It never receives actual credential strings. Representative literals reuse the existing Rust public_config logic (primary values retain precedence before trim, aliases selected independently). TypeScript still handles JS string classification and HTTP adapter.

No changes to credentials, account login, cloud sync, or endpoints for AI/cloud/storage. The response includes no-store and X-ShootNote-API-Engine (rust or typescript). SHOOTNOTE_API_ENGINE=typescript rolls back both Rust public routes. Automatic fallback handles missing/corrupt binaries, bad ABI or invalid flags.

Gates: 25 TypeScript-generated fixtures, exhaustive 16,384 classifications, invalid mask, concurrency, fallback, digest and pinned binary byte equality, actual production-mode Next.js response and full prior regression suite. Do not expose wasm under public/; validate live deployment before reporting Production activation.

```sh
rustup toolchain install 1.101.0 --profile minimal --target wasm32-unknown-unknown
bash scripts/build-wasm-api-config.sh
cmp target/wasm32-unknown-unknown/release/shootnote_config_wasm.wasm server/wasm/api-config-v1.wasm
node --experimental-strip-types tests/generate-api-config-reference.mjs /tmp/config.jsonl
node --experimental-strip-types tests/verify-rust-config-wasm.mjs /tmp/config.jsonl
```
