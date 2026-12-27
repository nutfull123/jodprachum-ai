import assert from "node:assert/strict";
import {readFileSync, writeFileSync} from "node:fs";
const [wasm,native,out]=process.argv.slice(2);
const {instance}=await WebAssembly.instantiate(readFileSync(wasm),{});
const a=instance.exports;
assert.equal(a.shootnote_hybrid_abi_version(),1);
assert.ok(a.memory instanceof WebAssembly.Memory);
const ok=r=>assert.equal(r,1);
const begin=()=>a.shootnote_hybrid_begin();
const page=(w,h,p)=>ok(a.shootnote_hybrid_page(w,h,p));
function layer(){
 const w=320,h=240;
 ok(a.shootnote_hybrid_layer_begin(w,h));
 const n=a.shootnote_hybrid_layer_len(),ptr=a.shootnote_hybrid_layer_ptr();
 assert.equal(n,w*h*3);assert.ok(ptr>0&&ptr+n<=a.memory.buffer.byteLength);
 const rgb=new Uint8Array(w*h*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  rgb.set(y<120?(x<160?[255,0,0]:[0,255,0]):(x<160?[0,0,255]:[255,255,255]),(y*w+x)*3);
 }
 new Uint8Array(a.memory.buffer,ptr,n).set(rgb);
 ok(a.shootnote_hybrid_layer_finish(n));
 assert.equal(a.shootnote_hybrid_layer_ptr(),0);assert.equal(a.shootnote_hybrid_layer_len(),0);
}
function stroke(y,tool,rgb,alpha){
 ok(a.shootnote_hybrid_stroke(20,tool,1,rgb,alpha));
 for(let i=0;i<=20;i++)ok(a.shootnote_hybrid_point(40+i*10,y,0.5+i*0.01,1));
 ok(a.shootnote_hybrid_end_stroke());
}
function pdf(){
 ok(a.shootnote_hybrid_render());
 const n=a.shootnote_hybrid_len(),ptr=a.shootnote_hybrid_output_ptr();
 assert.ok(n>100&&n<=35_000_000&&ptr>0&&ptr+n<=a.memory.buffer.byteLength);
 const data=Buffer.from(new Uint8Array(a.memory.buffer,ptr,n));
 assert.equal(data.subarray(0,8).toString(),"%PDF-1.4");
 assert.equal(a.shootnote_hybrid_byte(0),data[0]);
 assert.equal(a.shootnote_hybrid_byte(n),-1);
 return data;
}
begin();page(320,240,1);layer();stroke(60,0,0,1000);stroke(180,1,0xffff00,360);
page(240,320,2);page(320,240,8);layer();
const data=pdf();assert.deepEqual(data,readFileSync(native));assert.deepEqual(pdf(),data);writeFileSync(out,data);
function rejected(){
 assert.equal(a.shootnote_hybrid_len(),0);
 assert.equal(a.shootnote_hybrid_output_ptr(),0);
 assert.equal(a.shootnote_hybrid_layer_ptr(),0);
 assert.equal(a.shootnote_hybrid_render(),0);
}
assert.equal(a.shootnote_hybrid_layer_begin(0,1),0);rejected();
begin();assert.equal(a.shootnote_hybrid_layer_begin(1,1),0);rejected();
begin();page(100,100,0);ok(a.shootnote_hybrid_layer_begin(1,1));assert.equal(a.shootnote_hybrid_layer_finish(2),0);rejected();
begin();page(100,100,0);ok(a.shootnote_hybrid_layer_begin(1,1));assert.equal(a.shootnote_hybrid_render(),0);rejected();
begin();page(100,100,0);ok(a.shootnote_hybrid_layer_begin(1,1));assert.equal(a.shootnote_hybrid_page(100,100,0),0);rejected();
begin();page(100,100,0);ok(a.shootnote_hybrid_layer_begin(1,1));ok(a.shootnote_hybrid_layer_finish(3));assert.equal(a.shootnote_hybrid_layer_begin(1,1),0);rejected();
begin();page(100,100,0);assert.equal(a.shootnote_hybrid_layer_begin(4096,4096),0);rejected();
begin();page(100,100,0);ok(a.shootnote_hybrid_layer_begin(4000,2500));ok(a.shootnote_hybrid_layer_finish(30_000_000));page(100,100,0);assert.equal(a.shootnote_hybrid_layer_begin(4000,2500),0);rejected();
begin();page(320,240,0);layer();assert.ok(pdf().length>100);
begin();assert.equal(a.shootnote_hybrid_output_ptr(),0);assert.equal(a.shootnote_hybrid_layer_ptr(),0);
console.log("Hybrid WASM: byte-identical native 3-page PDF, memory view bounds, exact-length, duplicate, incomplete, capacity and reset checks passed");
