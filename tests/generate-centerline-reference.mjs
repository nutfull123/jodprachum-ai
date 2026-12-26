// Actual pinned JS package is the oracle, never the Rust implementation.
import { readFileSync, writeFileSync } from "node:fs";
import { getStrokePoints } from "perfect-freehand";
const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"));
if (lock.packages["node_modules/perfect-freehand"].version !== "1.2.3") throw Error("Reference version changed");
const input = readFileSync(new URL("./fixtures/centerline-input.tsv", import.meta.url), "utf8");
const rows = input.trim().split("\n").filter(line => !line.startsWith("#"));
const output = rows.map(line => {
  const [name, size, streamline, last, raw] = line.split("\t");
  const points = raw === "-" ? [] : raw.split(";").map(p => p.split(",").map(Number));
  const result = getStrokePoints(points, {size: Number(size), streamline: Number(streamline), last: last === "true"});
  const expected = result.map(p => [...p.point, p.pressure, ...p.vector, p.distance, p.runningLength].join(",")).join(";") || "-";
  return [name, expected].join("\t");
}).join("\n") + "\n";
if (!process.argv[2]) throw Error("Expected reference output path");
writeFileSync(process.argv[2], output);
console.log("perfect-freehand 1.2.3 centerline reference: " + rows.length + " cases");
console.log(output);
