import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { normalizeGeminiAnalysis } from "../src/lib/gemini-server.ts";

const cases = [
  ["thai-complete", {meetingTitle:" ประชุมวิจัย ",executiveSummary:" สรุปผล ",participants:["นัท"," ออม "],keyDecisions:[" ตกลง "],blockers:[" เวลา "],topics:[{id:" t1 ",title:" หัวข้อ ",startTime:" 00:10 ",endTime:" 01:00 ",summary:" รายละเอียด ",keyPoints:[" จุดสำคัญ "],decisions:[" มติ "]}],tasks:[{id:" a ",title:" วิเคราะห์ ",description:" รายงาน ",assignee:" นัท ",dueDate:" พรุ่งนี้ ",priority:"high",topicId:"t1",timestamp:"00:13"}],transcript:[{timestamp:"00:12",speaker:" นัท ",text:" สวัสดี ",topicId:"t1"}]}],
  ["empty",{}],["null",null],["string","ข้อความ"],["number",7],["boolean",true],["array",[]],
  ["defaults",{meetingTitle:" ",executiveSummary:false,topics:[{}],tasks:[{}],transcript:[{}]}],
  ["malformed-top",{topics:{},tasks:"x",transcript:4,participants:"a",keyDecisions:false,blockers:null}],
  ["malformed-entries",{topics:[null,3,false,"a",[]],tasks:[null,false,[],3],transcript:[3,null,[],true]}],
  ["strings",{participants:[" a ","",false,7,null,{},[], "ก"],keyDecisions:["\uFEFFx","\u0085"],blockers:["\t", " ok "]}],
  ["duplicate-ids",{topics:[{id:"dup",title:"A"},{id:"dup",title:"B"}],tasks:[{id:"dup",topicId:"dup"},{id:"dup",topicId:"missing"}],transcript:[{topicId:"dup"}]}],
  ["no-topics",{tasks:[{topicId:"missing"},{topicId:""}],transcript:[{topicId:"missing"}]}],
  ["valid-and-invalid-links",{topics:[{id:" a "},{id:"b"}],tasks:[{topicId:" b "},{topicId:"unknown"},{topicId:null},{topicId:1}],transcript:[{topicId:"b"},{topicId:"missing"}]}],
  ["priority",{tasks:[{priority:"high"},{priority:"medium"},{priority:"low"},{priority:"HIGH"},{priority:" high "},{priority:0},{priority:null}]}],
  ["color-cycle",{topics:Array.from({length:14},(_,i)=>({title:"หัวข้อ "+i}))}],
  ["unicode-space",{meetingTitle:"\uFEFF\u2003ไทย\u3000",topics:[{id:"\uFEFFx\uFEFF",title:"\u0085",summary:"\u200B",keyPoints:["\u2028 ประเด็น \u2029"]}],tasks:[{topicId:"x"}]}],
  ["unicode-ids",{topics:[{id:"🧪",title:"𝑥"},{id:"ก้"}],tasks:[{topicId:"ก้"},{topicId:"🧪"}]}],
  ["legacy-time",{topics:[{startTime:"[01:02]",endTime:"bad"}],transcript:[{timestamp:"[01:02]"},{timestamp:"0x10:2"},{timestamp:"-5:00"},{timestamp:"1e308:1e308"},{timestamp:"1:2.5"},{timestamp:""}]}],
  ["unknown-fields",{meetingTitle:"หัวข้อ",extra:"ignore",topics:[{colorIndex:55,other:{x:1}}],tasks:[{status:"done",priority:"low"}],transcript:[{id:"keep?",seconds:999}]}],
  ["explicit-generated-id",{topics:[{}, {id:"topic-1"}],tasks:[{topicId:"topic-1"},{topicId:"topic-2"}]}],
  ["only-end-time",{topics:[{endTime:"01:23"}]}],
  ["mixed-field-types",{topics:[{id:1,title:true,startTime:0,endTime:{},summary:[],keyPoints:[{},1," x "]}],tasks:[{id:1,title:[],assignee:false,description:{},dueDate:5,timestamp:null}],transcript:[{speaker:2,text:{},timestamp:[] }]}],
  ["large-transcript",{transcript:Array.from({length:120},(_,i)=>({timestamp:"00:"+i,speaker:"ผู้พูด "+(i%4),text:"ข้อความ ".repeat(10)}))}],
  ["order",{topics:[{id:"b"},{id:"a"}],tasks:[{id:"3",topicId:"a"},{id:"1",topicId:"b"},{id:"2",topicId:"a"}],transcript:[{timestamp:"02:00"},{timestamp:"01:00"}]}],
  ["prototype-names",{topics:[{id:"__proto__"},{id:"constructor"}],tasks:[{topicId:"constructor"},{topicId:"__proto__"},{topicId:"toString"}]}],
];
assert.equal(cases.length,26);
const rows = cases.map(([id,input])=>{
  // Actual production normalizer is the oracle. Exclude ONLY the two
  // intentionally deferred derivations, not any base fields.
  const {mindMap,transcript,...base}=normalizeGeminiAnalysis(JSON.parse(JSON.stringify(input)));
  const expected={...base,transcript:transcript.map(({seconds,...segment})=>segment)};
  return {id,input,expected};
});
assert.equal(rows.find(r=>r.id==="no-topics").expected.tasks[0].topicId,undefined);
assert.equal(rows.find(r=>r.id==="priority").expected.tasks[3].priority,"medium");
assert.equal(rows.find(r=>r.id==="color-cycle").expected.topics[6].colorIndex,0);
assert.equal(rows.find(r=>r.id==="legacy-time").expected.transcript[0].timestamp,"[01:02]");
writeFileSync(process.argv[2],rows.map(row=>JSON.stringify(row)).join("\n")+"\n");
console.log(`Meeting analysis fields: ${rows.length} live TypeScript fixtures`);
