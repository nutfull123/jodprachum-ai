import test from "node:test";
import assert from "node:assert/strict";
import type { ShootNotebook } from "../src/types/notebook.ts";
import { writeNotebookBackup } from "../src/lib/notebook-backup.ts";
import { addPortableMedia, restorePortableMedia } from "../src/lib/portable-notebook.ts";

const note: ShootNotebook = {
  id: "notebook", title: "ภาษาไทย", kind: "notebook", paperTemplate: "blank", pageHeight: 800,
  strokes: [], items: [{ id: "file", type: "image", x: 0, y: 0, width: 20, height: 20, zIndex: 0, updatedAt: 1, mediaBlobId: "local" }],
  pages: [{ id: "page", order: 0, updatedAt: 1, paperTemplate: "blank", pageHeight: 800, backgroundImageBlobId: "local" }],
  metaUpdatedAt: 1, createdAt: 1, updatedAt: 1,
};
const data = Uint8Array.of(0, 40, 128, 255);
const record = { id: "local", blob: new Blob([data], { type: "image/png" }), mimeType: "image/png", fileName: "รูป.png" };

test("preserves the exact legacy output for notes without local media", async () => {
  const empty = { ...note, items: [], pages: [] };
  const original = writeNotebookBackup(empty);
  assert.equal(await addPortableMedia(original, empty, async () => { throw Error("unexpected lookup"); }), original);
  assert.deepEqual(await restorePortableMedia(original, empty, () => "new"), { notebook: empty, media: [] });
});

test("round-trips a binary once and remaps both references on the destination", async () => {
  let loads = 0;
  const raw = await addPortableMedia(writeNotebookBackup(note), note, async () => { loads++; return record; });
  assert.equal(loads, 1);
  assert.equal(JSON.parse(raw).format, "shootnote-v1");
  const restored = await restorePortableMedia(raw, note, () => "copied");
  assert.equal(restored.notebook.items[0].mediaBlobId, "copied");
  assert.equal(restored.notebook.pages?.[0].backgroundImageBlobId, "copied");
  assert.equal(restored.media[0].fileName, "รูป.png");
  assert.deepEqual(new Uint8Array(await restored.media[0].blob.arrayBuffer()), data);
  assert.equal(note.items[0].mediaBlobId, "local");
});

test("rejects missing, mismatched, corrupt and oversized files", async () => {
  await assert.rejects(addPortableMedia(writeNotebookBackup(note), note, async () => null), /หาไฟล์แนบ/);
  const raw = await addPortableMedia(writeNotebookBackup(note), note, async () => record);
  await assert.rejects(() => restorePortableMedia(raw.replace('"base64": "ACiA/w=="', '"base64": "!"'), note, () => "n"));
  await assert.rejects(() => restorePortableMedia(raw.replace('"id": "local"', '"id": "other"'), note, () => "n"));
  const large = new Blob([new Uint8Array(16 * 1024 * 1024 + 1)]);
  await assert.rejects(addPortableMedia(writeNotebookBackup(note), note, async () => ({ ...record, blob: large })), /16 MiB/);
});

test("new archives reject changed attachment bytes or missing digests", async () => {
  const raw = await addPortableMedia(writeNotebookBackup(note), note, async () => record);
  const archive = JSON.parse(raw);
  assert.equal(archive.portableMediaVersion, 1);
  assert.match(archive.portableMedia[0].sha256, /^[a-f0-9]{64}$/);
  const changed = structuredClone(archive);
  changed.portableMedia[0].base64 = "ACiA/g==";
  await assert.rejects(restorePortableMedia(JSON.stringify(changed), note, () => "n"), /เสียหาย/);
  delete changed.portableMedia[0].sha256;
  await assert.rejects(restorePortableMedia(JSON.stringify(changed), note, () => "n"), /เสียหาย/);
  await assert.rejects(restorePortableMedia(JSON.stringify({ ...archive, portableMediaVersion: 100 }), note, () => "n"), /เวอร์ชัน/);
});

test("legacy portable backups remain readable, with escaped metadata keys", async () => {
  const raw = await addPortableMedia(writeNotebookBackup(note), note, async () => record);
  const archive = JSON.parse(raw);
  delete archive.portableMediaVersion;
  delete archive.portableMedia[0].sha256;
  const escaped = JSON.stringify(archive).replace('"portableMedia"', '"portable\\u004dedia"');
  const restored = await restorePortableMedia(escaped, note, () => "legacy");
  assert.deepEqual(new Uint8Array(await restored.media[0].blob.arrayBuffer()), data);
});
