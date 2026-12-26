import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { eraseStrokePartially } from "../src/lib/eraser-utils.ts";
const lines = readFileSync(new URL("./fixtures/eraser-circle-input.tsv", import.meta.url), "utf8")
  .trim().split("\n").filter(line => !line.startsWith("#"));
const rows = lines.map(line => {
  const [name, size, deleted, x, y, radius, raw] = line.split("\t");
  const points = raw === "-" ? [] : raw.split(";").map(p => p.split(",").map(Number));
  const stroke = {id: "original", pageId: "p1", tool: "pen", color: "#012345", opacity: 0.4, size:Number(size), deleted: deleted === "true", updatedAt: 10, points};
  const original = JSON.stringify(stroke);
  const res = eraseStrokePartially(stroke, Number(x), Number(y), Number(radius), 42);
  assert.equal(JSON.stringify(stroke), original, name);
  if (res.changed) {
    assert.deepEqual(res.tombstone, {...stroke, deleted: true, updatedAt: 42}, name);
    for (const f of res.fragments) {
      assert.notEqual(f.id, stroke.id);
      assert.deepEqual(f, {...stroke, id: f.id, points: f.points, deleted: false, updatedAt: 42}, name);
    }
  } else {
    assert.equal(res.tombstone, undefined, name);
    assert.equal(res.fragments.length, 0, name);
  }
  const runs = res.fragments.map(f => f.points.map(p => p.join(",")).join(";")).join("|") || "-";
  return [name, res.changed, runs].join("\t");
});
if (!process.argv[2]) throw Error("Expected reference path");
writeFileSync(process.argv[2], rows.join("\n") + "\n");
console.log("TypeScript partial eraser reference: " + rows.length + " cases");
