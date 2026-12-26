import type { StrokePoint } from "../types/notebook.ts";

export function normalizePointerPressure(isStylus: boolean, pressure: number): number {
  return isStylus && Number.isFinite(pressure) && pressure > 0 ? pressure : 0.5;
}

/** Preserve the existing 1.2 logical-unit minimum movement between samples. */
export function shouldAppendStrokePoint(last: StrokePoint | undefined, x: number, y: number): boolean {
  if (!last) return true;
  const dx = x - last[0];
  const dy = y - last[1];
  return !(dx * dx + dy * dy < 1.44);
}

export function getInkRenderOptions(size: number, tool: "pen" | "highlighter", isStylus: boolean) {
  const isHighlighter = tool === "highlighter";
  return {
    size,
    thinning: isHighlighter ? 0.1 : 0.55,
    smoothing: 0.55,
    streamline: 0.45,
    simulatePressure: !isStylus && !isHighlighter,
  };
}
