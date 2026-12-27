import { writeFileSync } from "node:fs";
import { getNotebookMediaIds } from "../src/lib/portable-notebook.ts";

const cases = [
  ["empty", { items: [], pages: [] }],
  ["item order", { items: [{ mediaBlobId: "z" }, { mediaBlobId: "a" }] }],
  ["page order", { items: [], pages: [{ backgroundImageBlobId: "z" }, { backgroundImageBlobId: "a" }] }],
  ["deduplicate across both sources", { items: [{ mediaBlobId: "one" }, { mediaBlobId: "one" }], pages: [{ backgroundImageBlobId: "one" }, { backgroundImageBlobId: "two" }] }],
  ["skip deleted", { items: [{ deleted: true, mediaBlobId: "removed" }, { mediaBlobId: "kept" }], pages: [{ deleted: true, backgroundImageBlobId: "old" }, { backgroundImageBlobId: "new" }] }],
  ["skip inline and cloud", { items: [{ dataUrl: "data:image/png;base64,AQID" }, { fileUrl: "https://example.test/file.pdf" }], pages: [{ backgroundImageDataUrl: "data:image/png;base64,AQID" }] }],
  ["legacy missing pages", { items: [{ mediaBlobId: "local" }] }],
  ["legacy invalid pages", { items: [null], pages: {} }],
  ["unicode and case", { items: [{ mediaBlobId: "ไฟล์📝" }, { mediaBlobId: "file" }, { mediaBlobId: "File" }] }],
  ["empty IDs and null rows", { items: [null, { mediaBlobId: "" }], pages: [null, { backgroundImageBlobId: null }, { backgroundImageBlobId: "actual" }] }],
  ["legacy truthy deleted flag", { items: [{ deleted: "yes", mediaBlobId: "skip" }, { deleted: 0, mediaBlobId: "keep" }] }],
];
const path = process.argv[2];
if (!path) throw Error("Pass the reference JSONL output path");
writeFileSync(path, cases.map(([name, note]) => JSON.stringify({
  name, raw: JSON.stringify(note), expected: getNotebookMediaIds(note),
})).join("\n") + "\n");
console.log(`Generated ${cases.length} TypeScript media-reference cases`);
