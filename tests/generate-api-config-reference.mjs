import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { getPublicConfig } from "../src/lib/public-config.ts";

const keys = ["GEMINI_API_KEY", "ACCESS_PASSCODE", "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "BLOB_READ_WRITE_TOKEN"];

const cases = Array.from({ length: 16 }, (_, mask) => [
  `flags-${mask}`, {
    ...(mask & 1 ? { GEMINI_API_KEY: "test-ai-key" } : {}),
    ...(mask & 2 ? { ACCESS_PASSCODE: "test-passcode" } : {}),
    ...(mask & 4 ? { UPSTASH_REDIS_REST_URL: "https://cache.test///", UPSTASH_REDIS_REST_TOKEN: "test-room-token" } : {}),
    ...(mask & 8 ? { BLOB_READ_WRITE_TOKEN: "test-file-token" } : {}),
  },
]);
cases.push(
  ["legacy pair", { KV_REST_API_URL: "https://cache.test/", KV_REST_API_TOKEN: "token" }],
  ["empty newer values allow fallback", { UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "", KV_REST_API_URL: "https://cache.test/", KV_REST_API_TOKEN: "token" }],
  ["whitespace primary token takes precedence", { UPSTASH_REDIS_REST_URL: "https://cache.test", UPSTASH_REDIS_REST_TOKEN: "\u2009", KV_REST_API_TOKEN: "token" }],
  ["whitespace primary URL takes precedence", { UPSTASH_REDIS_REST_URL: " ", KV_REST_API_URL: "https://cache.test", KV_REST_API_TOKEN: "token" }],
  ["fallback fields selected independently", { UPSTASH_REDIS_REST_URL: "https://cache.test", KV_REST_API_TOKEN: "token" }],
  ["URL slashes only", { UPSTASH_REDIS_REST_URL: " /// ", UPSTASH_REDIS_REST_TOKEN: "token" }],
  ["URL with no token", { UPSTASH_REDIS_REST_URL: "https://cache.test" }],
  ["Unicode BOM, Thai and ideographic spaces", { GEMINI_API_KEY: "\ufeff", ACCESS_PASSCODE: "ทดสอบ", BLOB_READ_WRITE_TOKEN: "\u3000" }],
  ["U+0085 remains significant", { GEMINI_API_KEY: "\u0085", ACCESS_PASSCODE: "\u0085" }],
);

const path = process.argv[2];
if (!path) throw Error("Pass the config reference path");
const records = cases.map(([name, env]) => {
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, env);
  const expected = getPublicConfig();
  assert.deepEqual(Object.keys(expected), ["hasServerKey", "requiresPasscode", "hasCloudRooms", "hasCloudFiles"]);
  assert.ok(Object.values(expected).every(value => typeof value === "boolean"));
  return { name, env, expected };
});
writeFileSync(path, records.map(row => JSON.stringify(row)).join("\n") + "\n");
console.log(`Generated ${records.length} TypeScript public config cases with synthetic values`);
