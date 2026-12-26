import assert from "node:assert/strict";
import test from "node:test";
import { buildExportFileName, normalizeImportTitle } from "../src/lib/file-names.ts";

test("preserves Thai and spaces and appends the extension once", () => {
  assert.equal(buildExportFileName("รายงาน วิจัย", ".pdf"), "รายงาน วิจัย.pdf");
  assert.equal(buildExportFileName("งาน.PDF", ".pdf"), "งาน.pdf");
  assert.equal(buildExportFileName("สำรอง.shootnote.json", ".shootnote.json"), "สำรอง.shootnote.json");
  assert.equal(buildExportFileName("สำรอง.json", ".shootnote.json"), "สำรอง.shootnote.json");
  assert.equal(buildExportFileName("รูป", ".png"), "รูป.png");
  assert.equal(buildExportFileName("สไลด์", ".pptx"), "สไลด์.pptx");
  assert.equal(buildExportFileName("งาน", ".csv"), "งาน.csv");
  assert.equal(buildExportFileName("สรุป", ".md"), "สรุป.md");
});
test("rejects empty names and normalizes invalid filename characters", () => {
  assert.equal(buildExportFileName("  ", ".png"), "");
  assert.equal(buildExportFileName(".pdf", ".pdf"), "");
  assert.equal(buildExportFileName("a/b:c?", ".pdf"), "a-b-c-.pdf");
  assert.equal(buildExportFileName("CON", ".md"), "_CON.md");
  assert.equal(buildExportFileName("a".repeat(150), ".csv"), "a".repeat(100) + ".csv");
});
test("import titles are trimmed without changing the original file", () => {
  assert.equal(normalizeImportTitle("  บทเรียน.PDF ", ".pdf"), "บทเรียน");
  assert.equal(normalizeImportTitle("บทเรียน.shootnote.json", ".shootnote.json"), "บทเรียน");
  assert.equal(normalizeImportTitle("สมุดใหม่"), "สมุดใหม่");
  assert.equal(normalizeImportTitle("   "), "");
});
