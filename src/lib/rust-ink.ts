import type { StrokePoint } from "../types/notebook.ts";

type InkOptions = { size: number; tool: "pen" | "highlighter"; isStylus: boolean };
type InkExports = {
  shootnote_abi_version(): number;
  shootnote_ink_begin(): void;
  shootnote_ink_push(x: number, y: number, pressure: number, hasPressure: number): number;
  shootnote_ink_render(size: number, tool: number, stylus: number): number;
  shootnote_ink_path_len(): number;
  shootnote_ink_path_byte(index: number): number;
};

type Engine = (points: StrokePoint[], options: InkOptions) => string | null;
let engine: Engine | null = null;
let loading: Promise<boolean> | null = null;
let used = false;

export async function createRustInkEngine(bytes: ArrayBuffer): Promise<Engine> {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const api = instance.exports as unknown as InkExports;
  if (api.shootnote_abi_version?.() !== 1 ||
      [api.shootnote_ink_begin, api.shootnote_ink_push, api.shootnote_ink_render,
       api.shootnote_ink_path_len, api.shootnote_ink_path_byte].some(fn => typeof fn !== "function")) {
    throw new Error("Unsupported ink ABI");
  }
  return (points, options) => {
    try {
      api.shootnote_ink_begin();
      for (const [x, y, pressure] of points) {
        if (api.shootnote_ink_push(x, y, pressure ?? 0, pressure === undefined ? 0 : 1) !== 1) {
          return null;
        }
      }
      if (api.shootnote_ink_render(options.size, options.tool === "highlighter" ? 1 : 0, options.isStylus ? 1 : 0) !== 1) {
        return null;
      }
      const length = api.shootnote_ink_path_len();
      if (length < 0 || length > 20_000_000) return null;
      const path = new Uint8Array(length);
      for (let i = 0; i < length; i++) {
        const byte = api.shootnote_ink_path_byte(i);
        if (byte < 0 || byte > 255) return null;
        path[i] = byte;
      }
      return new TextDecoder("utf-8", { fatal: true }).decode(path);
    } catch {
      return null;
    }
  };
}

function report(status: string) {
  if (typeof document !== "undefined") document.documentElement.dataset.shootnoteInkEngine = status;
}

/** TypeScript is the default. The URL switch is session-local and never changes saved notebooks. */
export function initializeRustInk(search: string): Promise<boolean> {
  if (new URLSearchParams(search).get("ink-engine") !== "rust") {
    engine = null;
    report("typescript");
    return Promise.resolve(false);
  }
  if (loading) return loading;
  report("loading");
  loading = (async () => {
    try {
      const response = await fetch("/wasm/ink-v1.json", { cache: "force-cache" });
      if (!response.ok) throw new Error("WASM artifact unavailable");
      const artifact = await response.json();
      if (artifact.abiVersion !== 1 || typeof artifact.base64 !== "string" ||
          artifact.base64.length > 2_000_000 || !/^[0-9a-f]{64}$/.test(artifact.sha256)) {
        throw new Error("Invalid ink artifact");
      }
      const bytes = Uint8Array.from(atob(artifact.base64), c => c.charCodeAt(0));
      const hash = await crypto.subtle.digest("SHA-256", bytes.buffer);
      const actual = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
      if (actual !== artifact.sha256) throw new Error("Ink artifact checksum mismatch");
      engine = await createRustInkEngine(bytes.buffer);
      report("rust");
      return true;
    } catch {
      engine = null;
      report("typescript-fallback");
      return false;
    }
  })();
  return loading;
}

export function tryRustInkPath(points: StrokePoint[], options: InkOptions): string | null {
  const path = engine?.(points, options) ?? null;
  if (path !== null && !used && typeof document !== "undefined") {
    used = true;
    document.documentElement.dataset.shootnoteInkUsed = "true";
  }
  return path;
}
