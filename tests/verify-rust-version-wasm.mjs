import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolveAppVersion, compileVerifiedVersion } from "../src/lib/rust-version-server.ts";
import { getAppVersionPayload } from "../src/lib/app-version.ts";

const cases = (await readFile(process.argv[2], "utf8")).trim().split("\n").map(JSON.parse);
assert.equal(cases.length, 12);
const args = c => ["SHOOTNOTE_SERVER_BUILD_ID", "NEXT_PUBLIC_APP_BUILD_ID", "NEXT_PUBLIC_APP_BUILT_AT"].map(key => c.env[key]);
for (const c of cases) {
  const rust = await resolveAppVersion(...args(c));
  assert.equal(rust.engine, "rust", c.name);
  assert.deepEqual(rust.payload, c.expected, c.name);
  const fallback = await resolveAppVersion(...args(c), "typescript", () => { throw Error("must not load"); });
  assert.equal(fallback.engine, "typescript");
  assert.deepEqual(fallback.payload, c.expected);
}
const parallel = await Promise.all(cases.map(c => resolveAppVersion(...args(c))));
parallel.forEach((r, i) => {
  assert.equal(r.engine, "rust");
  assert.deepEqual(r.payload, cases[i].expected);
});
const fallback = await resolveAppVersion("new", "old", "", undefined, () => Promise.reject(Error("missing artifact")));
assert.equal(fallback.engine, "typescript");
assert.deepEqual(fallback.payload, getAppVersionPayload("new", "old", ""));
const corrupt = Uint8Array.from(await readFile("server/wasm/api-version-v1.wasm"));
corrupt[0] ^= 1;
await assert.rejects(compileVerifiedVersion(corrupt), /integrity/);
const corrupted = await resolveAppVersion("new", "old", "", undefined, () => compileVerifiedVersion(corrupt));
assert.equal(corrupted.engine, "typescript");
const tooLong = "x".repeat(16 * 1024);
const oversized = await resolveAppVersion(tooLong, "old", "");
assert.equal(oversized.engine, "typescript");
assert.equal(oversized.payload.buildId, tooLong);
// Exercise malformed packets with the actual binary, and ensure no stale response.
const wasm = (await WebAssembly.instantiate(await compileVerifiedVersion(await readFile("server/wasm/api-version-v1.wasm")))).exports;
function run(text, delta = 0) {
  const bytes = new TextEncoder().encode(text);
  assert.equal(wasm.shootnote_version_begin(bytes.length), 1);
  new Uint8Array(wasm.memory.buffer, wasm.shootnote_version_input_ptr(), bytes.length).set(bytes);
  return wasm.shootnote_version_run(bytes.length + delta);
}
assert.equal(run('[null,"dev",""]'), 1);
assert.ok(wasm.shootnote_version_output_len() > 0);
for (const text of ["null", "[]", "[1,null,null]", "[null,null,null,null]", "{", "[{},null,null]"]) {
  assert.equal(run(text), 0);
  assert.equal(wasm.shootnote_version_output_len(), 0);
}
assert.equal(run('[null,"dev",""]', -1), 0);
assert.equal(wasm.shootnote_version_output_len(), 0);
assert.equal(wasm.shootnote_version_begin(16 * 1024 + 1), 0);
assert.equal(wasm.shootnote_version_output_len(), 0);
console.log("PASS: 12 Rust server WASM version cases, concurrency, rollback, integrity and malformed inputs");
