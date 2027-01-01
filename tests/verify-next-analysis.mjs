import assert from "node:assert/strict";
import {normalizeGeminiAnalysis} from "../src/lib/gemini-server.ts";
const url="http://127.0.0.1:3010/api/analyze";
function post(kind,auth=true){
  const fileName="files/ci-analysis-"+kind;
  return fetch(url,{method:"POST",headers:{"Content-Type":"application/json",...(auth?{"x-gemini-api-key":"shootnote-ci-synthetic-analysis-key"}:{})},body:JSON.stringify({fileName,fileUri:"https://generativelanguage.googleapis.com/v1beta/"+fileName})});
}
const events=async res=>{
  assert.equal(res.status,200);assert.match(res.headers.get("content-type"),/text\/event-stream/);
  return (await res.text()).split("\n").filter(l=>l.startsWith("data: ")).map(l=>JSON.parse(l.slice(6)));
};
const expected={meetingTitle:" ประชุม ",topics:[{id:"t1",title:" งาน ",keyPoints:[" A "]}],tasks:[{title:" ทดลอง ",topicId:"t1",priority:"high"}],transcript:[{timestamp:"01:02",speaker:" นัท ",text:" สวัสดี ",topicId:"t1"}]};
let e=await events(await post("normal"));
assert.ok(e.some(x=>x.stage==="processing_file"));assert.ok(e.some(x=>x.stage==="analyzing"));
let result=e.find(x=>x.type==="result");assert.equal(result.engine,"rust");
assert.deepEqual(result.analysis,JSON.parse(JSON.stringify(normalizeGeminiAnalysis(expected))));
e=await events(await post("surrogate"));result=e.find(x=>x.type==="result");assert.equal(result.engine,"typescript");assert.equal(result.analysis.meetingTitle,"\ud800");
for(const kind of ["invalid","error"]) {e=await events(await post(kind));assert.ok(e.some(x=>x.type==="error"));assert.ok(!e.some(x=>x.type==="result"));}
assert.equal((await post("normal",false)).status,401);
console.log("PASS: actual Next.js analysis SSE with mocked provider, Rust, fallback, error, auth, derived fields");
