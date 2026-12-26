import assert from "node:assert/strict";
import test from "node:test";
import { getRasterDimensions, MAX_RASTER_PIXELS, MAX_RASTER_EDGE } from "../src/lib/export-quality.ts";
import { buildRasterPdf } from "../src/lib/raster-pdf.ts";

test("scales A4 pages 2.5x without changing their aspect ratio", () => {
  assert.deepEqual(getRasterDimensions(1000, 1414), { width: 2500, height: 3535 });
  assert.deepEqual(getRasterDimensions(1414, 1000), { width: 3535, height: 2500 });
});
test("large pages respect memory limits and invalid inputs are rejected", () => {
  const d = getRasterDimensions(4000, 8000);
  assert.ok(d.width * d.height <= MAX_RASTER_PIXELS);
  assert.ok(Math.max(d.width, d.height) <= MAX_RASTER_EDGE);
  assert.throws(() => getRasterDimensions(0, 100));
});
test("PDF retains logical page size, image dimensions, and correct xref offsets", async () => {
  const image = await new Response(new Blob([new Uint8Array([255, 0, 0, 0, 0, 255])]).stream().pipeThrough(new CompressionStream("deflate"))).blob();
  const pdf = buildRasterPdf([{ image, filter: "FlateDecode", widthPx: 2, heightPx: 1, logicalWidth: 1000, logicalHeight: 1414 }]);
  const bytes = Buffer.from(await pdf.arrayBuffer());
  const ascii = bytes.toString("latin1");
  assert.match(ascii, /MediaBox \[0 0 750 1060\.5\]/);
  assert.match(ascii, /\/Width 2 \/Height 1/);
  assert.match(ascii, /\/Filter \/FlateDecode/);
  const xref = Number(ascii.match(/startxref\n(\d+)/)?.[1]);
  assert.equal(ascii.slice(xref, xref + 4), "xref");
  const entries = ascii.slice(xref).split("\n").slice(3, 8);
  entries.forEach((entry, i) => {
    const offset = Number(entry.slice(0, 10));
    assert.equal(ascii.slice(offset, offset + 7), `${i + 1} 0 obj`);
  });
});
