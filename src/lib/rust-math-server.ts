import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import manifest from "../../server/wasm/api-math-v1.json" with { type: "json" };
import { normalizeMathRecognition } from "./math-recognition-result.ts";

type Input = Parameters<typeof normalizeMathRecognition>[0];
type Payload = ReturnType<typeof normalizeMathRecognition>;
type MathExports = {
  memory: WebAssembly.Memory;
  shootnote_math_abi(): number;
  shootnote_math_prepare(len: number): number;
  shootnote_math_finish(): number;
  shootnote_math_output(): number;
};

const MAX_INPUT = 256 * 1024;
const MAX_OUTPUT = 768 * 1024;
let compiled: Promise<WebAssembly.Module> | undefined;

export async function compileVerifiedMath(bytes: Uint8Array): Promise<WebAssembly.Module> {
  if (manifest.abi !== 1 || bytes.byteLength !== manifest.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== manifest.sha256) {
    throw Error("Rust math artifact integrity check failed");
  }
  return WebAssembly.compile(Uint8Array.from(bytes).buffer);
}

function loadMathModule() {
  return compiled ??= readFile(path.join(process.cwd(), "server/wasm/api-math-v1.wasm"))
    .then(compileVerifiedMath);
}

// Restrict the bridge to losslessly representable response fields. Never send
// the original request, image, API key, or unrelated provider fields to WASM.
// Preserve legacy mixed steps and unusual JSON values via TypeScript fallback.
function encodeInput(parsed: Input): Uint8Array {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error("unsupported input");
  const projection: Record<string, unknown> = {};
  for (const field of ["expression", "displayText", "solution"] as const) {
    const value: unknown = parsed[field];
    if (value !== undefined && value !== null && typeof value !== "string" &&
        value !== false && value !== 0) throw Error("unsupported field");
    projection[field] = value;
  }
  if (Array.isArray(parsed.steps)) {
    if (!parsed.steps.every(step => typeof step === "string")) throw Error("unsupported steps");
    projection.steps = parsed.steps;
  }
  const bytes = new TextEncoder().encode(JSON.stringify(projection));
  if (bytes.length > MAX_INPUT) throw Error("input too large");
  return bytes;
}

function checkedSpan(memory: WebAssembly.Memory, ptr: number, len: number): Uint8Array {
  if (!Number.isInteger(ptr) || ptr <= 0 || !Number.isInteger(len) || len <= 0 ||
      ptr + len > memory.buffer.byteLength) throw Error("invalid Rust math memory range");
  return new Uint8Array(memory.buffer, ptr, len);
}

export async function resolveMathRecognition(
  parsed: Input,
  engine = process.env.SHOOTNOTE_API_ENGINE,
  load = loadMathModule,
): Promise<{payload: Payload; engine: "rust" | "typescript"}> {
  if (engine !== "typescript") {
    try {
      const bytes = encodeInput(parsed);
      // Each request gets its own instance. No shared input/output memory.
      const wasm = (await WebAssembly.instantiate(await load(), {})).exports as unknown as MathExports;
      if (wasm.shootnote_math_abi() !== 1) throw Error("invalid Rust math ABI");
      const ptr = wasm.shootnote_math_prepare(bytes.length);
      checkedSpan(wasm.memory, ptr, bytes.length).set(bytes);
      const len = wasm.shootnote_math_finish();
      if (len > MAX_OUTPUT) throw Error("oversized Rust math output");
      const output = checkedSpan(wasm.memory, wasm.shootnote_math_output(), len);
      const payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(output)) as Payload;
      if (!payload || typeof payload.expression !== "string" ||
          typeof payload.displayText !== "string" || typeof payload.solution !== "string" ||
          !Array.isArray(payload.steps) || !payload.steps.every(step => typeof step === "string") ||
          Object.keys(payload).length !== 4) throw Error("invalid Rust math output");
      return {payload, engine: "rust"};
    } catch {
      // Never log provider output. Unsupported JSON and module errors use the
      // original helper, including its original error behavior.
    }
  }
  return {payload: normalizeMathRecognition(parsed), engine: "typescript"};
}
