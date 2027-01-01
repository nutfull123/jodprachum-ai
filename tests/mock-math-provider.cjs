// CI-only preload, NEVER imported by app code. Block all real Gemini traffic.
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname !== "generativelanguage.googleapis.com") return realFetch(input, init);
  if (url.searchParams.get("key") === "shootnote-ci-synthetic-analysis-key") return mockAnalysis(url, init);
  if (url.searchParams.get("key") !== "shootnote-ci-synthetic-key" || init?.method !== "POST") {
    throw Error("Unexpected Gemini call in isolated CI");
  }
  const body = JSON.parse(init.body);
  const data = body.contents[0].parts[1].inlineData.data;
  if (data === "providererror") return new Response('{"error":{"message":"mock"}}',{status:429});
  const result = data === "malformed" ? '{"expression":true}' :
    data === "mixed" ? '{"expression":"x","steps":["step",null]}' :
    data === "synthetic" ? '{"expression":" 2+2 ","displayText":" 2 + 2 ","solution":" สี่ ","steps":["บวก"]}' : null;
  if (result === null) throw Error("Unexpected synthetic image");
  return Response.json({candidates:[{content:{parts:[{thought:true,text:"ignore"},{text:result}]}}]});
};

function mockAnalysis(url, init) {
  const method = init?.method || "GET";
  if (/^\/v1beta\/files\/ci-analysis-(normal|surrogate|invalid|error)$/.test(url.pathname)) {
    if (method === "GET") return Response.json({state:"ACTIVE"});
    if (method === "DELETE") return Response.json({});
  }
  if (method === "POST" && url.pathname.endsWith(":streamGenerateContent")) {
    const body = JSON.parse(init.body);
    const uri = body.contents[0].parts[0].fileData.fileUri;
    if (uri.endsWith("ci-analysis-error")) return new Response('{"error":{"message":"mock"}}',{status:429});
    const value = uri.endsWith("ci-analysis-invalid") ? "not json" :
      uri.endsWith("ci-analysis-surrogate") ? JSON.stringify({meetingTitle:"\ud800"}) :
      uri.endsWith("ci-analysis-normal") ? JSON.stringify({meetingTitle:" ประชุม ",topics:[{id:"t1",title:" งาน ",keyPoints:[" A "]}],tasks:[{title:" ทดลอง ",topicId:"t1",priority:"high"}],transcript:[{timestamp:"01:02",speaker:" นัท ",text:" สวัสดี ",topicId:"t1"}]}) : null;
    if (value === null) throw Error("Unexpected synthetic analysis");
    const chunks=[value.slice(0,Math.floor(value.length/2)),value.slice(Math.floor(value.length/2))];
    const sse=chunks.map(text=>"data: "+JSON.stringify({candidates:[{content:{parts:[{thought:true,text:"ignore"},{text}]}}]})+"\n\n").join("")+"data: [DONE]\n\n";
    const bytes=new TextEncoder().encode(sse);
    return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=17)c.enqueue(bytes.slice(i,i+17));c.close()}}),{headers:{"Content-Type":"text/event-stream"}});
  }
  throw Error("Unexpected analysis provider call in isolated CI");
}
