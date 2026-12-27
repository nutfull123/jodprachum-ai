import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { readWasmBackup, writeWasmBackup } from "../src/lib/rust-backup.ts";

const [compiled, reference, asset] = process.argv.slice(2);
const data = readFileSync(compiled);
const wasm = Uint8Array.from(data).buffer;
const cases = readFileSync(reference, "utf8").trim().split("\n").map(line => JSON.parse(line));
assert.ok(cases.length >= 21);
for (const fixture of cases) {
  const notebook = await readWasmBackup(wasm, fixture.raw);
  assert.deepEqual(JSON.parse(JSON.stringify(notebook)), fixture.notebook ?? null, fixture.name);
  if (fixture.compactNotebook) {
    assert.equal(await writeWasmBackup(wasm, fixture.compactNotebook), fixture.writtenBackup, fixture.name);
  }
}
const legacy = '{"items":[],"strokes":[],"notebook":null}';
const { instance } = await WebAssembly.instantiate(wasm, {});
const a = instance.exports;
const bytes = new TextEncoder().encode(legacy);
assert.equal(a.shootnote_backup_abi_version(), 2);
assert.equal(a.shootnote_backup_begin(16 * 1024 * 1024 + 1), 0);
assert.equal(a.shootnote_backup_input_ptr(), 0);
assert.equal(a.shootnote_backup_begin(bytes.length), 1);
new Uint8Array(a.memory.buffer, a.shootnote_backup_input_ptr(), bytes.length).set(bytes);
assert.equal(a.shootnote_backup_validate(bytes.length - 1), 0);
assert.equal(a.shootnote_backup_output_len(), 0);
assert.equal(a.shootnote_backup_validate(bytes.length), 1);
assert.equal(a.shootnote_backup_output_offset(), 0);
assert.equal(a.shootnote_backup_output_len(), bytes.length);
assert.equal(a.shootnote_backup_write(bytes.length), 1);
assert.ok(a.shootnote_backup_written_ptr() > 0);
assert.ok(a.shootnote_backup_written_len() > bytes.length);
assert.equal(a.shootnote_backup_output_len(), 0);
assert.equal(a.shootnote_backup_write(bytes.length - 1), 0);
assert.equal(a.shootnote_backup_written_len(), 0);
assert.equal(a.shootnote_backup_written_ptr(), 0);
assert.equal(await writeWasmBackup(wasm, '{"strokes":[]}'), null);
assert.equal(a.shootnote_backup_begin(0), 0);
assert.equal(a.shootnote_backup_output_len(), 0);
if (asset) {
  const checkedIn = JSON.parse(readFileSync(asset, "utf8"));
  assert.equal(checkedIn.abiVersion, 2);
  assert.equal(checkedIn.sha256, createHash("sha256").update(data).digest("hex"));
  assert.deepEqual(Buffer.from(checkedIn.base64, "base64"), data);
}
console.log(`Backup WASM passed ${cases.length} live cases and memory/reset checks${asset ? ", including checked-in bytes" : ""}`);
