import type { ShootNotebook } from "../types/notebook.ts";
import { readNotebookBackup } from "./notebook-backup.ts";

const MAX_INPUT_BYTES = 16 * 1024 * 1024;

type BackupApi = {
  memory: WebAssembly.Memory;
  shootnote_backup_abi_version(): number;
  shootnote_backup_begin(length: number): number;
  shootnote_backup_input_ptr(): number;
  shootnote_backup_validate(written: number): number;
  shootnote_backup_output_offset(): number;
  shootnote_backup_output_len(): number;
};

export function wantsRustBackup(search: string): boolean {
  return new URLSearchParams(search).get("backup-engine") === "rust";
}

export async function readWasmBackup(
  wasm: ArrayBuffer,
  raw: string,
): Promise<ShootNotebook | null> {
  if (raw.length > MAX_INPUT_BYTES) return null;
  const bytes = new TextEncoder().encode(raw);
  if (!bytes.length || bytes.length > MAX_INPUT_BYTES) return null;

  const { instance } = await WebAssembly.instantiate(wasm, {});
  const api = instance.exports as unknown as BackupApi;
  if (api.shootnote_backup_abi_version?.() !== 1 || !(api.memory instanceof WebAssembly.Memory)) {
    throw new Error("Unsupported backup ABI");
  }

  try {
    if (api.shootnote_backup_begin(bytes.length) !== 1) return null;
    const ptr = api.shootnote_backup_input_ptr();
    const memory = api.memory.buffer;
    if (!Number.isInteger(ptr) || ptr <= 0 || ptr + bytes.length > memory.byteLength) return null;
    new Uint8Array(memory, ptr, bytes.length).set(bytes);
    if (api.shootnote_backup_validate(bytes.length) !== 1) return null;

    const offset = api.shootnote_backup_output_offset();
    const length = api.shootnote_backup_output_len();
    if (!Number.isInteger(offset) || !Number.isInteger(length) ||
        offset < 0 || length < 1 || offset + length > bytes.length ||
        ptr + offset + length > api.memory.buffer.byteLength) return null;

    const data = new Uint8Array(api.memory.buffer, ptr + offset, length);
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data)) as ShootNotebook;
    return value && Array.isArray(value.strokes) && Array.isArray(value.items) ? value : null;
  } finally {
    api.shootnote_backup_begin(0);
  }
}

async function loadBackupWasm(): Promise<ArrayBuffer> {
  const response = await fetch("/wasm/backup-v1.json", {
    cache: "force-cache",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Backup WASM unavailable");
  const artifact = await response.json();
  if (artifact.abiVersion !== 1 || typeof artifact.base64 !== "string" ||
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
