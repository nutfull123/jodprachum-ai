import assert from "node:assert/strict";
import { getPublicConfig } from "../src/lib/public-config.ts";

const response = await fetch("http://127.0.0.1:3010/api/config", { signal: AbortSignal.timeout(5000) });
assert.equal(response.status, 200);
assert.equal(response.headers.get("x-shootnote-api-engine"), "rust");
assert.equal(response.headers.get("cache-control"), "no-store");
assert.deepEqual(await response.json(), getPublicConfig());
console.log("PASS: production-mode Next.js /api/config uses Rust with identical public flags");
