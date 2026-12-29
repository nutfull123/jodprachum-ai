# Stage 08C — version endpoint

## Scope

Add GET /api/version to the Stage 08B loopback Rust server. Keep the four-field payload, exact cache-control header and existing PWA update behavior. Both implementations use src/lib/app-release.json; the test requires the release number to match package.json. Do not change the release number, update highlights, storage, login or sync. The production Next.js route still serves requests.

The native pilot reads public build metadata at startup. In production Next.js the client build ID and builtAt are embedded during the web build; a future deployment must supply the exact same values to Rust. Never substitute the independent Rust binary's commit ID for the client build ID. An optional SHOOTNOTE_SERVER_BUILD_ID override is trimmed using ECMAScript rules; absent/empty override falls back to NEXT_PUBLIC_APP_BUILD_ID or dev. Restart the local server after env changes. Only these three explicitly public metadata fields are read.

## Gates

- 12 synthetic version fixtures (defaults, server override, Unicode trim and untrimmed client values) and 25 prior config fixtures via actual HTTP; headers, HEAD, POST 405 and missing route 404.
- Verify the production-mode Next.js endpoint after build against its actual build ID and shared metadata, including the no-cache header.
- Full Rust migration gate and Vercel preview; do not cut over hosting.

```sh
node --experimental-strip-types tests/generate-api-config-reference.mjs /tmp/shootnote-config.jsonl
node --experimental-strip-types tests/generate-api-version-reference.mjs /tmp/shootnote-version.jsonl
cargo build --locked -p shootnote-api
python3 tests/verify-rust-api-http.py "$PWD/target/debug/shootnote-api" /tmp/shootnote-config.jsonl /tmp/shootnote-version.jsonl
```
