import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(process.env.PLAYWRIGHT_REQUIRE_PATH);
const { chromium } = require("playwright");
const browser = await chromium.launch();
let page;
const context = {
  viewport: { width: 1440, height: 1000 },
  serviceWorkers: "block",
  acceptDownloads: true,
};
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

async function exercise(search, expected, { blocked = false, legacy = false } = {}) {
  page = await browser.newPage(context);
  page.setDefaultTimeout(20_000);
  if (blocked) await page.route("**/wasm/backup-v3.json", route => route.abort());
  await page.route("https://**", route => route.abort());
  await page.goto(origin + search);
  await page.getByText(starter, { exact: true }).first().click();
  const original = await downloadBackup("ไฟล์สำรองภาษาไทย");
  assert.equal(await page.locator("html").getAttribute("data-shootnote-backup-writer"), expected);
  assert.equal(original.bytes.toString("utf8"), JSON.stringify(original.data, null, 2));
  assert.equal(original.data.format, "shootnote-v1");
  assert.equal(original.data.notebook.title, starter);
  assert.ok(original.data.notebook.items.length > 0);

  await page.goto(origin + search);
  const choosing = page.waitForEvent("filechooser");
  await page.getByTitle("นำเข้าไฟล์สำรอง .shootnote", { exact: true }).click();
  await (await choosing).setFiles({
    name: original.fileName,
    mimeType: "application/json",
    buffer: legacy ? Buffer.from(JSON.stringify(original.data.notebook), "utf8") : original.bytes,
  });
  const dialog = page.getByRole("dialog", { name: "ตั้งชื่อสมุดจากไฟล์สำรอง" });
  await dialog.waitFor({ state: "visible" });
  assert.equal(await page.locator("html").getAttribute("data-shootnote-backup-engine"), expected);
  const title = "สมุดนำเข้าทดสอบ";
  assert.equal(await dialog.getByRole("textbox").inputValue(), starter);
  await dialog.getByRole("textbox").fill(title);
  await dialog.getByRole("button", { name: "นำเข้า", exact: true }).click();

  const imported = await downloadBackup("บันทึกอีกครั้ง");
  assert.equal(await page.locator("html").getAttribute("data-shootnote-backup-writer"), expected);
  assert.equal(imported.data.notebook.title, title);
  assert.notEqual(imported.data.notebook.id, original.data.notebook.id);
  for (const key of ["pages", "strokes", "items"]) {
    assert.deepEqual(imported.data.notebook[key], original.data.notebook[key], key);
  }
  console.log("Backup browser round trip passed:", expected, legacy ? "legacy" : "v1");
  await page.close();
}

async function verifyPortableBackup({ blocked = false } = {}) {
  page = await browser.newPage(context);
  page.setDefaultTimeout(20_000);
  await page.route("https://**", route => route.abort());
  if (blocked) await page.route("**/wasm/backup-v3.json", route => route.abort());
  await page.goto(origin + "?backup-engine=rust");
  const chooser = page.waitForEvent("filechooser");
  await page.getByTitle("นำเข้าไฟล์สำรอง .shootnote", { exact: true }).click();
  const envelope = {
    format: "shootnote-v1",
    notebook: {
      id: "portable-source", title: "สมุดแนบไฟล์", kind: "notebook", paperTemplate: "blank", pageHeight: 1200,
      createdAt: 1, updatedAt: 1, metaUpdatedAt: 1, strokes: [],
      items: [{ id: "kit", type: "file", x: 20, y: 20, width: 160, height: 64, zIndex: 0,
        title: "ข้อมูล", fileName: "ข้อมูล.txt", mimeType: "text/plain", mediaBlobId: "original-blob", updatedAt: 1 }],
    },
    portableMedia: [{ id: "original-blob", mimeType: "text/plain", fileName: "ข้อมูล.txt", base64: "AAH+/w==" }],
  };
  await (await chooser).setFiles({ name: "ไฟล์แนบ.shootnote.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(envelope)) });
  const dialog = page.getByRole("dialog", { name: "ตั้งชื่อสมุดจากไฟล์สำรอง" });
  await dialog.getByRole("button", { name: "นำเข้า", exact: true }).click();
  const copy = await downloadBackup("สำรองพร้อมไฟล์แนบ");
  assert.equal(await page.locator("html").getAttribute("data-shootnote-backup-media"), blocked ? "typescript" : "rust");
  assert.equal(copy.data.portableMediaVersion, 1);
  const media = copy.data.portableMedia[0];
  assert.match(media.sha256, /^[a-f0-9]{64}$/);
  assert.equal(media.base64, envelope.portableMedia[0].base64);
  assert.equal(media.fileName, envelope.portableMedia[0].fileName);
  assert.equal(copy.data.notebook.items[0].mediaBlobId, media.id);
  assert.notEqual(media.id, "original-blob");
  console.log("Portable backup browser restore passed:", blocked ? "typescript-fallback" : "rust");
  await page.close();
  if (blocked) return;

  page = await browser.newPage(context);
  page.setDefaultTimeout(20_000);
  await page.route("https://**", route => route.abort());
  await page.goto(origin + "?backup-engine=rust");
  const corrupt = structuredClone(copy.data);
  corrupt.notebook.title = "สมุดไฟล์แนบเสียหาย";
  corrupt.portableMedia[0].base64 = "AAH+/g==";
  const corruptChooser = page.waitForEvent("filechooser");
  await page.getByTitle("นำเข้าไฟล์สำรอง .shootnote", { exact: true }).click();
  await (await corruptChooser).setFiles({ name: "เสียหาย.shootnote.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(corrupt)) });
  const corruptDialog = page.getByRole("dialog", { name: "ตั้งชื่อสมุดจากไฟล์สำรอง" });
  await corruptDialog.getByRole("button", { name: "นำเข้า", exact: true }).click();
  await page.getByText("ไฟล์แนบในไฟล์สำรองเสียหาย จึงยังไม่นำเข้าสมุด", { exact: true }).waitFor();
  assert.equal(await page.getByText(corrupt.notebook.title, { exact: true }).count(), 0);
  assert.equal(await page.locator("[data-editor-paper='true']").count(), 0);
  console.log("Portable backup browser integrity passed: changed attachment rejected");
  await page.close();
}

try {
  await verifyPortableBackup();
  await verifyPortableBackup({ blocked: true });
  await exercise("", "typescript");
  await exercise("?backup-engine=rust", "rust", { legacy: true });
  await exercise("?backup-engine=rust", "typescript-fallback", { blocked: true });
} finally {
  await browser.close();
}
