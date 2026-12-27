import assert from "node:assert/strict";
import test from "node:test";
import {
  copyNotebookFromBackup,
  getBackupImportTitle,
  readNotebookBackup,
  writeNotebookBackup,
} from "../src/lib/notebook-backup.ts";
import type { ShootNotebook } from "../src/types/notebook.ts";

const notebook = {
  id: "original",
  title: "บันทึกแลบ 📝",
  kind: "notebook",
  paperTemplate: "lined",
  pageHeight: 1600,
  pages: [
    { id: "p1", order: 0, pageHeight: 1600, paperTemplate: "lined", updatedAt: 10 },
    { id: "p2", order: 1, pageHeight: 900, paperTemplate: "blank", updatedAt: 11, backgroundImageBlobId: "bg-storage-id" },
  ],
  strokes: [{ id: "ink", pageId: "p2", tool: "pen", color: "#102030", opacity: 1, size: 2, isStylus: true, points: [[12, 20, 0.42]], updatedAt: 12 }],
  items: [{ id: "image", type: "image", pageId: "p1", x: 1, y: 2, width: 40, height: 50, zIndex: 0, mediaBlobId: "image-storage-id", updatedAt: 13, deleted: true }],
  folderId: "old-folder",
  roomId: "SN-EXAMPLE",
  roomPinProtected: true,
  metaUpdatedAt: 10,
  createdAt: 10,
  updatedAt: 13,
  futureField: { keep: true },
} satisfies ShootNotebook & { futureField: { keep: boolean } };

test("writes the exact v1 envelope and round-trips content and extra fields", () => {
  const text = writeNotebookBackup(notebook);
  assert.equal(text, JSON.stringify({ format: "shootnote-v1", notebook }, null, 2));
  assert.deepEqual(readNotebookBackup(text), notebook);
});

test("imports the legacy bare notebook and wrappers without a format field", () => {
  assert.deepEqual(readNotebookBackup(JSON.stringify(notebook)), notebook);
  assert.deepEqual(readNotebookBackup(JSON.stringify({ notebook })), notebook);
});

test("rejects malformed JSON and unrecognized document shapes", () => {
  assert.throws(() => readNotebookBackup("{"), SyntaxError);
  for (const value of [null, [], {}, { strokes: [] }, { strokes: {}, items: [] }, { notebook: { items: [] } }]) {
    assert.equal(readNotebookBackup(JSON.stringify(value)), null);
  }
});

test("uses the stored title or falls back to the selected file name", () => {
  assert.equal(getBackupImportTitle(notebook, "สำรอง.shootnote.json"), notebook.title);
  assert.equal(getBackupImportTitle({ ...notebook, title: " " }, "สำรอง.SHOOTNOTE.JSON"), "สำรอง");
  assert.equal(getBackupImportTitle({ ...notebook, title: "" }, ".json"), "สมุดนำเข้า");
});

test("opens the renamed backup as a separate local copy with its content intact", () => {
  const imported = copyNotebookFromBackup(notebook, { title: "สมุดใหม่", folderId: "new-folder", id: "new", now: 42 });
  assert.deepEqual(imported, {
    ...notebook,
    title: "สมุดใหม่",
    folderId: "new-folder",
    id: "new",
    roomId: undefined,
    roomPinProtected: undefined,
    metaUpdatedAt: 42,
    createdAt: 42,
    updatedAt: 42,
  });
  assert.equal(notebook.roomId, "SN-EXAMPLE");
  assert.equal(notebook.id, "original");
});
