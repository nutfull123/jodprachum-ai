import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compileVerifiedMath, resolveMathRecognition } from "../src/lib/rust-math-server.ts";
import { normalizeMathRecognition } from "../src/lib/math-recognition-result.ts";

const rows = (await readFile(process.argv[2], "utf8")).trim().split("\n").map(JSON.parse);
assert.equal(rows.length, 30);
const fallbackIds = new Set(["number","boolean","string","array","steps-mixed"]);
let rustCount = 0;
for (const {id,input,expected} of rows) {
  if (!expected.ok) {
    await assert.rejects(resolveMathRecognition(input), TypeError, id);
    continue;
  }
  const result = await resolveMathRecognition(input);
  assert.equal(result.engine, fallbackIds.has(id) ? "typescript" : "rust", id);
  if (result.engine === "rust") rustCount++;
  assert.deepEqual(result.payload, expected.result, id);
  assert.deepEqual(await resolveMathRecognition(input, "typescript", () => {throw Error("must not load");}),
    {engine:"typescript",payload:expected.result},id);
}
assert.ok(rustCount >= 15);
const bytes = await readFile("server/wasm/api-math-v1.wasm");
const module = await compileVerifiedMath(bytes);
const wasm = (await WebAssembly.instantiate(module)).exports;
assert.equal(wasm.shootnote_math_abi(), 1);
assert.equal(wasm.shootnote_math_prepare(0), 0);
assert.equal(wasm.shootnote_math_prepare(262145), 0);
assert.equal(wasm.shootnote_math_finish(), 0);
assert.equal(wasm.shootnote_math_output(), 0);
const input = new TextEncoder().encode('{"expression":"x"}');
const ptr = wasm.shootnote_math_prepare(input.length);
new Uint8Array(wasm.memory.buffer, ptr, input.length).set(input);
assert.ok(wasm.shootnote_math_finish() > 0);
assert.ok(wasm.shootnote_math_output() > 0);
assert.equal(wasm.shootnote_math_finish(), 0);
assert.equal(wasm.shootnote_math_output(), 0);
const bad = Uint8Array.from(bytes); bad[0] ^= 1;
await assert.rejects(compileVerifiedMath(bad), /integrity/);
for (const load of [() => Promise.reject(Error("missing")),() => compileVerifiedMath(bad)]) {
  assert.deepEqual(await resolveMathRecognition({expression:" x "},undefined,load),
    {engine:"typescript",payload:normalizeMathRecognition({expression:" x "})});
}
for (const input of [{expression:"a".repeat(262144)},{expression:"\ud800"},{solution:Infinity},{steps:[1,"hello"]}]) {
  if (input.solution === Infinity) await assert.rejects(resolveMathRecognition(input), TypeError);
  else assert.deepEqual(await resolveMathRecognition(input), {engine:"typescript",payload:normalizeMathRecognition(input)});
}
const parallel = await Promise.all(Array.from({length:32},(_,i)=>resolveMathRecognition({expression:" x="+i})));
parallel.forEach((v,i)=>assert.deepEqual(v,{engine:"rust",payload:normalizeMathRecognition({expression:" x="+i})}));
console.log(`PASS: 30 fixture cases (${rustCount} Rust successes), malformed/boundary/rollback/concurrency`);
