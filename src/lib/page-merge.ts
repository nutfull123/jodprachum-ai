import type { NotebookPage } from "../types/notebook.ts";

export function comparePages(a: NotebookPage, b: NotebookPage): number {
  return (
    a.order - b.order ||
    a.updatedAt - b.updatedAt ||
    a.id.localeCompare(b.id)
  );
}

export function mergePagesLWW(
  localPages: NotebookPage[],
  remotePages: NotebookPage[]
): NotebookPage[] {
  const map = new Map<string, NotebookPage>();
  for (const p of localPages) {
    map.set(p.id, p);
  }
  for (const p of remotePages) {
    const existing = map.get(p.id);
    if (!existing) {
      map.set(p.id, p);
    } else {
      const winner = p.updatedAt >= existing.updatedAt ? p : existing;
      const sameGeometry =
        (existing.orientation ?? "portrait") === (p.orientation ?? "portrait") &&
        (existing.paperSize ?? "goodnotes_standard") ===
          (p.paperSize ?? "goodnotes_standard");
      map.set(p.id, {
        ...winner,
        pageWidth: winner.pageWidth ?? existing.pageWidth,
        pageHeight: sameGeometry
          ? Math.max(existing.pageHeight || 1600, p.pageHeight || 1600)
          : winner.pageHeight || 1600,
        paperSize: winner.paperSize ?? existing.paperSize,
        orientation: winner.orientation ?? existing.orientation,
        customTemplateId: winner.customTemplateId ?? existing.customTemplateId,
        backgroundImageDataUrl:
          winner.backgroundImageDataUrl ?? existing.backgroundImageDataUrl,
        backgroundImageBlobId:
          winner.backgroundImageBlobId ?? existing.backgroundImageBlobId,
      });
    }
  }
  return Array.from(map.values()).sort(comparePages);
}
