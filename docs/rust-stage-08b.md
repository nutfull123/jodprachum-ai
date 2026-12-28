# Stage 08B — native Rust HTTP API pilot

## Scope and stop conditions

- Use the existing Stage 08A public configuration contract through Axum HTTP on loopback only. No change to the hosted Next.js routes or browser settings.
- Bind `127.0.0.1:3001` by default. `SHOOTNOTE_API_PORT` may override the port (0 permits isolated automated tests).
- Read only seven permitted environment variables at startup, retain only four readiness booleans in request state, and return JSON with `Cache-Control: no-store`. Restart after environment changes.
- HTTP GET (including query strings), HEAD (no body), POST (405), and unknown route (404) must pass against the 25 live TypeScript fixtures, using isolated synthetic environment values. No network calls to external services.
- Require the existing Rust formatting, Clippy, parity, WASM/browser and web deployment gates before merging. Login, actual cloud linking, hosting and production route cutover remain out of scope.

## Try locally

From the repository root with Rust and a locked dependency set:

```sh
cargo run --locked -p shootnote-api
# From a separate terminal:
curl http://127.0.0.1:3001/api/config
```

The endpoint is a local development pilot, not a production-ready public server. Do not expose it to the network or treat readiness flags as authentication. Existing production behavior remains unchanged.

## Reproduce the isolated HTTP test

```sh
node --experimental-strip-types tests/generate-api-config-reference.mjs /tmp/shootnote-config.jsonl
cargo build --locked -p shootnote-api
python3 tests/verify-rust-api-http.py "$PWD/target/debug/shootnote-api" /tmp/shootnote-config.jsonl
```

The test runs a fresh child server on an ephemeral loopback port for each of the 25 synthetic fixtures. Executable and lockfile are independently verified by the Rust migration gate. The Python HTTP test is intended for Linux CI (pipe readiness uses select).
