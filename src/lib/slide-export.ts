import {
  isDarkPaperTemplate,
  type CanvasItem,
  type CustomPaperTemplate,
  type NotebookPage,
  type ShootNotebook,
} from "../types/notebook";
import { sanitizeFileName } from "./export-utils";
import { ensureNotebookPages, strokePointsToSvgPath } from "./notebook-crdt";
import { resolvePageDimensions } from "./paper-utils";
import { getShapeSvgPath } from "./shape-svg";
import { getMediaBlob } from "./storage";
import { getRasterDimensions, HIGH_QUALITY_SCALE } from "./export-quality";
import { buildRasterPdf, type RasterPdfPage } from "./raster-pdf";
import { tryRustPdf, wantsRustPdf } from "./rust-pdf";
import { tryHybridPdf } from "./rust-hybrid-pdf";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    if (!para) {
      lines.push("");
      if (lines.length >= maxLines) break;
      continue;
    }
    let current = "";
    for (const ch of para) {
      const candidate = current + ch;
      if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
        if (lines.length >= maxLines) break;
      } else {
        current = candidate;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }
  return lines.slice(0, maxLines);
}

function drawTemplateBackground(
  ctx: CanvasRenderingContext2D,
  tpl: NotebookPage["paperTemplate"],
  width: number,
  height: number
) {
  const dark = isDarkPaperTemplate(tpl);
  ctx.fillStyle = dark ? "#181B20" : tpl === "cream" ? "#FDF8EC" : "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  if (
    tpl === "lined" ||
    tpl === "cream" ||
    tpl === "cornell" ||
    tpl === "dark_lined"
  ) {
    ctx.strokeStyle = dark
      ? "#2A303B"
      : tpl === "cream"
        ? "#EDE2C8"
        : "#E2E8F0";
    ctx.lineWidth = 1;
    for (let y = 36; y < height; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    if (tpl === "lined" || tpl === "dark_lined" || tpl === "cornell") {
      const marginX = tpl === "cornell" ? 239 : 84;
      ctx.strokeStyle = dark ? "#7F1D1D" : "#FCA5A5";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(marginX, 0);
      ctx.lineTo(marginX, height);
      ctx.stroke();
    }
  } else if (tpl === "grid" || tpl === "dark_grid") {
    ctx.strokeStyle = dark ? "#2A303B" : "#E5E7EB";
    ctx.lineWidth = 1;
    for (let x = 28; x < width; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 28; y < height; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (tpl === "dotted" || tpl === "dark_dotted") {
    ctx.fillStyle = dark ? "#3B4252" : "#CBD5E1";
    for (let x = 24; x < width; x += 24) {
      for (let y = 24; y < height; y += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

async function drawItemToContext(
  ctx: CanvasRenderingContext2D,
  item: CanvasItem,
  dark: boolean,
  strict = false
) {
  if (item.type === "image" && item.dataUrl) {
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#E5E7EB";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, item.width, item.height, 12);
    ctx.fill();
    ctx.stroke();

    const img = await loadImage(item.dataUrl);
    if (img) {
      const pad = 6;
      const boxW = Math.max(10, item.width - pad * 2);
      const boxH = Math.max(10, item.height - pad * 2);
      const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = item.x + pad + (boxW - drawW) / 2;
      const dy = item.y + pad + (boxH - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } else if (strict) throw Error("Image unavailable for hybrid PDF");
    return;
  }

  if (item.type === "table" && item.tableData?.rows?.length) {
    const rows = item.tableData.rows;
    const rowCount = rows.length;
    const colCount = Math.max(1, rows[0]?.length || 1);
    const cellW = item.width / colCount;
    const cellH = item.height / rowCount;
    const headerBg = item.tableData.headerBg || "#0F766E";

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, item.width, item.height, 12);
    ctx.clip();

    rows.forEach((row, rIdx) => {
      for (let cIdx = 0; cIdx < colCount; cIdx += 1) {
        const cx = item.x + cIdx * cellW;
        const cy = item.y + rIdx * cellH;
        ctx.fillStyle = rIdx === 0 ? headerBg : rIdx % 2 === 1 ? "#FFFFFF" : "#F8F7F4";
        ctx.fillRect(cx, cy, cellW, cellH);
        ctx.strokeStyle = "#CBD5E1";
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, cy, cellW, cellH);

        const cellText = row[cIdx] || "";
        ctx.fillStyle = rIdx === 0 ? "#FFFFFF" : "#1C1B18";
        ctx.font = `${rIdx === 0 ? 700 : 500} 14px "IBM Plex Sans Thai", sans-serif`;
        const wrapped = wrapLines(ctx, cellText, Math.max(24, cellW - 14), 3);
        wrapped.forEach((ln, li) => {
          ctx.fillText(ln, cx + 8, cy + 20 + li * 18, Math.max(20, cellW - 16));
        });
      }
    });
    ctx.restore();

    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, item.width, item.height, 12);
    ctx.stroke();
    return;
  }

  if (item.type === "file" || item.type === "link" || item.type === "youtube") {
    ctx.fillStyle = item.type === "youtube" ? "#FEF2F2" : "#F8FAFC";
    ctx.strokeStyle = item.type === "youtube" ? "#FECACA" : "#CBD5E1";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, item.width, item.height, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#1C1B18";
    ctx.font = `700 15px "IBM Plex Sans Thai", sans-serif`;
    const label =
      item.type === "youtube"
        ? `▶ YouTube: ${item.title || item.youtubeId || "วิดีโอประกอบ"}`
        : item.type === "file"
          ? `📎 ${item.fileName || item.title || "ไฟล์แนบ"}`
          : `🔗 ${item.title || item.linkUrl || "ลิงก์เอกสาร"}`;
    ctx.fillText(label, item.x + 14, item.y + 30, item.width - 28);

    const sub = item.linkUrl || item.fileUrl || (item.youtubeId ? `https://youtu.be/${item.youtubeId}` : "");
    if (sub) {
      ctx.fillStyle = "#475569";
      ctx.font = `500 12px "IBM Plex Sans Thai", sans-serif`;
      ctx.fillText(sub, item.x + 14, item.y + 54, item.width - 28);
    }
    return;
  }

  if (item.type === "shape") {
    const kind = item.shapeKind || "rounded";
    const d = getShapeSvgPath(kind, item.width, item.height, 3);
    ctx.save();
    ctx.translate(item.x, item.y);
    const p2d = new Path2D(d);
    ctx.fillStyle = item.bgColor || "#EFFAF8";
    ctx.strokeStyle = item.color || "#0F766E";
    ctx.lineWidth = 2;
    ctx.fill(p2d);
    ctx.stroke(p2d);
    ctx.restore();
  } else if (item.type === "sticky" || item.type === "meeting_card") {
    ctx.fillStyle = item.bgColor || "#FEF9C3";
    ctx.strokeStyle = item.color || "#D6D3C9";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, item.width, item.height, 14);
    ctx.fill();
    ctx.stroke();
  }

  if (item.type === "sticker") {
    ctx.font = `${Math.max(36, Math.round(Math.min(item.width, item.height) * 0.55))}px sans-serif`;
    ctx.fillText(item.stickerEmoji || "⭐", item.x + 18, item.y + item.height * 0.65);
    return;
  }

  if (item.title || item.text) {
    ctx.fillStyle =
      item.type === "text" && dark ? "#F3F4F6" : item.color || "#1C1B18";
    const fontSize = item.fontSize || 15;
    ctx.font = `600 ${fontSize}px "IBM Plex Sans Thai", sans-serif`;
    const textBlock = [item.title, item.text].filter(Boolean).join("\n");
    const lines = wrapLines(
      ctx,
      textBlock,
      Math.max(40, item.width - 28),
      Math.max(4, Math.floor((item.height - 20) / (fontSize * 1.4)))
    );
    lines.forEach((ln, idx) => {
      ctx.fillText(
        ln,
        item.x + 14,
        item.y + 28 + idx * Math.round(fontSize * 1.45),
        Math.max(40, item.width - 28)
      );
    });
  }
}

async function resolvePageBackgroundUrl(
  page: NotebookPage,
  customTemplates?: CustomPaperTemplate[]
): Promise<{ src: string; revoke: boolean } | null> {
  if (page.backgroundImageBlobId) {
    try {
      const rec = await getMediaBlob(page.backgroundImageBlobId);
      if (rec?.blob) {
        return { src: URL.createObjectURL(rec.blob), revoke: true };
      }
    } catch {
      // Fallback below
    }
  }
  if (page.backgroundImageDataUrl) {
    return { src: page.backgroundImageDataUrl, revoke: false };
  }
  if (page.customTemplateId && customTemplates) {
    const found = customTemplates.find((t) => t.id === page.customTemplateId);
    if (found?.dataUrl) {
      return { src: found.dataUrl, revoke: false };
    }
  }
  return null;
}

async function renderPageBackground(
  ctx: CanvasRenderingContext2D,
  page: NotebookPage,
  width: number,
  height: number,
  customTemplates?: CustomPaperTemplate[],
  strict = false
): Promise<void> {
  drawTemplateBackground(ctx, page.paperTemplate, width, height);

  const bgAsset = await resolvePageBackgroundUrl(page, customTemplates);
  if (bgAsset) {
    try {
      const bgImg = await loadImage(bgAsset.src);
      if (bgImg) {
        ctx.drawImage(bgImg, 0, 0, width, height);
      } else if (strict) throw Error("Background unavailable for hybrid PDF");
    } finally {
      if (bgAsset.revoke) URL.revokeObjectURL(bgAsset.src);
    }
  } else if (strict && (page.backgroundImageBlobId || page.backgroundImageDataUrl || page.customTemplateId)) {
    throw Error("Missing background for hybrid PDF");
  }

}

function setupRenderCanvas(width: number, height: number, scale: number) {
  const pixels = getRasterDimensions(width, height, scale);
  const canvas = document.createElement("canvas");
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");
  ctx.setTransform(pixels.width / width, 0, 0, pixels.height / height, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}

export async function renderNotebookPageToCanvas(
  notebook: ShootNotebook,
  page: NotebookPage,
  pageIndex: number,
  customTemplates?: CustomPaperTemplate[],
  scale = 1,
  includeInk = true
): Promise<HTMLCanvasElement> {
  const { width, height } = resolvePageDimensions(page);
  const dark = isDarkPaperTemplate(page.paperTemplate);
  const { canvas, ctx } = setupRenderCanvas(width, height, scale);
  try {
  // Wait for Thai fonts before measuring and painting text.
  if (document.fonts) await document.fonts.ready;
  await renderPageBackground(ctx, page, width, height, customTemplates, !includeInk);

  const pageItems = notebook.items
    .filter(
      (i) => !i.deleted && (i.pageId === page.id || (!i.pageId && pageIndex === 0))
    )
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const item of pageItems) {
    await drawItemToContext(ctx, item, dark, !includeInk);
  }

  if (!includeInk) return canvas;
  const pageStrokes = notebook.strokes.filter(
    (st) => !st.deleted && (st.pageId === page.id || (!st.pageId && pageIndex === 0))
  );
  for (const s of pageStrokes) {
    const pathStr = strokePointsToSvgPath(s.points, {
      size: s.size,
      tool: s.tool,
      isStylus: s.isStylus,
    });
    if (!pathStr) continue;
    ctx.save();
    ctx.globalAlpha = s.opacity;
    ctx.fillStyle = s.color;
    ctx.fill(new Path2D(pathStr));
    ctx.restore();
  }

  return canvas;
  } catch (error) {
    canvas.width = 1;
    canvas.height = 1;
    throw error;
  }
}

async function encodePdfPage(canvas: HTMLCanvasElement): Promise<{image: Blob; filter: RasterPdfPage["filter"]}> {
  // Lossless RGB/Deflate preserves fine handwriting and paper grids without JPEG artifacts.
  // Process strips, rather than allocating one full-page RGB buffer.
  const ctx = canvas.getContext("2d");
  if (ctx && typeof CompressionStream !== "undefined") {
    try {
      let y = 0;
      const rgb = new ReadableStream<Uint8Array<ArrayBuffer>>({
        pull(controller) {
          if (y >= canvas.height) {
            controller.close();
            return;
          }
          const rows = Math.min(32, canvas.height - y);
          const rgba = ctx.getImageData(0, y, canvas.width, rows).data;
          const bytes = new Uint8Array(canvas.width * rows * 3);
          for (let src = 0, dst = 0; src < rgba.length; src += 4) {
            bytes[dst++] = rgba[src];
            bytes[dst++] = rgba[src + 1];
            bytes[dst++] = rgba[src + 2];
          }
          y += rows;
          controller.enqueue(bytes);
        },
      });
      const image = await new Response(rgb.pipeThrough(new CompressionStream("deflate"))).blob();
      return { image, filter: "FlateDecode" };
    } catch {
      // Older browsers / memory limits: still use high-resolution, high-quality JPEG.
    }
  }
  const image = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PDF image encoding failed")), "image/jpeg", 0.98)
  );
  return { image, filter: "DCTDecode" };
}

export async function exportNotebookToPdf(
  notebook: ShootNotebook,
  customTemplates?: CustomPaperTemplate[],
  fileName?: string
): Promise<void> {
  const pages = ensureNotebookPages(notebook);
  const name = fileName ?? `${sanitizeFileName(notebook.title)}.pdf`;
  const rust = wantsRustPdf(window.location.search);
  if (rust) {
    const vector = await tryRustPdf(notebook, pages);
    if (vector) {
      document.documentElement.dataset.shootnotePdfEngine = "rust";
      downloadPdf(vector, name);
      return;
    }
    const hybrid = await tryHybridPdf(notebook,pages,async index=>{
      const canvas=await renderNotebookPageToCanvas(notebook,pages[index],index,customTemplates,HIGH_QUALITY_SCALE,false);
      return (_index,width,height,rgb)=>{
        try {
          const ctx=canvas.getContext("2d");
          if(!ctx||canvas.width!==width||canvas.height!==height||rgb.length!==width*height*3)throw Error("Invalid hybrid canvas");
          let dst=0;
          for(let y=0;y<height;y+=32){
            const rgba=ctx.getImageData(0,y,width,Math.min(32,height-y)).data;
            for(let src=0;src<rgba.length;src+=4){
              if(rgba[src+3]!==255)throw Error("Nonopaque hybrid layer");
              rgb[dst++]=rgba[src];rgb[dst++]=rgba[src+1];rgb[dst++]=rgba[src+2];
            }
          }
          if(dst!==rgb.length)throw Error("Incomplete hybrid layer");
        } finally {canvas.width=1;canvas.height=1;}
      };
    });
    if(hybrid){
      document.documentElement.dataset.shootnotePdfEngine="rust-hybrid";
      downloadPdf(hybrid,name);
      return;
    }
  }
  const rendered: RasterPdfPage[] = [];
  for (let i = 0; i < pages.length; i += 1) {
    const { width, height } = resolvePageDimensions(pages[i]);
    const canvas = await renderNotebookPageToCanvas(notebook, pages[i], i, customTemplates, HIGH_QUALITY_SCALE);
    try {
      const encoded = await encodePdfPage(canvas);
      rendered.push({ ...encoded, widthPx: canvas.width, heightPx: canvas.height, logicalWidth: width, logicalHeight: height });
    } finally {
      // Release backing pixels before rendering the next page, particularly on iPad.
      canvas.width = 1;
      canvas.height = 1;
    }
  }
  const blob = buildRasterPdf(rendered);
  document.documentElement.dataset.shootnotePdfEngine = rust ? "raster-fallback" : "raster";
  downloadPdf(blob, name);
}

function downloadPdf(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function toHex6(color?: string, fallback: string = "1C1B18"): string {
  const clean = (color || "").replace("#", "").trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  return fallback;
}

export async function exportNotebookToPptx(
  notebook: ShootNotebook,
  customTemplates?: CustomPaperTemplate[],
  fileName?: string
): Promise<void> {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pptx = new PptxGenJS();

  const pages = ensureNotebookPages(notebook);
  const firstDims = resolvePageDimensions(pages[0]);
  const firstIsLandscape = firstDims.width > firstDims.height;
  const slideW = firstIsLandscape ? 10 : 7.5;
  const slideH = firstIsLandscape ? Number((10 * (firstDims.height / firstDims.width)).toFixed(3)) : Number((7.5 * (firstDims.height / firstDims.width)).toFixed(3));

  pptx.defineLayout({ name: "SHOOTNOTE_DYNAMIC", width: slideW, height: slideH });
  pptx.layout = "SHOOTNOTE_DYNAMIC";

  for (let idx = 0; idx < pages.length; idx += 1) {
    const page = pages[idx];
    const dims = resolvePageDimensions(page);
    const vW = dims.width;
    const vH = dims.height;
    const scaleX = slideW / vW;
    const scaleY = slideH / vH;
    const dark = isDarkPaperTemplate(page.paperTemplate);

    const slide = pptx.addSlide();
    slide.background = {
      color: dark
        ? "181B20"
        : page.paperTemplate === "cream"
          ? "FDF8EC"
          : "FFFFFF",
    };

    // Keep grid/ruled paper and imported PDF backgrounds visible in PowerPoint.
    const { canvas: bgCanvas, ctx: bgCtx } = setupRenderCanvas(vW, vH, HIGH_QUALITY_SCALE);
    try {
      await renderPageBackground(bgCtx, page, vW, vH, customTemplates);
      slide.addImage({ data: bgCanvas.toDataURL("image/png"), x: 0, y: 0, w: slideW, h: slideH });
    } finally {
      bgCanvas.width = 1;
      bgCanvas.height = 1;
    }

    const pageItems = notebook.items
      .filter(
        (i) => !i.deleted && (i.pageId === page.id || (!i.pageId && idx === 0))
      )
      .sort((a, b) => a.zIndex - b.zIndex);

    for (const item of pageItems) {
      const x = Math.max(0, item.x * scaleX);
      const y = Math.max(0, item.y * scaleY);
      const w = Math.max(0.4, item.width * scaleX);
      const h = Math.max(0.3, item.height * scaleY);

      if (item.type === "image" && item.dataUrl) {
        slide.addImage({
          data: item.dataUrl,
          x,
          y,
          w,
          h,
          sizing: { type: "contain", w, h },
        });
      } else if (item.type === "table" && item.tableData?.rows?.length) {
        const headerBg = toHex6(item.tableData.headerBg, "0F766E");
        const tableRows = item.tableData.rows.map((row, rIdx) =>
          row.map((cell) => ({
            text: cell || "",
            options: {
              bold: rIdx === 0,
              color: rIdx === 0 ? "FFFFFF" : "1C1B18",
              fill: {
                color: rIdx === 0 ? headerBg : rIdx % 2 === 1 ? "FFFFFF" : "F8F7F4",
              },
              fontSize: 11,
              border: { color: "CBD5E1", pt: 0.75 },
            },
          }))
        );
        slide.addTable(tableRows, { x, y, w });
      } else if (
        item.type === "file" ||
        item.type === "link" ||
        item.type === "youtube"
      ) {
        const targetUrl =
          item.linkUrl ||
          item.fileUrl ||
          (item.youtubeId ? `https://youtu.be/${item.youtubeId}` : undefined);
        const label =
          item.type === "youtube"
            ? `▶ ${item.title || "YouTube Video"}`
            : item.type === "file"
              ? `📎 ${item.fileName || item.title || "ไฟล์แนบ"}`
              : `🔗 ${item.title || item.linkUrl || "ลิงก์"}`;
        slide.addText(label, {
          x,
          y,
          w,
          h,
          fill: { color: item.type === "youtube" ? "FEF2F2" : "F1F5F9" },
          line: { color: "CBD5E1", pt: 1 },
          color: "0F766E",
          bold: true,
          fontSize: 12,
          valign: "middle",
          hyperlink: targetUrl ? { url: targetUrl } : undefined,
        });
      } else if (item.type === "sticker") {
        slide.addText(
          `${item.stickerEmoji || "⭐"}${item.stickerLabel ? `\n${item.stickerLabel}` : ""}`,
          { x, y, w, h, align: "center", valign: "middle", fontSize: 18 }
        );
      } else {
        const textBlock = [item.title, item.text].filter(Boolean).join("\n");
        const hasFill =
          item.type === "sticky" ||
          item.type === "meeting_card" ||
          item.type === "shape";
        slide.addText(textBlock || " ", {
          x,
          y,
          w,
          h,
          fill: hasFill
            ? { color: toHex6(item.bgColor, "FEF9C3") }
            : undefined,
          line: hasFill ? { color: toHex6(item.color, "D6D3C9"), pt: 1 } : undefined,
          color:
            item.type === "text" && dark
              ? "F3F4F6"
              : toHex6(item.color, "1C1B18"),
          fontSize: Math.max(10, Math.round((item.fontSize || 15) * 0.72)),
          valign: "top",
          margin: 0.1,
        });
      }
    }

    // Overlay transparent ink strokes PNG if page has handwriting
    const pageStrokes = notebook.strokes.filter(
      (st) => !st.deleted && (st.pageId === page.id || (!st.pageId && idx === 0))
    );
    if (pageStrokes.length > 0) {
      const { canvas: inkCanvas, ctx: ictx } = setupRenderCanvas(vW, vH, HIGH_QUALITY_SCALE);
      if (ictx) {
        for (const s of pageStrokes) {
          const pathStr = strokePointsToSvgPath(s.points, {
            size: s.size,
            tool: s.tool,
            isStylus: s.isStylus,
          });
          if (!pathStr) continue;
          ictx.save();
          ictx.globalAlpha = s.opacity;
          ictx.fillStyle = s.color;
          ictx.fill(new Path2D(pathStr));
          ictx.restore();
        }
        slide.addImage({
          data: inkCanvas.toDataURL("image/png"),
          x: 0,
          y: 0,
          w: slideW,
          h: slideH,
        });
      }
      inkCanvas.width = 1;
      inkCanvas.height = 1;
    }
  }

  await pptx.writeFile({
    fileName: fileName ?? `${sanitizeFileName(notebook.title)}.pptx`,
  });
}
