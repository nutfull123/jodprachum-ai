# Stage 08D3B — server-side math recognition WASM

The existing Next.js POST handler calls a verified server-only Rust WASM
module for the output projection after parsing the model response. No image,
key, request, other provider fields, or credentials enter WASM. The host
passes only supported response fields; the instance is isolated per request.
Input 256 KiB, output 768 KiB; explicit prepare/finish with owned memory,
checked spans, artifact hash and ABI. Unpaired surrogates, mixed steps, unusual
types, oversized values and artifact failures fall back to unchanged TypeScript.
SHOOTNOTE_API_ENGINE=typescript rolls back. No change to provider calls, auth,
storage or cloud. The response engine header only appears on successful responses.

Gate: existing 30 fixtures through actual compiled WASM/legacy helper, raw ABI
invalid states, hash mismatch, rollback, concurrent requests, oversized and
surrogate cases, pinned byte parity. Production-mode Next.js POST smoke uses a
CI-only fetch preload that intercepts Gemini and blocks real calls. Test success
Rust and mixed steps fallback, 400, 401, 429 and 500. Run previous full gate.

Live end-to-end Gemini recognition is not verified without the user's key;
do not make paid calls or activate Login/Cloud. Production verification can
confirm deploy and anonymous 401 only, not a real successful AI response.
