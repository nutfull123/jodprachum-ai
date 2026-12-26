import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hitTestStroke } from "../src/lib/media-utils.ts";
import type { InkStroke, StrokePoint } from "../src/types/notebook.ts";

const fixture = readFileSync(new URL("./fixtures/stroke-hit.tsv", import.meta.url), "utf8");
const lines = fixture.trimEnd().split("\n").slice(1);
assert.equal(lines.length, 20);
for (const line of lines) {
  const [name, deleted, size, radius, x, y, points, expected] = line.split("\t");
  test(`stroke hit: ${name}`, () => {
    const stroke: InkStroke = {
      id: name, tool: "pen", color: "#000000", size: Number(size), opacity: 1,
      isStylus: true, updatedAt: 0, deleted: deleted === "1",
      points: points === "-" ? [] : points.split(";").map(p => p.split(",").map(Number) as StrokePoint),
    };
    assert.equal(hitTestStroke(stroke, Number(x), Number(y), Number(radius)), expected === "1");
  });
}
