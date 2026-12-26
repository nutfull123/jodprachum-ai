import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { normalizePointerPressure, shouldAppendStrokePoint, getInkRenderOptions } from "../src/lib/pen-input.ts";

function cases(file: string, count: number) {
  const entries = readFileSync(new URL(`./fixtures/${file}.tsv`, import.meta.url), "utf8").trimEnd().split("\n").slice(1).map(line => line.split("\t"));
  assert.equal(entries.length, count);
  return entries;
}
for (const [name, stylus, pressure, expected] of cases("pen-pressure", 12)) {
  test(`pressure: ${name}`, () => {
    const p = Number(pressure);
    const legacy = stylus === "1" && Number.isFinite(p) && p > 0 ? p : 0.5;
    assert.equal(legacy, Number(expected));
    assert.equal(normalizePointerPressure(stylus === "1", p), legacy);
  });
}
for (const [name, lastX, lastY, x, y, expected] of cases("pen-spacing", 12)) {
  test(`spacing: ${name}`, () => {
    const last = lastX === "-" ? undefined : [Number(lastX), Number(lastY), 0.5] as [number, number, number];
    const dx = Number(x) - (last?.[0] ?? 0);
    const dy = Number(y) - (last?.[1] ?? 0);
    const legacy = !last || !(dx * dx + dy * dy < 1.44);
    assert.equal(legacy, expected === "1");
    assert.equal(shouldAppendStrokePoint(last, Number(x), Number(y)), legacy);
  });
}
for (const [name, size, tool, stylus, thinning, smoothing, streamline, simulate] of cases("pen-options", 6)) {
  test(`render options: ${name}`, () => {
    const highlighter = tool === "highlighter";
    const legacy = {
      size: Number(size), thinning: highlighter ? 0.1 : 0.55, smoothing: 0.55,
      streamline: 0.45, simulatePressure: stylus !== "1" && !highlighter,
    };
    assert.deepEqual(legacy, {
      size: Number(size), thinning: Number(thinning), smoothing: Number(smoothing),
      streamline: Number(streamline), simulatePressure: simulate === "1",
    });
    assert.deepEqual(getInkRenderOptions(Number(size), tool as "pen" | "highlighter", stylus === "1"), legacy);
  });
}
