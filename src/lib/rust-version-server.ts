import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import manifest from "../../server/wasm/api-version-v1.json" with { type: "json" };
import {
  APP_RELEASE_VERSION,
  APP_UPDATE_HIGHLIGHTS,
  getAppVersionPayload,
  type AppVersionPayload,
} from "./app-version.ts";

type VersionExports = {
  memory: WebAssembly.Memory;
  shootnote_version_abi(): number;
  shootnote_version_begin(length: number): number;
  shootnote_version_input_ptr(): number;
  shootnote_version_run(length: number): number;
  shootnote_version_output_ptr(): number;
  shootnote_version_output_len(): number;
};

const MAX_INPUT = 16 * 1024;
const MAX_OUTPUT = 64 * 1024;
let compiled: Promise<WebAssembly.Module> | undefined;

export async function compileVerifiedVersion(bytes: Uint8Array): Promise<WebAssembly.Module> {
  if (bytes.byteLength !== manifest.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== manifest.sha256) {
    throw Error("Rust version artifact integrity check failed");
  }
  return WebAssembly.compile(Uint8Array.from(bytes).buffer);
}

function loadVersionModule(): Promise<WebAssembly.Module> {
  return compiled ??= readFile(path.join(process.cwd(), "server/wasm/api-version-v1.wasm"))
    .then(compileVerifiedVersion);
}

function range(memory: WebAssembly.Memory, ptr: number, length: number): Uint8Array {
  if (!Number.isSafeInteger(ptr) || !Number.isSafeInteger(length) ||
      ptr <= 0 || length <= 0 || ptr + length > memory.buffer.byteLength) {
    throw Error("Invalid Rust version memory range");
  }
  return new Uint8Array(memory.buffer, ptr, length);
}

function validatePayload(value: unknown): AppVersionPayload {
  if (!value || typeof value !== "object") throw Error("Invalid version response");
  const p = value as Partial<AppVersionPayload>;
  if (Object.keys(p).length !== 4 || typeof p.buildId !== "string" ||
      typeof p.builtAt !== "string" || p.version !== APP_RELEASE_VERSION ||
      !Array.isArray(p.highlights) ||
      p.highlights.length !== APP_UPDATE_HIGHLIGHTS.length ||
      !p.highlights.every((item, i) => item === APP_UPDATE_HIGHLIGHTS[i])) {
    throw Error("Invalid version response");
  }
  return { buildId: p.buildId, builtAt: p.builtAt, version: p.version, highlights: p.highlights };
}

export async function resolveAppVersion(
  serverBuildId: string | undefined,
  clientBuildId: string | undefined,
  clientBuiltAt: string | undefined,
  engine?: string,
  load = loadVersionModule,
): Promise<{ payload: AppVersionPayload; engine: "rust" | "typescript" }> {
  // Explicit rollback switch. Inputs are public build metadata only.
  if (engine !== "typescript") {
    try {
      const bytes = new TextEncoder().encode(JSON.stringify([serverBuildId, clientBuildId, clientBuiltAt]));
      if (bytes.length > MAX_INPUT) throw Error("Version input too large");
      // New memory per request; no reentrant or concurrent shared state.
      const instance = await WebAssembly.instantiate(await load(), {});
      const wasm = instance.exports as unknown as VersionExports;
      if (wasm.shootnote_version_abi() !== 1 || wasm.shootnote_version_begin(bytes.length) !== 1) {
        throw Error("Invalid Rust version ABI");
      }
      range(wasm.memory, wasm.shootnote_version_input_ptr(), bytes.length).set(bytes);
      if (wasm.shootnote_version_run(bytes.length) !== 1) throw Error("Rust version failed");
      const length = wasm.shootnote_version_output_len();
      if (length > MAX_OUTPUT) throw Error("Rust version response too large");
      const output = range(wasm.memory, wasm.shootnote_version_output_ptr(), length);
      const payload = validatePayload(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(output)));
      return { payload, engine: "rust" };
    } catch {
      // Never log metadata or break app refresh on a missing/corrupt artifact.
    }
  }
  return { payload: getAppVersionPayload(serverBuildId, clientBuildId, clientBuiltAt), engine: "typescript" };
}
