import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(process.env.PLAYWRIGHT_REQUIRE_PATH);
const { chromium } = require("playwright");
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  serviceWorkers: "block",
  acceptDownloads: true,
});
page.setDefaultTimeout(20_000);
const origin = "http://127.0.0.1:3010";
const starter = "สมุดจด ShootNote · เริ่มต้นใช้งาน";

async function downloadBackup(name) {
  await page.getByRole("button", { name: "ส่งออก", exact: true }).click();
  await page.getByRole("button", { name: "สำรองไฟล์สมุด (.shootnote)", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "ตั้งชื่อไฟล์สำรอง ShootNote" });
  await dialog.getByRole("textbox").fill(name);
  const pending = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "ส่งออก", exact: true }).click();
  const download = await pending;
  const fileName = name + ".shootnote.json";
  assert.equal(download.suggestedFilename(), fileName);
  const bytes = readFileSync(await download.path());
  return { bytes, fileName, data: JSON.parse(bytes.toString("utf8")) };
}

try {
  await page.route("https://**", route => route.abort());
  await page.goto(origin);
  await page.getByText(starter, { exact: true }).first().click();
  const original = await downloadBackup("ไฟล์สำรองภาษาไทย");
  assert.equal(original.data.format, "shootnote-v1");
  assert.equal(original.data.notebook.title, starter);
  assert.ok(original.data.notebook.items.length > 0);

  await page.goto(origin);
  const choosing = page.waitForEvent("filechooser");
  await page.getByTitle("นำเข้าไฟล์สำรอง .shootnote", { exact: true }).click();
  await (await choosing).setFiles({
    name: original.fileName,
    mimeType: "application/json",
    buffer: original.bytes,
  });
  const dialog = page.getByRole("dialog", { name: "ตั้งชื่อสมุดจากไฟล์สำรอง" });
  const title = "สมุดนำเข้าทดสอบ";
  assert.equal(await dialog.getByRole("textbox").inputValue(), starter);
  await dialog.getByRole("textbox").fill(title);
  await dialog.getByRole("button", { name: "นำเข้า", exact: true }).click();

  const imported = await downloadBackup("บันทึกอีกครั้ง");
  assert.equal(imported.data.notebook.title, title);
  assert.notEqual(imported.data.notebook.id, original.data.notebook.id);
  for (const key of ["pages", "strokes", "items"]) {
    assert.deepEqual(imported.data.notebook[key], original.data.notebook[key], key);
  }
  console.log("Backup browser round trip passed: Thai export filenames, import rename, separate ID and preserved content");
} finally {
  await browser.close();
}
