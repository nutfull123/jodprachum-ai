import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { mergeByIdLWW } from "../src/lib/lww-merge.ts";
const data = readFileSync(new URL("./fixtures/lww-input.tsv", import.meta.url), "utf8");
const lines = data.trim().split("\n").filter(line => !line.startsWith("#"));
const parse = (raw, side) => raw === "-" ? [] : raw.split(";").map((entry, i) => {
  const [id,time,deleted] = entry.split(",");
  return {id, updatedAt:Number(time), deleted:deleted === "true", source:side+i, arbitraryPayload:{value:side+i}};
});
const rows = lines.map(line => {
  const [name, l, r] = line.split("\t");
  const local = parse(l, "L"), remote = parse(r, "R");
  const snapshot = JSON.stringify({local, remote});
  const winners = mergeByIdLWW(local, remote);
  assert.equal(JSON.stringify({local, remote}), snapshot, name);
  for (const entry of winners) assert.ok(local.includes(entry) || remote.includes(entry), name);
  return [name, winners.map(x => x.source).join(",") || "-"].join("\t");
});
if (!process.argv[2]) throw Error("Expected reference path");
writeFileSync(process.argv[2], rows.join("\n") + "\n");
console.log("TypeScript LWW reference: " + rows.length + " cases");
