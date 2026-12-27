import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ShootNote · สมุดจดดิจิทัลและถอดเสียงประชุม AI",
    short_name: "ShootNote",
    description:
      "สมุดจดดิจิทัลและพื้นที่ทำงานร่วมกัน รองรับ Apple Pencil, PDF, เทมเพลตกระดาษ, เครื่องมือคณิตศาสตร์ และถอดเสียงสรุปประชุมด้วย AI",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F8F7F4",
    theme_color: "#0F766E",
    icons: [
      {
        src: "/icons/paper-v1/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/paper-v1/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/paper-v1/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
