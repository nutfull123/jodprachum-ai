import type { ShootNotebook } from "../types/notebook.ts";
import { normalizeImportTitle } from "./file-names.ts";

export function writeNotebookBackup(notebook: ShootNotebook): string {
  return JSON.stringify({ format: "shootnote-v1", notebook }, null, 2);
}

export function readNotebookBackup(raw: string): ShootNotebook | null {
  const parsed = JSON.parse(raw) as { notebook?: ShootNotebook } | null;
  // Both the current envelope and an older bare notebook are accepted.
  const notebook = parsed?.notebook || (parsed as ShootNotebook | null);
  return notebook && Array.isArray(notebook.strokes) && Array.isArray(notebook.items)
    ? notebook
    : null;
}

export function getBackupImportTitle(notebook: ShootNotebook, fileName: string): string {
  const embeddedTitle = typeof notebook.title === "string" ? notebook.title.trim() : "";
  return embeddedTitle || normalizeImportTitle(fileName, ".shootnote.json") || "สมุดนำเข้า";
}

export function copyNotebookFromBackup(
  notebook: ShootNotebook,
  { title, folderId, id, now }: { title: string; folderId: string | null; id: string; now: number },
): ShootNotebook {
  return {
    ...notebook,
    title,
    folderId,
    id,
    roomId: undefined,
    roomPinProtected: undefined,
    metaUpdatedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}
