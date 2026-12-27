import type { NotebookPage, ShootNotebook, StrokePoint } from "../types/notebook.ts";
import { resolvePageDimensions } from "./paper-utils.ts";

const PAPERS = ["blank", "lined", "grid", "dotted", "cream", "cornell", "dark_lined", "dark_grid", "dark_dotted"];
type VectorStroke = { size: number; tool: number; stylus: number; rgb: number; alpha: number; points: StrokePoint[] };
export type VectorPage = { width: number; height: number; paper: number; strokes: VectorStroke[] };

/** Conservatively use the vector engine only where no content can be lost. */
export function planVectorPdf(notebook: ShootNotebook, pages: NotebookPage[]): VectorPage[] | null {
  return planPdf(notebook,pages,false)?.map(({width,height,paper,strokes})=>({width,height,paper,strokes})) ?? null;
}

export type HybridPage = VectorPage & { layer: boolean };
export function planHybridPdf(notebook: ShootNotebook, pages: NotebookPage[]): HybridPage[] | null {
  const plan = planPdf(notebook,pages,true);
  return plan?.some(p=>p.layer) ? plan : null;
}

function planPdf(notebook: ShootNotebook, pages: NotebookPage[], hybrid: boolean): HybridPage[] | null {
  if (!pages.length || pages.length > 64 || notebook.quickBody ||
      !Array.isArray(notebook.items) || !Array.isArray(notebook.strokes) ||
      (!hybrid && (notebook.items.some(item => !item.deleted) ||
      pages.some(page => page.customTemplateId || page.backgroundImageDataUrl ||
        page.backgroundImageBlobId || page.paperSize === "pdf_custom")))) return null;
  const result: HybridPage[] = [];
  let totalPoints = 0, totalStrokes = 0, totalDots = 0;
  const ids = new Set(pages.map(page => page.id));
  if (ids.size !== pages.length || notebook.strokes.some(s => !s.deleted && s.pageId && !ids.has(s.pageId))) return null;
  if (hybrid && notebook.items.some(item=>!item.deleted && ((item.pageId && !ids.has(item.pageId)) ||
    !["text","sticky","sticker","shape","image","meeting_card","file","link","youtube","table"].includes(item.type) ||
    (item.type === "image" && !item.dataUrl)))) return null;
  for (const [idx, page] of pages.entries()) {
    const {width, height} = resolvePageDimensions(page);
    const layer = hybrid && Boolean(page.customTemplateId || page.backgroundImageDataUrl || page.backgroundImageBlobId ||
      page.paperSize === "pdf_custom" || notebook.items.some(item=>!item.deleted && (item.pageId ? item.pageId === page.id : idx === 0)));
    const paper = layer ? 0 : PAPERS.indexOf(page.paperTemplate);
    if (paper === -1 || !Number.isFinite(width) || !Number.isFinite(height) ||
        width < 1 || height < 1 || width > 4000 || height > 4000) return null;
    if (paper === 3 || paper === 8) totalDots += (Math.ceil(width / 24) - 1) * (Math.ceil(height / 24) - 1);
    if (totalDots > 50_000) return null;
    const strokes: VectorStroke[] = [];
    for (const s of notebook.strokes) {
      if (s.deleted || (s.pageId ? s.pageId !== page.id : idx !== 0)) continue;
      const alpha = Math.round(s.opacity * 1000);
      if (!/^#[0-9a-f]{6}$/i.test(s.color) || !Number.isFinite(s.opacity) ||
          s.opacity < 0 || s.opacity > 1 || Math.abs(s.opacity - alpha / 1000) > 1e-9 ||
          (s.tool !== "pen" && s.tool !== "highlighter") || typeof s.isStylus !== "boolean" ||
          !Number.isFinite(s.size) || s.size < 0.01 || s.size > 5000 ||
          !Array.isArray(s.points) || s.points.some(p => !Array.isArray(p) ||
            p.length < 2 || p.length > 3 || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) ||
            Math.abs(p[0]) > 1e7 || Math.abs(p[1]) > 1e7 ||
            (p[2] !== undefined && (!Number.isFinite(p[2]) || Math.abs(p[2]) > 1000)))) return null;
      totalPoints += s.points.length;
      totalStrokes++;
      if (totalPoints > 20_000 || totalStrokes > 10_000) return null;
      strokes.push({size:s.size, tool:s.tool === "pen" ? 0 : 1, stylus:s.isStylus ? 1 : 0,
        rgb:parseInt(s.color.slice(1),16), alpha, points:s.points});
    }
    result.push({width,height,paper,strokes,layer});
  }
  return result;
}

