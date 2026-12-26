import { readFileSync, writeFileSync } from "node:fs";
import { getStroke } from "perfect-freehand";
import { getInkRenderOptions } from "../src/lib/pen-input.ts";
import { getSvgPathFromStroke } from "../src/lib/stroke-path.ts";
const source = readFileSync(new URL("./fixtures/centerline-input.tsv", import.meta.url), "utf8");
const cases = source.trim().split("\n").filter(line => !line.startsWith("#"));
const settings = [["pen", false], ["pen", true], ["highlighter", true]];
const rows = cases.flatMap(line => {
  const [name, size, , , raw] = line.split("\t");
  const points = raw === "-" ? [] : raw.split(";").map(p => p.split(",").map(Number));
  return settings.map(([tool, isStylus]) => {
    const outline = getStroke(points, getInkRenderOptions(Number(size), tool, isStylus));
    const expected = outline.map(p => p.join(",")).join(";") || "-";
    const svg = getSvgPathFromStroke(outline) || "-";
    return [name, size, tool, isStylus, raw, expected, svg].join("\t");
  });
});
if (!process.argv[2]) throw Error("Expected reference path");
writeFileSync(process.argv[2], rows.join("\n") + "\n");
console.log("perfect-freehand outline and SVG reference: " + rows.length + " cases");
