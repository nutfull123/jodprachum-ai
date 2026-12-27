import { writeFileSync } from "node:fs";
import { readNotebookBackup, writeNotebookBackup } from "../src/lib/notebook-backup.ts";

const cases = [
  ["v1 Thai", '{"format":"shootnote-v1","notebook":{"id":"n","title":"สมุดเรียน 📝","pages":[{"id":"p1"}],"strokes":[],"items":[],"future":{"keep":true}}}'],
  ["writer escaping and key order", JSON.stringify({
    title: "ไทย 📝 \"วงเล็บ {}[]\" \\ new\nline",
    "2": "สอง",
    "1": "หนึ่ง",
    items: [{ nested: [{}, [], 1.23e-12] }],
    strokes: [],
  })],
  ["bare legacy", '{"strokes":[{"points":[[14,27,0.37]],"deleted":true}],"items":[{"type":"image","mediaBlobId":"img1"}],"quickBody":"ข้อความ"}'],
  ["older wrapper", '{"notebook":{"items":[],"strokes":[]}}'],
  ["unknown envelope version", '{"format":"custom","notebook":{"items":[],"strokes":[],"extra":1}}'],
  ["embedded PDF image", '{"notebook":{"items":[],"strokes":[],"pages":[{"backgroundImageDataUrl":"data:image/png;base64,AQID"}]}}'],
  ["escaped envelope key", '{"note\\u0062ook":{"items":[],"strokes":[]}}'],
  ["duplicate last key wins", '{"notebook":true,"notebook":{"items":[],"strokes":[]}}'],
  ["null wrapper falls back", '{"notebook":null,"strokes":[],"items":[]}'],
  ["false wrapper falls back", '{"notebook":false,"strokes":[],"items":[]}'],
  ["zero wrapper falls back", '{"notebook":-0,"strokes":[],"items":[]}'],
  ["underflowed wrapper falls back", '{"notebook":1e-400,"strokes":[],"items":[]}'],
  ["empty wrapper falls back", '{"notebook":"","strokes":[],"items":[]}'],
  ["truthy invalid wrapper takes priority", '{"notebook":true,"strokes":[],"items":[]}'],
  ["invalid array wrapper", '{"notebook":[],"items":[],"strokes":[]}'],
  ["bad arrays", '{"strokes":[],"items":{}}'],
  ["missing arrays", '{"notebook":{"title":"ทดสอบ"}}'],
  ["null", "null"],
  ["primitive", "123"],
  ["malformed", '{"items":[1,],"strokes":[]}'],
  ["trailing text", '{"items":[],"strokes":[]}oops'],
  ["truncated", '{"notebook":'],
];
const path = process.argv[2];
if (!path) throw new Error("Pass the reference JSONL output path");

const records = cases.map(([name, raw]) => {
  try {
    const notebook = readNotebookBackup(raw);
    return {
      name,
      raw,
      outcome: notebook ? "accepted" : "invalid-notebook",
      notebook,
      compactNotebook: notebook ? JSON.stringify(notebook) : undefined,
      writtenBackup: notebook ? writeNotebookBackup(notebook) : undefined,
    };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { name, raw, outcome: "invalid-json" };
  }
});
writeFileSync(path, records.map(record => JSON.stringify(record)).join("\n") + "\n");
console.log(`Generated ${records.length} TypeScript backup cases`);
