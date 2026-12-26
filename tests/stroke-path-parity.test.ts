import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { getSvgPathFromStroke } from "../src/lib/stroke-path.ts";

const lines = readFileSync(new URL("./fixtures/stroke-path.tsv", import.meta.url), "utf8").trimEnd().split("\n").slice(1);
assert.equal(lines.length, 15);
for (const line of lines) {
  const [name, raw, expected] = line.split("\t");
  const points = raw === "-" ? [] : raw.split(";").map(pair => pair.split(",").map(Number));
  test(`outline SVG path: ${name}`, () => {
    assert.equal(getSvgPathFromStroke(points), expected === "-" ? "" : expected);
  });
}
