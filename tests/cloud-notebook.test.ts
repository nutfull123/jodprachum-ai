import assert from "node:assert/strict";
import test from "node:test";
import type { ShootNotebook } from "../src/types/notebook.ts";
import { createCloudPayload, getCloudLinkKey, parseCloudLink } from "../src/lib/cloud-notebook.ts";

const notebook: ShootNotebook = {
  id: "local-note", folderId: "folder", roomId: "SN-LOCAL", roomPinProtected: true,
  title: "โน้ตภาษาไทย", kind: "notebook", paperTemplate: "lined", pageHeight: 1600,
  strokes: [], items: [], createdAt: 1, updatedAt: 2, metaUpdatedAt: 2,
};

test("cloud copy keeps content and removes device-only room and folder identifiers", () => {
  const cloud = createCloudPayload(notebook, "cloud-note");
  assert.equal(cloud.id, "cloud-note");
  assert.equal(cloud.title, notebook.title);
  assert.equal(cloud.folderId, undefined);
  assert.equal(cloud.roomId, undefined);
  assert.equal(cloud.roomPinProtected, undefined);
  assert.equal(notebook.id, "local-note");
  assert.equal(notebook.roomId, "SN-LOCAL");
});

test("rejects local attachment references and oversized UTF-8 payloads", () => {
  const attached: ShootNotebook = {
    ...notebook,
    items: [{ id: "img", type: "image", x: 0, y: 0, width: 20, height: 20, zIndex: 0, updatedAt: 1, mediaBlobId: "only-here" }],
  };
  assert.throws(() => createCloudPayload(attached, "cloud-note"), /ไฟล์แนบ/);
  assert.throws(() => createCloudPayload({ ...notebook, quickBody: "ก".repeat(640_000) }, "cloud-note"), /ใหญ่เกิน/);
});

test("cloud reference keys are account-scoped and revision values are validated", () => {
  assert.notEqual(getCloudLinkKey("alice", "local"), getCloudLinkKey("bob", "local"));
  assert.notEqual(getCloudLinkKey("a:b", "c"), getCloudLinkKey("a", "b:c"));
  assert.deepEqual(parseCloudLink('{"notebookId":"c","revision":3}'), { notebookId: "c", revision: 3 });
  for (const invalid of [null, "{", "null", '{"notebookId":"c","revision":0}', '{"notebookId":"c","revision":1.5}']) {
    assert.equal(parseCloudLink(invalid), null);
  }
});
