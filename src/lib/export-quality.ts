// Bound raster memory for mobile/iPad while drawing all content at a higher resolution.
export const HIGH_QUALITY_SCALE = 2.5;
export const MAX_RASTER_EDGE = 4096;
export const MAX_RASTER_PIXELS = 10_000_000;

export function getRasterScale(width: number, height: number, desiredScale = HIGH_QUALITY_SCALE): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 ||
      !Number.isFinite(desiredScale) || desiredScale <= 0) {
    throw new Error("Invalid raster dimensions");
  }
  return Math.min(desiredScale, MAX_RASTER_EDGE / Math.max(width, height), Math.sqrt(MAX_RASTER_PIXELS / (width * height)));
}

export function getRasterDimensions(width: number, height: number, desiredScale = HIGH_QUALITY_SCALE) {
  const scale = getRasterScale(width, height, desiredScale);
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}
