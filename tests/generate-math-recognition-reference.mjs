import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { normalizeMathRecognition } from "../src/lib/math-recognition-result.ts";

const cases = [
  ["thai", {expression:"  5x + 3 = y ", displayText:" 5x + 3 = y ", solution:" ย้ายข้างได้ y - 3 = 5x ", steps:["ลบ 3","หาร 5"]}],
  ["system", {expression:"x + y = 15; 5x + 3 = y", steps:["แทนค่า","x = 2"]}],
  ["fallback", {expression:"  sqrt(9) " }],
  ["empty", {}], ["null", null], ["number", 42], ["boolean", false], ["string", "x"], ["array", []],
  ["empty-display", {expression:"x", displayText:""}],
  ["whitespace-display", {expression:"x", displayText:" \uFEFF\n"}],
  ["unicode", {expression:"\uFEFF\u2002x^2\u3000", displayText:"\u0085x\u0085", solution:"\u2028คำตอบ\u2029"}],
  ["emoji", {displayText:"𝑥² = 4 🧮", solution:"±2"}],
  ["zero", {expression:0, displayText:0, solution:0}],
  ["false", {expression:false, displayText:false, solution:false}],
  ["null-fields", {expression:null, displayText:null, solution:null, steps:null}],
  ["non-string-expression", {expression:1}],
  ["non-string-display", {displayText:true}],
  ["non-string-solution", {solution:[]}],
  ["object-field", {expression:{}}],
  ["steps-string", {steps:"step"}],
  ["steps-object", {steps:{a:"x"}}],
  ["steps-mixed", {steps:["  keep spaces ",null,3,true,{},["nested"]]}],
  ["extra-keys", {expression:"x", ignored:"ignore", steps:[]}],
  ["empty-expression-valid-display", {expression:"", displayText:"สมการ"}],
  ["control-space", {expression:"\t\v\f\r\n x \t"}],
  ["non-js-space", {expression:"\u0085\u200bx\u200b\u0085"}],
  ["truthy-bad-fallback", {expression:"x", displayText:[]}],
  ["negative-number", {solution:-1}],
  ["long", {solution:"คำตอบ".repeat(1000), steps:["a".repeat(10000)]}],
];
const records = cases.map(([id, input]) => {
  const parsed = JSON.parse(JSON.stringify(input));
  let expected;
  try { expected = {ok:true, result:normalizeMathRecognition(parsed)}; }
  catch (err) { assert.ok(err instanceof TypeError); expected = {ok:false}; }
  return {id,input:parsed,expected};
});
assert.equal(records.length, 30);
assert.equal(new Set(records.map(r=>r.id)).size, records.length);
assert.equal(records.find(r=>r.id==="whitespace-display").expected.result.displayText, "");
assert.equal(records.find(r=>r.id==="steps-mixed").expected.result.steps[0], "  keep spaces ");
assert.equal(records.find(r=>r.id==="null").expected.ok, false);
writeFileSync(process.argv[2], records.map(r=>JSON.stringify(r)).join("\n")+"\n");
console.log(`Math recognition: ${records.length} live TypeScript fixtures`);
