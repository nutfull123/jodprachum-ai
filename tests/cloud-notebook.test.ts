import assert from "node:assert/strict";
import test from "node:test";
import type { ShootNotebook } from "../src/types/notebook.ts";
import { createCloudPayload, getCloudLinkKey, parseCloudLink, restoreCloudPayload } from "../src/lib/cloud-notebook.ts";

const notebook: ShootNotebook = {
  id: "local-note", folderId: "folder", roomId: "SN-LOCAL", roomPinProtected: true,
  title: "โน้ตภาษาไทย", kind: "notebook", paperTemplate: "lined", pageHeight: 1600,
  strokes: [], items: [], createdAt: 1, updatedAt: 2, metaUpdatedAt: 2,
};

test("cloud copy keeps content and removes device-only room and folder identifiers", async () => {
  const cloud = await createCloudPayload(notebook, "cloud-note", async () => null);
  assert.equal(cloud.id, "cloud-note");
  assert.equal(cloud.title, notebook.title);
  assert.equal(cloud.folderId, undefined);
  assert.equal(cloud.roomId, undefined);
  assert.equal(cloud.roomPinProtected, undefined);
  assert.equal(notebook.id, "local-note");
  assert.equal(notebook.roomId, "SN-LOCAL");
});

test("moves a local attachment without carrying the device reference", async () => {
  const attached: ShootNotebook = {
    ...notebook,
    items: [{ id: "img", type: "image", x: 0, y: 0, width: 20, height: 20, zIndex: 0, updatedAt: 1, mediaBlobId: "only-here" }],
  };
  const bytes = Uint8Array.of(0, 42, 255);
  const record = { id: "only-here", blob: new Blob([bytes]), mimeType: "image/png", fileName: "ไทย.png" };
  const cloud = await createCloudPayload(attached, "cloud-note", async () => record);
  assert.equal(cloud.notebook?.portableMediaVersion, 1);
  const restored = await restoreCloudPayload(cloud, () => "different-device");
  assert.ok(restored);
  assert.equal(restored.notebook.items[0].mediaBlobId, "different-device");
  assert.equal(restored.media[0].fileName, "ไทย.png");
  assert.deepEqual(new Uint8Array(await restored.media[0].blob.arrayBuffer()), bytes);
  assert.equal(attached.items[0].mediaBlobId, "only-here");
  const changed = structuredClone(cloud);
  const entries = changed.notebook!.portableMedia as Array<{ base64: string }>;
  entries[0].base64 = "ACr+";
  await assert.rejects(restoreCloudPayload(changed, () => "different"), /เสียหาย/);
  await assert.rejects(createCloudPayload(attached, "cloud-note", async () => null), /หาไฟล์แนบ/);
  await assert.rejects(createCloudPayload(attached, "cloud-note", async () => ({
    ...record, blob: new Blob([new Uint8Array(1_500_000)]),
  })), /ใหญ่เกิน/);
});

test("retains old cloud shape for ordinary notebooks and rejects oversized UTF-8", async () => {
  const row = await createCloudPayload(notebook, "cloud-note", async () => null);
  assert.equal(row.notebook, undefined);
  assert.deepEqual(await restoreCloudPayload(JSON.parse(JSON.stringify(row)), () => "unused"), {
    notebook: JSON.parse(JSON.stringify(row)),
    media: [],
  });
  await assert.rejects(createCloudPayload({ ...notebook, quickBody: "ก".repeat(640_000) }, "cloud-note", async () => null), /ใหญ่เกิน/);
});

test("cloud reference keys are account-scoped and revision values are validated", () => {
  assert.notEqual(getCloudLinkKey("alice", "local"), getCloudLinkKey("bob", "local"));
  assert.notEqual(getCloudLinkKey("a:b", "c"), getCloudLinkKey("a", "b:c"));
  assert.deepEqual(parseCloudLink('{"notebookId":"c","revision":3}'), { notebookId: "c", revision: 3 });
  for (const invalid of [null, "{", "null", '{"notebookId":"c","revision":0}', '{"notebookId":"c","revision":1.5}']) {
    assert.equal(parseCloudLink(invalid), null);
  }
});
