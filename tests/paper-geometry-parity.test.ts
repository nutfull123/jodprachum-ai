import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolvePageDimensions } from "../src/lib/paper-utils.ts";
import type { NotebookPage, PaperSize, PageOrientation } from "../src/types/notebook.ts";

const fixture = readFileSync(new URL("./fixtures/paper-geometry.tsv", import.meta.url), "utf8");
const lines = fixture.trimEnd().split("\n").slice(1);
assert.equal(lines.length, 22);
const optionalNumber = (value: string) => value === "-" ? undefined : Number(value);
for (const line of lines) {
  const [name, size, orientation, aspect, width, height, expectedWidth, expectedHeight, expectedOrientation, expectedSize] = line.split("\t");
  test(`paper geometry: ${name}`, () => {
    const input: Partial<NotebookPage> | null = name === "null" ? null : {
      paperSize: size === "-" ? undefined : size as PaperSize,
      orientation: orientation === "-" ? undefined : orientation as PageOrientation,
      aspect: aspect === "-" ? undefined : aspect as NotebookPage["aspect"],
      pageWidth: optionalNumber(width),
      pageHeight: optionalNumber(height),
    };
    assert.deepEqual(resolvePageDimensions(input), {
      width: Number(expectedWidth),
      height: Number(expectedHeight),
      orientation: expectedOrientation,
      paperSize: expectedSize,
    });
  });
}
