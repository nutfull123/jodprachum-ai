import type { ShootNotebook } from "../types/notebook.ts";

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

export function createCloudPayload(notebook: ShootNotebook, cloudId: string): ShootNotebook {
  if (notebook.items.some(item => !item.deleted && item.mediaBlobId) ||
      notebook.pages?.some(page => !page.deleted && (page.backgroundImageBlobId || page.customTemplateId))) {
    throw new Error("สมุดนี้มีไฟล์แนบหรือเทมเพลตที่เก็บในเครื่อง ใช้ไฟล์สำรองหรือ PDF เพื่อส่งต่อก่อน");
  }
  const payload = {
    ...notebook,
    id: cloudId,
    folderId: undefined,
    roomId: undefined,
    roomPinProtected: undefined,
  };
  if (new TextEncoder().encode(JSON.stringify(payload)).length > 1_900_000) {
    throw new Error("สมุดนี้ใหญ่เกินขนาดที่รองรับสำหรับการบันทึกบนคลาวด์");
  }
  return payload;
}
