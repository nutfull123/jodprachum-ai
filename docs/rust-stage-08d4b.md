# Stage 08D4B — server-side meeting analysis WASM

The production analysis SSE route uses the Stage 08D4A Rust projection after
parsing the Gemini result. No audio, API credentials, HTTP request or unrelated
top-level response fields enter WASM. Each invocation has its own instance,
checked memory bounds, digest/ABI, 1 MiB input, 4 MiB output, at most 8192 items
per major array. Unsupported UTF-16, larger values or other failures use the
legacy TypeScript normalizer. The existing seconds and mindMap functions run
on the host, so the full analysis JSON remains unchanged. Add engine to the
SSE result envelope (not the saved analysis). SHOOTNOTE_API_ENGINE=typescript
rolls back. HTTP, auth, provider I/O, storage and cloud unchanged.

Acceptance: 26 full result parity cases through checked-in/pinned WASM,
including derived fields; ABI failures, oversized values, surrogate, integrity,
rollback, 16 concurrent invocations. Actual Next.js SSE tests with isolated
mock Gemini fetch: metadata, split SSE text, cleanup, valid result, fallback,
malformed response, upstream error and 401. All previous gates still required.
No real Gemini key or data used; live authenticated upstream behavior remains
unverified.
