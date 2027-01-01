import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileVerifiedAnalysis,resolveMeetingAnalysis} from "../src/lib/rust-analysis-server.ts";
import {normalizeGeminiAnalysis} from "../src/lib/gemini-server.ts";
const wire = x=>JSON.parse(JSON.stringify(x));
const rows=(await readFile(process.argv[2],"utf8")).trim().split("\n").map(JSON.parse);
assert.equal(rows.length,26);
for(const {id,input} of rows){
  const expected=wire(normalizeGeminiAnalysis(input));
  const actual=await resolveMeetingAnalysis(input);
  assert.equal(actual.engine,"rust",id);
  assert.deepEqual(wire(actual.analysis),expected,id);
  const back=await resolveMeetingAnalysis(input,"typescript",()=>{throw Error("must not load")});
  assert.equal(back.engine,"typescript",id);
  assert.deepEqual(wire(back.analysis),expected,id);
}
const bytes=await readFile("server/wasm/api-analysis-v1.wasm");
const module=await compileVerifiedAnalysis(bytes);
const wasm=(await WebAssembly.instantiate(module)).exports;
assert.equal(wasm.shootnote_analysis_abi(),1);
assert.equal(wasm.shootnote_analysis_prepare(0),0);
assert.equal(wasm.shootnote_analysis_prepare(1048577),0);
assert.equal(wasm.shootnote_analysis_finish(),0);
assert.equal(wasm.shootnote_analysis_output(),0);
function inputRaw(value){
  const raw=new TextEncoder().encode(value);
  const ptr=wasm.shootnote_analysis_prepare(raw.length);
  new Uint8Array(wasm.memory.buffer,ptr,raw.length).set(raw);
  return wasm.shootnote_analysis_finish();
}
assert.ok(inputRaw('{"meetingTitle":"ไทย"}')>0);
assert.ok(wasm.shootnote_analysis_output()>0);
assert.equal(wasm.shootnote_analysis_finish(),0);
assert.equal(wasm.shootnote_analysis_output(),0);
assert.equal(inputRaw('bad json'),0);
assert.equal(inputRaw(JSON.stringify({tasks:Array(8193).fill(null)})),0);
const corrupt=Uint8Array.from(bytes);corrupt[0]^=1;
await assert.rejects(compileVerifiedAnalysis(corrupt),/integrity/);
for(const raw of [{meetingTitle:"\ud800"},{meetingTitle:"x".repeat(1048576)},{tasks:Array(8193).fill(null)}]){
  const result=await resolveMeetingAnalysis(raw);
  assert.equal(result.engine,"typescript");
  assert.deepEqual(wire(result.analysis),wire(normalizeGeminiAnalysis(raw)));
}
for(const load of [()=>Promise.reject(Error("missing")),()=>compileVerifiedAnalysis(corrupt)]){
  const raw={meetingTitle:"ทดสอบ"};
  const result=await resolveMeetingAnalysis(raw,undefined,load);
  assert.equal(result.engine,"typescript");
  assert.deepEqual(wire(result.analysis),wire(normalizeGeminiAnalysis(raw)));
}
const parallel=await Promise.all(Array.from({length:16},(_,i)=>resolveMeetingAnalysis({meetingTitle:"ประชุม "+i})));
parallel.forEach((v,i)=>{assert.equal(v.engine,"rust");assert.equal(v.analysis.meetingTitle,"ประชุม "+i)});
console.log("PASS: 26 full meeting response fixtures including seconds and mindMap, ABI, rollback, capacity and concurrency");
