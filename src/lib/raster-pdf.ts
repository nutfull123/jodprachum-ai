export interface RasterPdfPage {
  image: Blob;
  filter: "FlateDecode" | "DCTDecode";
  widthPx: number;
  heightPx: number;
  logicalWidth: number;
  logicalHeight: number;
}

// Pixel resolution must not change the physical MediaBox size.
export function buildRasterPdf(pages: RasterPdfPage[]): Blob {
  const encoder = new TextEncoder();
  const parts: BlobPart[] = [];
  const offsets: number[] = [0];
  let offset = 0;
  const str = (value: string) => {
    const bytes = encoder.encode(value);
    parts.push(bytes);
    offset += bytes.byteLength;
  };
  const start = (n: number) => {
    offsets[n] = offset;
    str(`${n} 0 obj\n`);
  };
  str("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");
  start(1);
  str("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  start(2);
  str(`<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`);
  pages.forEach((page, index) => {
    const pageObj = 3 + index * 3;
    const contentObj = pageObj + 1;
    const imgObj = pageObj + 2;
    const wPt = Number((page.logicalWidth * 0.75).toFixed(2));
    const hPt = Number((page.logicalHeight * 0.75).toFixed(2));
    start(pageObj);
    str(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`);
    const cmds = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;
    start(contentObj);
    str(`<< /Length ${cmds.length} >>\nstream\n${cmds}endstream\nendobj\n`);
    start(imgObj);
    str(`<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${page.filter} /Length ${page.image.size} >>\nstream\n`);
    parts.push(page.image);
    offset += page.image.size;
    str("\nendstream\nendobj\n");
  });
  const xref = offset;
  const count = 2 + pages.length * 3;
  str(`xref\n0 ${count + 1}\n0000000000 65535 f \n`);
  for (let n = 1; n <= count; n++) str(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  str(`trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}
