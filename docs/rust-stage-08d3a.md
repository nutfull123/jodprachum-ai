# Stage 08D3A — math recognition response parity

Port the existing output projection of POST /api/math/recognize to native Rust.
The actual route still uses the extracted, unchanged TypeScript projection. No
credential, image bytes, provider calls, authentication, cloud or notebook
storage changes. This is not yet server-side WASM activation.

Acceptance: 30 synthetic JSON fixtures generated from the exact TypeScript
helper used by the route, including Thai, math symbols, whitespace, JS truthiness,
the display fallback before trimming, invalid field types, null and mixed
steps arrays. Match success values exactly; match failure class (not the JS
exception wording). Rust handles representable serde_json inputs only; a later
adapter must fall back for unsupported JS values such as unpaired surrogates
and preserve existing error behavior. Both provider I/O and login/cloud are
out of scope. Require fmt, Clippy, cargo test and the full existing CI gate.

```sh
node --experimental-strip-types tests/generate-math-recognition-reference.mjs /tmp/math-recognition.jsonl
SHOOTNOTE_MATH_RECOGNITION_FIXTURES=/tmp/math-recognition.jsonl cargo test --locked -p shootnote-api
```
