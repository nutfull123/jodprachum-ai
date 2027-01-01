import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import manifest from "../../server/wasm/api-analysis-v1.json" with { type: "json" };
import { normalizeGeminiAnalysis } from "./gemini-server.ts";
import { parseTimestampToSeconds } from "./mime.ts";
import { buildMindMapTree } from "./mindmap-builder.ts";
import type { MeetingAnalysis, TranscriptSegment } from "../types/meeting";

type Fields = Omit<MeetingAnalysis, "mindMap" | "transcript"> & {
  transcript: Omit<TranscriptSegment, "seconds">[];
};
type AnalysisExports = {
  memory: WebAssembly.Memory;
  shootnote_analysis_abi(): number;
  shootnote_analysis_prepare(len: number): number;
  shootnote_analysis_finish(): number;
  shootnote_analysis_output(): number;
};

const MAX_INPUT = 1024 * 1024;
const MAX_OUTPUT = 4 * 1024 * 1024;
let compiled: Promise<WebAssembly.Module> | undefined;

export async function compileVerifiedAnalysis(bytes: Uint8Array): Promise<WebAssembly.Module> {
  if (manifest.abi !== 1 || bytes.byteLength !== manifest.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== manifest.sha256) {
    throw Error("Rust analysis artifact integrity check failed");
  }
  return WebAssembly.compile(Uint8Array.from(bytes).buffer);
}
function loadAnalysisModule() {
  return compiled ??= readFile(path.join(process.cwd(), "server/wasm/api-analysis-v1.wasm"))
    .then(compileVerifiedAnalysis);
}
function checkedSpan(memory: WebAssembly.Memory, ptr: number, len: number): Uint8Array {
  if (!Number.isInteger(ptr) || ptr <= 0 || !Number.isInteger(len) || len <= 0 ||
      ptr + len > memory.buffer.byteLength) throw Error("invalid Rust analysis memory range");
  return new Uint8Array(memory.buffer, ptr, len);
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function stringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(x => typeof x === "string");
}
function stringFields(value: unknown, fields: string[]): value is Record<string, unknown> {
  return object(value) && fields.every(key => typeof value[key] === "string");
}
function validFields(value: unknown): value is Fields {
  if (!stringFields(value, ["meetingTitle", "executiveSummary"]) ||
      !["participants", "keyDecisions", "blockers"].every(k => stringArray(value[k])) ||
      !Array.isArray(value.topics) || !Array.isArray(value.tasks) || !Array.isArray(value.transcript)) return false;
  return Object.keys(value).length === 8 &&
    value.topics.every(t => stringFields(t, ["id","title","startTime","endTime","summary"]) &&
      stringArray(t.keyPoints) && stringArray(t.decisions) &&
      typeof t.colorIndex === "number" && Number.isInteger(t.colorIndex) && t.colorIndex >= 0 && t.colorIndex < 6) &&
    value.tasks.every(t => stringFields(t, ["id","title","description","assignee","dueDate","timestamp"]) &&
      (t.priority === "high" || t.priority === "medium" || t.priority === "low") &&
      t.status === "todo" && (t.topicId === undefined || typeof t.topicId === "string")) &&
    value.transcript.every(t => stringFields(t, ["id","timestamp","speaker","text"]) &&
      (t.topicId === undefined || typeof t.topicId === "string"));
}

// Send only the provider's result fields, never the HTTP request, audio or API key.
function encodeInput(raw: unknown): Uint8Array {
  const projected: Record<string, unknown> = {};
  if (object(raw)) {
    for (const key of ["meetingTitle","executiveSummary","participants","keyDecisions","blockers","topics","tasks","transcript"]) {
      projected[key] = raw[key];
    }
  }
  for (const key of ["topics","tasks","transcript"]) {
    const arr = projected[key];
    if (Array.isArray(arr) && arr.length > 8192) throw Error("too many analysis entries");
  }
  const bytes = new TextEncoder().encode(JSON.stringify(projected));
  if (bytes.length > MAX_INPUT) throw Error("oversized analysis input");
  return bytes;
}

function derive(fields: Fields): MeetingAnalysis {
  const transcript = fields.transcript.map(segment => ({
    id: segment.id,
    timestamp: segment.timestamp,
    seconds: parseTimestampToSeconds(segment.timestamp),
    speaker: segment.speaker,
    text: segment.text,
    topicId: segment.topicId,
  }));
  return {
    ...fields,
    transcript,
    mindMap: buildMindMapTree(fields),
  };
}

export async function resolveMeetingAnalysis(
  raw: unknown,
  engine = process.env.SHOOTNOTE_API_ENGINE,
  load = loadAnalysisModule,
): Promise<{analysis: MeetingAnalysis; engine: "rust" | "typescript"}> {
  if (engine !== "typescript") {
    try {
      const bytes = encodeInput(raw);
      const wasm = (await WebAssembly.instantiate(await load(), {})).exports as unknown as AnalysisExports;
      if (wasm.shootnote_analysis_abi() !== 1) throw Error("invalid Rust analysis ABI");
      checkedSpan(wasm.memory, wasm.shootnote_analysis_prepare(bytes.length), bytes.length).set(bytes);
      const len = wasm.shootnote_analysis_finish();
      if (len > MAX_OUTPUT) throw Error("oversized Rust analysis output");
      const result: unknown = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(
        checkedSpan(wasm.memory, wasm.shootnote_analysis_output(), len)
      ));
      if (!validFields(result)) throw Error("invalid Rust analysis response");
      return {analysis:derive(result),engine:"rust"};
    } catch {
      // Unsupported input or artifact/memory error: keep original behavior.
      // Never log meeting contents.
    }
  }
  return {analysis:normalizeGeminiAnalysis(raw),engine:"typescript"};
}
