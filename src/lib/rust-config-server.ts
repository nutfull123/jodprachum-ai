import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import manifest from "../../server/wasm/api-config-v1.json" with { type: "json" };
import { getPublicConfig } from "./public-config.ts";

type PublicConfig = ReturnType<typeof getPublicConfig>;
type ConfigExports = {
  shootnote_config_abi(): number;
  shootnote_config_flags(states: number): number;
};

const KEYS = [
  "GEMINI_API_KEY", "ACCESS_PASSCODE", "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN",
  "BLOB_READ_WRITE_TOKEN",
] as const;
let compiled: Promise<WebAssembly.Module> | undefined;

// The credential itself never leaves this adapter. Classification preserves
// the original distinction between empty and whitespace-only primary values.
function state(value: string | undefined): number {
  if (!value) return 0;
  const trimmed = value.trim();
  if (!trimmed) return 1;
  if (/^\/+$/u.test(trimmed)) return 2;
  return 3;
}

export function encodeConfigStates(env: NodeJS.ProcessEnv): number {
  return KEYS.reduce((mask, key, i) => mask | (state(env[key]) << (i * 2)), 0);
}

export async function compileVerifiedConfig(bytes: Uint8Array): Promise<WebAssembly.Module> {
  if (bytes.byteLength !== manifest.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== manifest.sha256) {
    throw Error("Rust config artifact integrity check failed");
  }
  if (manifest.abi !== 1) throw Error("Invalid Rust config ABI manifest");
  return WebAssembly.compile(Uint8Array.from(bytes).buffer);
}

function loadConfigModule(): Promise<WebAssembly.Module> {
  return compiled ??= readFile(path.join(process.cwd(), "server/wasm/api-config-v1.wasm"))
    .then(compileVerifiedConfig);
}

export async function resolvePublicConfig(
  engine?: string,
  load = loadConfigModule,
): Promise<{ payload: PublicConfig; engine: "rust" | "typescript" }> {
  if (engine !== "typescript") {
    try {
      const states = encodeConfigStates(process.env);
      const wasm = (await WebAssembly.instantiate(await load(), {})).exports as unknown as ConfigExports;
      if (wasm.shootnote_config_abi() !== 1) throw Error("Invalid Rust config ABI");
      const flags = wasm.shootnote_config_flags(states);
      if (!Number.isInteger(flags) || flags < 0 || flags > 15 || ((flags & 2) && !(flags & 1))) {
        throw Error("Invalid Rust config flags");
      }
      return {
        engine: "rust",
        payload: {
          hasServerKey: Boolean(flags & 1),
          requiresPasscode: Boolean(flags & 2),
          hasCloudRooms: Boolean(flags & 4),
          hasCloudFiles: Boolean(flags & 8),
        },
      };
    } catch {
      // Fail back to the existing contract, never log credentials.
    }
  }
  return { engine: "typescript", payload: getPublicConfig() };
}
