import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createRustInkEngine, initializeRustInk, tryRustInkPath} from "../src/lib/rust-ink.ts";
const [wasmPath,oracle]=process.argv.slice(2);
const binary=readFileSync(wasmPath);
const artifact=JSON.parse(readFileSync(new URL("../public/wasm/ink-v1.json",import.meta.url),"utf8"));
assert.equal(createHash("sha256").update(binary).digest("hex"),artifact.sha256);
assert.deepEqual(Buffer.from(artifact.base64,"base64"),binary,"checked-in distribution must match the pinned build");
const engine=await createRustInkEngine(Uint8Array.from(binary).buffer);
const rows=readFileSync(oracle,"utf8").trimEnd().split("\n");
for(const line of rows){
 const [name,size,tool,stylus,raw,,expected]=line.split("\t");
 const points=raw==="-"?[]:raw.split(";").map(p=>p.split(",").map(Number));
 assert.equal(engine(points,{size:Number(size),tool,isStylus:stylus==="true"}),expected==="-"?"":expected,name);
}
assert.equal(engine([[NaN,0,1]],{size:4,tool:"pen",isStylus:true}),null);
assert.equal(await initializeRustInk(""),false);
assert.equal(tryRustInkPath([[0,0,1]],{size:4,tool:"pen",isStylus:true}),null);
console.log("Web adapter: "+rows.length+" SVG cases, distribution digest, opt-in default and failure checks passed");
