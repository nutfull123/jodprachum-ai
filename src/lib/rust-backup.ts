import type { ShootNotebook } from "../types/notebook.ts";
import { readNotebookBackup, writeNotebookBackup } from "./notebook-backup.ts";

const MAX_INPUT_BYTES = 16 * 1024 * 1024;

type BackupApi = {
  memory: WebAssembly.Memory;
  shootnote_backup_abi_version(): number;
  shootnote_backup_begin(length: number): number;
  shootnote_backup_input_ptr(): number;
  shootnote_backup_validate(written: number): number;
  shootnote_backup_output_offset(): number;
  shootnote_backup_output_len(): number;
  shootnote_backup_write(written: number): number;
  shootnote_backup_media(written: number): number;
  shootnote_backup_written_ptr(): number;
  shootnote_backup_written_len(): number;
};

export function wantsRustBackup(search: string): boolean {
  return new URLSearchParams(search).get("backup-engine") === "rust";
}

async function withBackupInput<T>(
  wasm: ArrayBuffer,
  raw: string,
  process: (api: BackupApi, ptr: number, length: number) => T | null,
): Promise<T | null> {
  if (raw.length > MAX_INPUT_BYTES) return null;
  const bytes = new TextEncoder().encode(raw);
  if (!bytes.length || bytes.length > MAX_INPUT_BYTES) return null;

  const { instance } = await WebAssembly.instantiate(wasm, {});
  const api = instance.exports as unknown as BackupApi;
  if (api.shootnote_backup_abi_version?.() !== 3 || !(api.memory instanceof WebAssembly.Memory)) {
    throw new Error("Unsupported backup ABI");
  }

  try {
    if (api.shootnote_backup_begin(bytes.length) !== 1) return null;
    const ptr = api.shootnote_backup_input_ptr();
    const memory = api.memory.buffer;
    if (!Number.isInteger(ptr) || ptr <= 0 || ptr + bytes.length > memory.byteLength) return null;
    new Uint8Array(memory, ptr, bytes.length).set(bytes);
    return process(api, ptr, bytes.length);
  } finally {
    api.shootnote_backup_begin(0);
  }
}

function decodeBackupRange(api: BackupApi, ptr: number, length: number): string | null {
  const memory = api.memory.buffer;
  if (!Number.isInteger(ptr) || ptr <= 0 || !Number.isInteger(length) ||
      length < 1 || length > MAX_INPUT_BYTES || ptr + length > memory.byteLength) return null;
  return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(memory, ptr, length));
}

export function readWasmBackup(wasm: ArrayBuffer, raw: string): Promise<ShootNotebook | null> {
  return withBackupInput(wasm, raw, (api, ptr, written) => {
    if (api.shootnote_backup_validate(written) !== 1) return null;
    const offset = api.shootnote_backup_output_offset();
    const length = api.shootnote_backup_output_len();
    if (!Number.isInteger(offset) || offset < 0 || offset + length > written) return null;
    const json = decodeBackupRange(api, ptr + offset, length);
    if (!json) return null;
    const value = JSON.parse(json) as ShootNotebook;
    return value && Array.isArray(value.strokes) && Array.isArray(value.items) ? value : null;
  });
}

export function writeWasmBackup(wasm: ArrayBuffer, compact: string): Promise<string | null> {
  return withBackupInput(wasm, compact, (api, _ptr, written) => {
    if (api.shootnote_backup_write(written) !== 1) return null;
    return decodeBackupRange(api, api.shootnote_backup_written_ptr(), api.shootnote_backup_written_len());
  });
}

function collectMediaIds(api: BackupApi, written: number): string[] | null {
  if (api.shootnote_backup_media(written) !== 1) return null;
  const json = decodeBackupRange(api, api.shootnote_backup_written_ptr(), api.shootnote_backup_written_len());
  if (!json) return null;
  const ids: unknown = JSON.parse(json);
  return Array.isArray(ids) && ids.every(id => typeof id === "string" && id.length > 0) ? ids : null;
}

export function readWasmMediaIds(wasm: ArrayBuffer, compact: string): Promise<string[] | null> {
  return withBackupInput(wasm, compact, (api, _ptr, written) => collectMediaIds(api, written));
}

function writeWasmPortableBackup(wasm: ArrayBuffer, compact: string): Promise<{
  payload: string; mediaIds: string[];
} | null> {
  return withBackupInput(wasm, compact, (api, _ptr, written) => {
    if (api.shootnote_backup_write(written) !== 1) return null;
    const payload = decodeBackupRange(api, api.shootnote_backup_written_ptr(), api.shootnote_backup_written_len());
    if (!payload) return null;
    const mediaIds = collectMediaIds(api, written);
    return mediaIds ? { payload, mediaIds } : null;
  });
}

async function loadBackupWasm(): Promise<ArrayBuffer> {
  const response = await fetch("/wasm/backup-v3.json", {
    cache: "force-cache",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Backup WASM unavailable");
  const artifact = await response.json();
  if (artifact.abiVersion !== 3 || typeof artifact.base64 !== "string" ||
      artifact.base64.length > 2_000_000 || !/^[0-9a-f]{64}$/.test(artifact.sha256)) {
    throw new Error("Invalid backup artifact");
  }
  const bytes = Uint8Array.from(atob(artifact.base64), char => char.charCodeAt(0));
  const hash = await crypto.subtle.digest("SHA-256", bytes.buffer);
  const actual = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
  if (actual !== artifact.sha256) throw new Error("Backup WASM integrity mismatch");
  return bytes.buffer;
}

export async function readBackupForImport(raw: string, search: string): Promise<{
  notebook: ShootNotebook | null;
  engine: "typescript" | "rust" | "typescript-fallback";
}> {
  if (!wantsRustBackup(search)) return { notebook: readNotebookBackup(raw), engine: "typescript" };
  try {
    if (raw.length <= MAX_INPUT_BYTES) {
      const notebook = await readWasmBackup(await loadBackupWasm(), raw);
      if (notebook) return { notebook, engine: "rust" };
    }
  } catch {
    // The original parser handles missing WASM, malformed input and older browser APIs.
  }
  return { notebook: readNotebookBackup(raw), engine: "typescript-fallback" };
}

export async function writeBackupForExport(notebook: ShootNotebook, search: string): Promise<{
  payload: string;
  mediaIds?: string[];
  engine: "typescript" | "rust" | "typescript-fallback";
}> {
  if (!wantsRustBackup(search)) return { payload: writeNotebookBackup(notebook), engine: "typescript" };
  try {
    const compact = JSON.stringify(notebook);
    if (compact && compact.length <= MAX_INPUT_BYTES) {
      const result = await writeWasmPortableBackup(await loadBackupWasm(), compact);
      if (result) return { ...result, engine: "rust" };
    }
  } catch {
    // The original writer handles unavailable WASM and unsupported backups.
  }
  return { payload: writeNotebookBackup(notebook), engine: "typescript-fallback" };
}
