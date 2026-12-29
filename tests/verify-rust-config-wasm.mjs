import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compileVerifiedConfig, encodeConfigStates, resolvePublicConfig } from "../src/lib/rust-config-server.ts";
import { getPublicConfig } from "../src/lib/public-config.ts";

const keys = [
  "GEMINI_API_KEY", "ACCESS_PASSCODE", "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN",
  "BLOB_READ_WRITE_TOKEN",
];
function setEnv(values) {
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, values);
}
const cases = (await readFile(process.argv[2], "utf8")).trim().split("\n").map(line => JSON.parse(line));
assert.equal(cases.length, 25);
for (const row of cases) {
  setEnv(row.env);
  const result = await resolvePublicConfig();
  assert.equal(result.engine, "rust", row.name);
  assert.deepEqual(result.payload, row.expected, row.name);
  const fallback = await resolvePublicConfig("typescript", () => { throw Error("must not load"); });
  assert.deepEqual(fallback, { engine: "typescript", payload: row.expected });
}
const binary = await readFile("server/wasm/api-config-v1.wasm");
const module = await compileVerifiedConfig(binary);
const wasm = (await WebAssembly.instantiate(module)).exports;
assert.equal(wasm.shootnote_config_abi(), 1);
assert.equal(wasm.shootnote_config_flags(16384), -1);
assert.equal(wasm.shootnote_config_flags(-1), -1);
const synthetic = ["", "\ufeff \t", " /// ", "private-synthetic-marker"];
for (let mask = 0; mask < 16384; mask++) {
  const env = Object.fromEntries(keys.map((key, i) => [key, synthetic[(mask >>> (2 * i)) & 3]]));
  setEnv(env);
  const encoded = encodeConfigStates(env);
  assert.equal(encoded, mask);
  const bits = wasm.shootnote_config_flags(encoded);
  const expected = getPublicConfig();
  assert.deepEqual({
    hasServerKey: Boolean(bits & 1),
    requiresPasscode: Boolean(bits & 2),
    hasCloudRooms: Boolean(bits & 4),
    hasCloudFiles: Boolean(bits & 8),
  }, expected, "mask " + mask);
}
// Only a number crosses the Rust boundary; no credentials are passed as text.
setEnv({ GEMINI_API_KEY: "synthetic-only-private-key", ACCESS_PASSCODE: "synthetic-passcode" });
const parallel = await Promise.all(Array.from({length: 12}, () => resolvePublicConfig()));
parallel.forEach(result => assert.deepEqual(result, { engine: "rust", payload: getPublicConfig() }));
const broken = Uint8Array.from(binary);
broken[0] ^= 1;
await assert.rejects(compileVerifiedConfig(broken), /integrity/);
for (const load of [() => Promise.reject(Error("missing")), () => compileVerifiedConfig(broken)]) {
  const result = await resolvePublicConfig(undefined, load);
  assert.deepEqual(result, { engine: "typescript", payload: getPublicConfig() });
}
console.log("PASS: 25 fixture cases, all 16,384 redacted state combinations, concurrent calls and fallback");
