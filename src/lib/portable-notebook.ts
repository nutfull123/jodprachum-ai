import type { ShootNotebook } from "../types/notebook.ts";

const MAX_BYTES = 16 * 1024 * 1024;
const MAX_MEDIA = 128;
export type BackupMedia = { id: string; blob: Blob; mimeType: string; fileName: string };
type WireMedia = Omit<BackupMedia, "blob"> & { base64: string; sha256: string };

export class PortableMediaIntegrityError extends Error {}

async function checksum(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

export function getNotebookMediaIds(notebook: ShootNotebook): string[] {
  const ids = new Set<string>();
  for (const item of notebook.items) if (item && !item.deleted && item.mediaBlobId) ids.add(item.mediaBlobId);
  for (const page of Array.isArray(notebook.pages) ? notebook.pages : []) {
    if (page && !page.deleted && page.backgroundImageBlobId) ids.add(page.backgroundImageBlobId);
  }
  return [...ids];
}

function encode(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export async function addPortableMedia(
  payload: string,
  notebook: ShootNotebook,
  load: (id: string) => Promise<BackupMedia | null>,
  ids: string[] = getNotebookMediaIds(notebook),
): Promise<string> {
  if (!ids.length) return payload;
  if (ids.length > MAX_MEDIA) throw new Error("ไฟล์แนบมีจำนวนเกินที่สำรองได้");

  let total = 0;
  const portableMedia: WireMedia[] = [];
  for (const id of ids) {
    const record = await load(id);
    if (!record || record.id !== id) throw new Error("หาไฟล์แนบในเครื่องไม่พบ จึงยังไม่ได้ส่งออกไฟล์สำรอง");
    total += record.blob.size;
    if (total > MAX_BYTES) throw new Error("ไฟล์แนบรวมเกิน 16 MiB จึงยังไม่ได้ส่งออกไฟล์สำรอง");
    const { mimeType, fileName, blob } = record;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    portableMedia.push({ id, mimeType, fileName, base64: encode(bytes), sha256: await checksum(bytes) });
  }
  if (!payload.endsWith("\n}")) throw new Error("รูปแบบไฟล์สำรองไม่ถูกต้อง");
  const mediaJson = JSON.stringify(portableMedia, null, 2).replace(/\n/g, "\n  ");
  return payload.slice(0, -2) + ',\n  "portableMediaVersion": 1,\n  "portableMedia": ' + mediaJson + "\n}";
}

export async function restorePortableMedia(
  raw: string,
  notebook: ShootNotebook,
  newId: () => string,
): Promise<{ notebook: ShootNotebook; media: BackupMedia[] }> {
  // Escaped JSON property names also resolve to the same reserved fields.
  if (!raw.includes('"portableMedia') && !raw.includes("\\u")) return { notebook, media: [] };
  const archive = JSON.parse(raw);
  if (!archive?.notebook) return { notebook, media: [] };
  const hasMedia = Object.prototype.hasOwnProperty.call(archive, "portableMedia");
  const hasVersion = Object.prototype.hasOwnProperty.call(archive, "portableMediaVersion");
  if (!hasMedia && !hasVersion) return { notebook, media: [] };
  if (hasVersion && archive.portableMediaVersion !== 1) {
    throw new PortableMediaIntegrityError("เวอร์ชันไฟล์แนบในไฟล์สำรองนี้ยังไม่รองรับ");
  }

  const entries: unknown = archive.portableMedia;
  const expected = new Set(getNotebookMediaIds(notebook));
  if (!Array.isArray(entries) || entries.length !== expected.size || entries.length > MAX_MEDIA) {
    throw new Error("รายการไฟล์แนบในไฟล์สำรองไม่ครบ");
  }

  let total = 0;
  const idMap = new Map<string, string>();
  const media: BackupMedia[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry.id !== "string" || !expected.has(entry.id) || idMap.has(entry.id) ||
        typeof entry.base64 !== "string" || typeof entry.fileName !== "string" ||
        typeof entry.mimeType !== "string" || entry.base64.length > Math.ceil((MAX_BYTES - total) / 3) * 4) {
      throw new Error("ไฟล์แนบในไฟล์สำรองไม่ถูกต้อง");
    }
    const binary = atob(entry.base64);
    total += binary.length;
    if (total > MAX_BYTES) throw new Error("ไฟล์แนบรวมเกิน 16 MiB");
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    if (hasVersion || Object.prototype.hasOwnProperty.call(entry, "sha256")) {
      if (typeof entry.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(entry.sha256) ||
          entry.sha256 !== await checksum(bytes)) {
        throw new PortableMediaIntegrityError("ไฟล์แนบในไฟล์สำรองเสียหาย จึงยังไม่นำเข้าสมุด");
      }
    }
    const id = newId();
    idMap.set(entry.id, id);
    // Imported binary files with active document types stay downloadable.
    const type = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf|text\/plain)$/i.test(entry.mimeType)
      ? entry.mimeType : "application/octet-stream";
    media.push({ id, blob: new Blob([bytes], { type }), mimeType: entry.mimeType, fileName: entry.fileName });
  }

  return {
    notebook: {
      ...notebook,
      items: notebook.items.map(item => {
        const id = item?.mediaBlobId && idMap.get(item.mediaBlobId);
        return id ? { ...item, mediaBlobId: id } : item;
      }),
      pages: Array.isArray(notebook.pages) ? notebook.pages.map(page => {
        const id = page?.backgroundImageBlobId && idMap.get(page.backgroundImageBlobId);
        return id ? { ...page, backgroundImageBlobId: id } : page;
      }) : notebook.pages,
    },
    media,
  };
}
