# Stage 08D4A — native meeting analysis fields parity

Scope: deterministic base projection of Gemini analysis (meeting title, summary,
participants, decisions, blockers, topics, tasks and transcript text/IDs/time
strings). Preserve legacy defaults, whitespace, order, duplicate IDs, priorities,
first-topic fallback and omission of unresolved topicId in JSON. Native code
has no provider calls or credentials. Transcript seconds and mindMap are
explicitly excluded and remain host-derived; they require separate parity gates.
No production route, storage, provider, auth, or cloud changes.

Acceptance: 26 synthetic JSON fixtures generated from the actual unchanged
TypeScript normalizeGeminiAnalysis; remove only mindMap and transcript.seconds
from the oracle. Include malformed JSON values, Thai/Unicode, links, priorities,
duplicate/generated IDs, time strings and a long transcript. Require Rust unit
tests, fmt, Clippy, full regression (including previous WASM byte parity) and
Vercel preview. No real AI calls. Later activation must preserve unsupported
JS input fallback (including lone UTF-16 surrogates) and verify derived fields.

```sh
node --experimental-strip-types tests/generate-analysis-fields-reference.mjs /tmp/analysis-fields.jsonl
SHOOTNOTE_ANALYSIS_FIELDS_FIXTURES=/tmp/analysis-fields.jsonl cargo test --locked -p shootnote-api
```
