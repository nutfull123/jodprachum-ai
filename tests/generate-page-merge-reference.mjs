import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {mergePagesLWW} from "../src/lib/page-merge.ts";
const keys=["id","updatedAt","order","pageHeight","pageWidth","orientation","paperSize","customTemplateId","backgroundImageDataUrl","backgroundImageBlobId","sourceTag"];
const parse=raw=>raw==="-"?[]:raw.split("|").map(s=>Object.fromEntries(s.split(",").map((v,i)=>[keys[i],v==="-"?undefined:i>=1&&i<=4?Number(v):v])));
const rows=readFileSync(new URL("./fixtures/page-merge-input.tsv",import.meta.url),"utf8").trim().split("\n").filter(x=>!x.startsWith("#")).map(line=>{
 const [name,l,r]=line.split("\t");const local=parse(l),remote=parse(r),before=JSON.stringify([local,remote]);const out=mergePagesLWW(local,remote);
 assert.equal(JSON.stringify([local,remote]),before,name);
 return [name,out.map(p=>keys.map(k=>p[k]??"-").join(",")).join("|")||"-"].join("\t");
});
writeFileSync(process.argv[2],rows.join("\n")+"\n");
console.log("TypeScript page merge reference: "+rows.length+" cases");
