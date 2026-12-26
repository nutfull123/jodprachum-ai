import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const [wasm,oracle]=process.argv.slice(2);
const {instance}=await WebAssembly.instantiate(readFileSync(wasm),{});
const w=instance.exports;
assert.equal(w.shootnote_abi_version(),1);
const readPath=()=>new TextDecoder().decode(Uint8Array.from({length:w.shootnote_ink_path_len()},(_,i)=>w.shootnote_ink_path_byte(i)));
const rows=readFileSync(oracle,"utf8").trimEnd().split("\n");
for(const line of rows){
 const [name,size,tool,stylus,raw,,expected]=line.split("\t");
 w.shootnote_ink_begin();
 for(const p of raw==="-"?[]:raw.split(";")){
  const [x,y,pressure]=p.split(",").map(Number);
  assert.equal(w.shootnote_ink_push(x,y,pressure??0,pressure===undefined?0:1),1,name);
 }
 assert.equal(w.shootnote_ink_render(Number(size),tool==="pen"?0:1,stylus==="true"?1:0),1,name);
 assert.equal(readPath(),expected==="-"?"":expected,name);
 assert.equal(w.shootnote_ink_path_byte(w.shootnote_ink_path_len()),-1);
}
w.shootnote_ink_begin();
assert.equal(w.shootnote_ink_push(NaN,0,0.5,1),0);
assert.equal(w.shootnote_ink_render(4,0,1),0);
assert.equal(w.shootnote_ink_path_len(),0);
w.shootnote_ink_begin();
assert.equal(w.shootnote_ink_push(12,18,0.5,1),1);
assert.equal(w.shootnote_ink_render(4,0,1),1);
assert.ok(w.shootnote_ink_path_len()>0);
assert.equal(w.shootnote_ink_render(4,9,1),0);
assert.equal(w.shootnote_ink_path_len(),0);
w.shootnote_ink_begin();
assert.equal(w.shootnote_ink_render(4,0,1),1);
assert.equal(readPath(),"");
assert.equal(rows.length,54);
console.log("WASM ink: "+rows.length+" real SVG parity cases plus ABI error/reset checks passed");
