import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {planVectorPdf, renderVectorPdf, wantsRustPdf} from "../src/lib/rust-pdf.ts";
const [compiled,output]=process.argv.slice(2);
const artifact=JSON.parse(readFileSync("public/wasm/pdf-v1.json","utf8"));
const data=Buffer.from(artifact.base64,"base64");
assert.deepEqual(data,readFileSync(compiled));
assert.equal(createHash("sha256").update(data).digest("hex"),artifact.sha256);
assert.equal(artifact.abiVersion,1);
const bytes=Uint8Array.from(data).buffer;
const page={id:"p1",paperTemplate:"lined",pageWidth:400,pageHeight:300,order:0,updatedAt:0};
const p2={...page,id:"p2",paperTemplate:"blank",pageWidth:300,pageHeight:400,order:1};
function stroke(y,tool,size,color,opacity,pageId){
 return {id:"s-"+y, pageId, tool, size, color, opacity, isStylus:true,
  points:Array.from({length:21},(_,i)=>[100+i*10,y,0.5+i*0.01]),updatedAt:0};
}
const nb={id:"test",kind:"notebook",title:"qa",paperTemplate:"lined",pageHeight:300,items:[],
 strokes:[stroke(100,"pen",12,"#000000",1,undefined),stroke(170,"highlighter",28,"#FFFF00",0.36,"p1"),stroke(170,"pen",8,"#0028C8",1,"p2")],metaUpdatedAt:0,createdAt:0,updatedAt:0};
const plan=planVectorPdf(nb,[page,p2]);
assert.ok(plan);
assert.equal(plan[0].strokes.length,2);
assert.equal(plan[1].strokes.length,1);
const pdf=await renderVectorPdf(bytes,plan);
assert.equal(Buffer.from(pdf).subarray(0,8).toString(),"%PDF-1.4");
writeFileSync(output,pdf);
const fail=(n,p=[page,p2])=>assert.equal(planVectorPdf(n,p),null);
fail({...nb,items:[{type:"text",text:"ไทย",deleted:false}]});
fail({...nb,quickBody:"text"});
fail(nb,[{...page,customTemplateId:"c"},p2]);
fail(nb,[{...page,backgroundImageBlobId:"b"},p2]);
fail(nb,[{...page,backgroundImageDataUrl:"data:image/png;base64,a"},p2]);
fail(nb,[{...page,paperSize:"pdf_custom"},p2]);
fail(nb,[{...page,paperTemplate:"unknown"},p2]);
fail(nb,[{...page,pageWidth:5000},p2]);
fail({...nb,strokes:[{...nb.strokes[0],color:"red"}]});
fail({...nb,strokes:[{...nb.strokes[0],opacity:0.12345}]});
fail({...nb,strokes:[{...nb.strokes[0],points:[[NaN,0,0.5]]}]});
fail({...nb,strokes:[{...nb.strokes[0],pageId:"missing"}]});
fail({...nb,strokes:[{...nb.strokes[0],points:Array.from({length:20001},()=>[1,2,0.5])}]});
assert.ok(planVectorPdf({...nb,items:[{deleted:true}],strokes:[...nb.strokes,{deleted:true}]},[page,p2]));
assert.equal(wantsRustPdf(""),false);
assert.equal(wantsRustPdf("?pdf-engine=rust"),true);
assert.equal(wantsRustPdf("?pdf-engine=typescript"),false);
await assert.rejects(renderVectorPdf(new ArrayBuffer(8),plan));
console.log("PDF browser adapter: actual compiled asset, 13 fail-closed cases, legacy page stroke and name-independent bytes passed");
