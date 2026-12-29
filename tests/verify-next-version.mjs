import assert from "node:assert/strict";
import nextConfig from "../next.config.mjs";
import { getAppVersionPayload } from "../src/lib/app-version.ts";

const endpoint = "http://127.0.0.1:3010/api/version";
const expected = getAppVersionPayload(
  process.env.SHOOTNOTE_SERVER_BUILD_ID,
  nextConfig.env.NEXT_PUBLIC_APP_BUILD_ID,
  nextConfig.env.NEXT_PUBLIC_APP_BUILT_AT,
);
const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
assert.equal(response.status, 200);
assert.equal(response.headers.get("x-shootnote-api-engine"), "rust");
assert.equal(response.headers.get("cache-control"), "no-store, no-cache, must-revalidate, max-age=0");
assert.deepEqual(await response.json(), expected);
console.log("PASS: production-mode Next.js /api/version matches shared release contract");
