import type { ShootNotebook } from "../types/notebook.ts";
import { readNotebookBackup, writeNotebookBackup } from "./notebook-backup.ts";
import { addPortableMedia, getNotebookMediaIds, restorePortableMedia, type BackupMedia } from "./portable-notebook.ts";

const MAX_CLOUD_BYTES = 1_900_000;
const MEDIA_FORMAT = "shootnote-cloud-media-v1";

type CloudPayload = ShootNotebook & {
  notebook?: { format: typeof MEDIA_FORMAT; portableMediaVersion: 1; portableMedia: unknown[] };
};

function cloudSize(payload: CloudPayload): number {
  return new TextEncoder().encode(JSON.stringify(payload)).length;
}

function oversizedCloudNotebook(): Error {
  return new Error("สมุดและไฟล์แนบใหญ่เกินขนาดที่รองรับบนคลาวด์ ใช้ไฟล์สำรอง .shootnote.json ได้");
}

export type CloudNotebookLink = { notebookId: string; revision: number };

export function getCloudLinkKey(accountId: string, localNotebookId: string): string {
  return `shootnote-cloud:${encodeURIComponent(accountId)}:${encodeURIComponent(localNotebookId)}`;
}

export function parseCloudLink(raw: string | null): CloudNotebookLink | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as CloudNotebookLink | null;
    return value && typeof value.notebookId === "string" && value.notebookId.length > 0 &&
      value.notebookId.length <= 128 && Number.isSafeInteger(value.revision) && value.revision >= 1
      ? value : null;
  } catch {
    return null;
  }
}

export async function createCloudPayload(
  notebook: ShootNotebook,
  cloudId: string,
  load: (id: string) => Promise<BackupMedia | null>,
): Promise<CloudPayload> {
  if (notebook.pages?.some(page => !page.deleted && page.customTemplateId)) {
    throw new Error("สมุดนี้ใช้เทมเพลตที่เก็บในเครื่อง จึงยังบันทึกขึ้นคลาวด์ไม่ได้");
  }
  const payload: CloudPayload = {
    ...notebook,
    id: cloudId,
    folderId: undefined,
    roomId: undefined,
    roomPinProtected: undefined,
  };
  const baseSize = cloudSize(payload);
  if (baseSize > MAX_CLOUD_BYTES) throw oversizedCloudNotebook();
  const ids = getNotebookMediaIds(payload);
  if (!ids.length) return payload;

  let binaryBytes = 0;
  const archive = JSON.parse(await addPortableMedia(writeNotebookBackup(payload), payload, async id => {
    const record = await load(id);
    binaryBytes += record?.blob.size ?? 0;
    if (baseSize + Math.ceil(binaryBytes / 3) * 4 > MAX_CLOUD_BYTES) throw oversizedCloudNotebook();
    return record;
  }, ids));
  // Legacy clients see a truthy envelope without notebook arrays and decline
  // to open this variant instead of creating a copy with broken attachment IDs.
  payload.notebook = {
    format: MEDIA_FORMAT,
    portableMediaVersion: archive.portableMediaVersion,
    portableMedia: archive.portableMedia,
  };
  if (cloudSize(payload) > MAX_CLOUD_BYTES) throw oversizedCloudNotebook();
  return payload;
}

export async function restoreCloudPayload(raw: unknown, newId: () => string): Promise<{
  notebook: ShootNotebook;
  media: BackupMedia[];
} | null> {
  const row = raw as CloudPayload | null;
  if (!row || typeof row !== "object") return null;
  if (row.notebook?.format !== MEDIA_FORMAT) {
    const notebook = readNotebookBackup(JSON.stringify(raw));
    return notebook ? { notebook, media: [] } : null;
  }

  const { notebook: bundle, ...payload } = row;
  if (!bundle || bundle.portableMediaVersion !== 1 || !Array.isArray(bundle.portableMedia) ||
      !Array.isArray(payload.strokes) || !Array.isArray(payload.items)) return null;
  const archive = JSON.stringify({
    notebook: payload,
    portableMediaVersion: bundle.portableMediaVersion,
    portableMedia: bundle.portableMedia,
  });
  return restorePortableMedia(archive, payload, newId);
}