type Api = {
  shootnote_pdf_abi_version(): number;
  shootnote_pdf_begin(): void;
  shootnote_pdf_page(w:number,h:number,p:number): number;
  shootnote_pdf_stroke(size:number,tool:number,stylus:number,rgb:number,alpha:number): number;
  shootnote_pdf_point(x:number,y:number,pressure:number,has:number): number;
  shootnote_pdf_end_stroke(): number;
  shootnote_pdf_render(): number;
  shootnote_pdf_len(): number;
  shootnote_pdf_byte(i:number): number;
};

export async function renderVectorPdf(bytes: ArrayBuffer, pages: VectorPage[]): Promise<Uint8Array<ArrayBuffer>> {
  const {instance} = await WebAssembly.instantiate(bytes,{});
  const api = instance.exports as unknown as Api;
  if (api.shootnote_pdf_abi_version?.() !== 1 ||
      [api.shootnote_pdf_begin,api.shootnote_pdf_page,api.shootnote_pdf_stroke,api.shootnote_pdf_point,
        api.shootnote_pdf_end_stroke,api.shootnote_pdf_render,api.shootnote_pdf_len,api.shootnote_pdf_byte]
        .some(fn=>typeof fn !== "function")) throw Error("Unsupported PDF ABI");
  const check = (result: number) => { if (result !== 1) throw Error("Vector PDF rejected"); };
  api.shootnote_pdf_begin();
  try {
    for (const p of pages) {
      check(api.shootnote_pdf_page(p.width,p.height,p.paper));
      for (const s of p.strokes) {
        check(api.shootnote_pdf_stroke(s.size,s.tool,s.stylus,s.rgb,s.alpha));
        for (const [x,y,pressure] of s.points) check(api.shootnote_pdf_point(x,y,pressure ?? 0,pressure === undefined ? 0 : 1));
        check(api.shootnote_pdf_end_stroke());
      }
    }
    check(api.shootnote_pdf_render());
    const len = api.shootnote_pdf_len();
    if (len < 100 || len > 25_000_000) throw Error("Invalid PDF size");
    const pdf = new Uint8Array(len);
    for (let i=0;i<len;i++) {
      const b=api.shootnote_pdf_byte(i);
      if (b<0||b>255) throw Error("Invalid PDF byte");
      pdf[i]=b;
    }
    if (new TextDecoder().decode(pdf.subarray(0,8)) !== "%PDF-1.4") throw Error("Invalid PDF signature");
    return pdf;
  } finally {
    api.shootnote_pdf_begin();
  }
}

export function wantsRustPdf(search: string): boolean {
  return new URLSearchParams(search).get("pdf-engine") === "rust";
}

export async function tryRustPdf(notebook: ShootNotebook, pages: NotebookPage[]): Promise<Blob | null> {
  try {
    const plan = planVectorPdf(notebook,pages);
    if (!plan) return null;
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),5000);
    let artifact;
    try {
      const response = await fetch("/wasm/pdf-v1.json",{cache:"force-cache",signal:controller.signal});
      if (!response.ok) return null;
      artifact = await response.json();
    } finally {
      clearTimeout(timer);
    }
    if (artifact.abiVersion !== 1 || typeof artifact.base64 !== "string" ||
        artifact.base64.length > 2_000_000 || !/^[0-9a-f]{64}$/.test(artifact.sha256)) return null;
    const bytes = Uint8Array.from(atob(artifact.base64), c=>c.charCodeAt(0));
    const hash=await crypto.subtle.digest("SHA-256",bytes.buffer);
    const actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
    if (actual !== artifact.sha256) return null;
    return new Blob([await renderVectorPdf(bytes.buffer,plan)],{type:"application/pdf"});
  } catch {
    return null;
  }
}
