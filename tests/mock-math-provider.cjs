// CI-only preload, NEVER imported by app code. Block all real Gemini traffic.
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname !== "generativelanguage.googleapis.com") return realFetch(input, init);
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
