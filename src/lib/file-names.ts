export type ExportExtension = ".pdf" | ".png" | ".pptx" | ".shootnote.json" | ".csv" | ".md";

export function stripFileExtension(value: string, extension: string): string {
  const clean = value.trim();
  const suffix = clean.toLowerCase().endsWith(extension.toLowerCase())
    ? extension
    : extension === ".shootnote.json" && clean.toLowerCase().endsWith(".json")
      ? ".json"
      : "";
  return (suffix ? clean.slice(0, -suffix.length) : clean).trim();
}

export function normalizeImportTitle(value: string, extension?: string): string {
  const title = extension ? stripFileExtension(value, extension) : value.trim();
  return Array.from(title).slice(0, 120).join("").trim();
}

export function buildExportFileName(value: string, extension: ExportExtension): string {
  let base = stripFileExtension(value, extension)
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "-")
    .replace(/^[.\s]+|[.\s]+$/g, "");
  base = Array.from(base).slice(0, 100).join("").replace(/[.\s]+$/g, "");
  if (!base || !/[^-\s.]/u.test(base)) return "";
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) base = "_" + base;
  return base + extension;
}
