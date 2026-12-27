import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
const [wasm,nativeInk,nativePaper,outInk,outPaper]=process.argv.slice(2);
if(!outPaper)throw Error("Usage: wasm nativeInk nativePaper outInk outPaper");
const {instance}=await WebAssembly.instantiate(readFileSync(wasm),{});
const a=instance.exports;
assert.equal(a.shootnote_pdf_abi_version(),1);
const ok=(r)=>assert.equal(r,1);
const begin=()=>a.shootnote_pdf_begin();
const page=(w,h,p)=>ok(a.shootnote_pdf_page(w,h,p));
function stroke(y,tool,size,rgb,opacity){
 ok(a.shootnote_pdf_stroke(size,tool,1,rgb,opacity));
 for(let i=0;i<=20;i++)ok(a.shootnote_pdf_point(100+i*10,y,0.5+i*0.01,1));
 ok(a.shootnote_pdf_end_stroke());
}
function result(){
 ok(a.shootnote_pdf_render());
 const n=a.shootnote_pdf_len();
 assert.ok(n>100&&n<=25_000_000);
 const bytes=Buffer.alloc(n);
 for(let i=0;i<n;i++){const b=a.shootnote_pdf_byte(i);assert.ok(b>=0&&b<=255);bytes[i]=b;}
 assert.equal(a.shootnote_pdf_byte(n),-1);
 assert.equal(bytes.subarray(0,8).toString(),"%PDF-1.4");
 return bytes;
}
begin();
page(400,300,1);
stroke(100,0,12,0x000000,1000);
stroke(170,1,28,0xffff00,360);
page(300,400,0);
stroke(170,0,8,0x0028c8,1000);
const ink=result();
assert.deepEqual(ink,readFileSync(nativeInk));
assert.deepEqual(result(),ink);
writeFileSync(outInk,ink);
begin();
for(let i=0;i<9;i++)page(320,240,i);
const paper=result();
assert.deepEqual(paper,readFileSync(nativePaper));
writeFileSync(outPaper,paper);
function poisoned(){
 assert.equal(a.shootnote_pdf_len(),0);
 assert.equal(a.shootnote_pdf_byte(0),-1);
 assert.equal(a.shootnote_pdf_render(),0);
 assert.equal(a.shootnote_pdf_page(100,100,0),0);
}
assert.equal(a.shootnote_pdf_page(NaN,200,0),0);poisoned();
begin();assert.equal(a.shootnote_pdf_render(),0);poisoned();
begin();assert.equal(a.shootnote_pdf_page(1,1,9),0);poisoned();
begin();page(100,100,0);assert.equal(a.shootnote_pdf_stroke(2,0,0,0,1001),0);poisoned();
begin();page(100,100,0);ok(a.shootnote_pdf_stroke(2,0,1,0,1000));assert.equal(a.shootnote_pdf_point(Infinity,1,0.5,1),0);poisoned();
begin();page(100,100,0);ok(a.shootnote_pdf_stroke(2,0,1,0,1000));assert.equal(a.shootnote_pdf_render(),0);poisoned();
begin();for(let i=0;i<64;i++)page(100,100,0);assert.equal(a.shootnote_pdf_page(100,100,0),0);poisoned();
begin();page(4000,4000,3);assert.equal(a.shootnote_pdf_page(4000,4000,3),0);poisoned();
begin();page(100,100,0);ok(a.shootnote_pdf_stroke(2,0,1,0,1000));for(let i=0;i<20000;i++)ok(a.shootnote_pdf_point(i,0,0,0));assert.equal(a.shootnote_pdf_point(0,0,0,0),0);poisoned();
begin();page(100,100,0);assert.ok(result().length>100);
console.log("PDF WASM: byte-identical native 2-page ink and 9-page paper PDFs; reset, repeat, state, invalid input and capacity checks passed");
