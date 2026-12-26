import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { applyPartialEraseAlongSegment } from "../src/lib/eraser-utils.ts";
const data = readFileSync(new URL("./fixtures/eraser-drag-input.tsv", import.meta.url), "utf8");
const lines = data.trim().split("\n").filter(line => !line.startsWith("#"));
const rows = lines.map(line => {
  const [name, page, first, coord, radius, raw] = line.split("\t");
  const strokes = raw === "-" ? [] : raw.split("|").map((record, i) => {
    const [meta, pts] = record.split(":");
    const [pageId, size, deleted] = meta.split(",");
    return {id: "src-" + i, sourceTag: i, pageId: pageId === "-" ? undefined : pageId, points: pts.split(";").map(p => p.split(",").map(Number)), size: Number(size), deleted: deleted === "true", updatedAt: 10, color: "#123456", tool: "pen"};
  });
  const before = JSON.stringify(strokes);
  const [x0,y0,x1,y1] = coord.split(",").map(Number);
  const result = applyPartialEraseAlongSegment(strokes, page, first === "true", x0,y0,x1,y1,Number(radius),42);
  assert.equal(JSON.stringify(strokes), before, name);
  const originals = new Set(strokes.map(s => s.id));
  const encode = s => originals.has(s.id) ? "O," + s.sourceTag + "," + s.deleted : "F," + s.sourceTag + "," + s.points.map(p => p.join(",")).join(";");
  for (const s of result.strokes) {
    const original = strokes[s.sourceTag];
    if (originals.has(s.id)) {
      assert.deepEqual(s, s.deleted && !original.deleted ? {...original, deleted: true, updatedAt: 42} : original, name);
    } else {
      assert.deepEqual(s, {...original, id:s.id, deleted:false, updatedAt:42, points:s.points}, name);
    }
  }
  assert.deepEqual(result.addedFragments, result.strokes.filter(s => !s.deleted && !originals.has(s.id)), name);
  assert.equal(new Set(result.erasedTombstones.map(s => s.id)).size, result.erasedTombstones.length);
  return [name, result.anyChanged, result.erasedTombstones.map(s => s.sourceTag).join(",") || "-", result.strokes.map(encode).join("|") || "-"].join("\t");
});
if (!process.argv[2]) throw Error("Expected reference path");
writeFileSync(process.argv[2], rows.join("\n") + "\n");
console.log("TypeScript drag eraser reference: " + rows.length + " cases");
