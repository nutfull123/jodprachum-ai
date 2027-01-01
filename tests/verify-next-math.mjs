import assert from "node:assert/strict";
const url = "http://127.0.0.1:3010/api/math/recognize";
const post = (imageBase64, auth = true) => fetch(url,{method:"POST",headers:{
  "Content-Type":"application/json",...(auth?{"x-gemini-api-key":"shootnote-ci-synthetic-key"}:{})
},body:JSON.stringify({imageBase64})});
let res = await post("synthetic");
assert.equal(res.status,200);
assert.equal(res.headers.get("x-shootnote-api-engine"),"rust");
assert.deepEqual(await res.json(),{expression:"2+2",displayText:"2 + 2",solution:"สี่",steps:["บวก"]});
res = await post("mixed");
assert.equal(res.status,200);
assert.equal(res.headers.get("x-shootnote-api-engine"),"typescript");
assert.deepEqual(await res.json(),{expression:"x",displayText:"x",solution:"",steps:["step",null]});
assert.equal((await post("malformed")).status,500);
assert.equal((await post("providererror")).status,429);
assert.equal((await post("")).status,400);
assert.equal((await post("synthetic",false)).status,401);
console.log("PASS: actual Next.js math POST, Rust and legacy fallback, auth, malformed, upstream error (mock only)");
