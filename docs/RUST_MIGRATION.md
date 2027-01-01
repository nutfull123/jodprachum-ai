# แผนย้าย ShootNote ไป Rust

เป้าหมายคือให้สมุดจดและระบบส่งออกมีแกนประมวลผลที่ทดสอบแยกได้ รองรับ iPad, offline-first และสมุดเดิม โดยไม่รื้อ UI และระบบจัดเก็บพร้อมกัน

## สถานะการย้าย Backend

- Stage 08A: สัญญาข้อมูล public config ฝั่ง Rust และ parity กับ TypeScript (PR #38)
- Stage 08B: [HTTP API ทดลองในเครื่องด้วย Axum](rust-stage-08b.md); ยังไม่เปลี่ยน API บน production และพัก Login/Cloud Sync ไว้
- Stage 08C: [API เวอร์ชันแอป Rust และ release metadata ร่วมกับ Next.js](rust-stage-08c.md); ยังไม่สลับ production ไป Rust
- Stage 08D1: [Rust/WASM server-side version route](rust-stage-08d1.md); คง Next.js เป็น HTTP adapter และ TypeScript fallback, ยังไม่ย้าย config/AI/cloud
- Stage 08D2: [Rust/WASM server-side config route](rust-stage-08d2.md); ส่งเฉพาะรหัสสถานะเข้า Rust, คง TypeScript fallback และพัก Login/Cloud Sync

- Stage 08D3A: [native Rust math recognition result projection](rust-stage-08d3a.md); production ยังใช้ TypeScript, ห้ามส่งข้อมูล/คีย์ไปบริการ AI ในการทดสอบ; WASM integration เป็นขั้นถัดไป

- Stage 08D3B: [server-side Rust/WASM math recognition response](rust-stage-08d3b.md); HTTP/AI provider calls ยังใช้ TypeScript และรองรับ fallback โดยไม่เปลี่ยน Login/Cloud

- Stage 08D4A: [native Rust meeting analysis fields](rust-stage-08d4a.md); production ยังใช้ TypeScript, เวลาวินาทีและ mind map ยังไม่ย้าย

- Stage 08D4B: [Rust/WASM meeting result projection in the live API](rust-stage-08d4b.md); SSE และการคำนวณวินาที/Mind Map ใช้ TypeScript, เก็บ fallback

## สถาปัตยกรรมเป้าหมาย

- **`shootnote-core` (Rust)**: domain model ของสมุด หน้า เส้นปากกา รูปทรง การลบ การจัดลำดับ และฟังก์ชัน merge ที่ตรวจสอบแบบ deterministic
- **`shootnote-wasm` (Rust + wasm-bindgen)**: เชื่อม core เข้ากับเว็บ และทำงานหนักใน Web Worker ตามความเหมาะสม
- **`shootnote-render` (Rust)**: วางแผน export เป็น vector PDF สำหรับเส้นปากกา รูปทรงและลายกระดาษ รวมถึงรักษาหน้า PDF ต้นฉบับเท่าที่ทำได้; แยกการฝังฟอนต์และการจัดวางภาษาไทย
- **`shootnote-api` (Rust + Axum)**: API, การตรวจสอบสิทธิ์ห้องและไฟล์, WebSocket, Gemini ผ่านเซิร์ฟเวอร์; เลือก hosting ที่รองรับข้อกำหนดด้าน WebSocket และไฟล์
- **Frontend**: เก็บ React/Next.js ชั่วคราวสำหรับ UI, Pointer Events, Apple Pencil, PWA และ IndexedDB; หากต้องการ Rust ทั้ง codebase ให้ทดลอง Leptos แยกต่างหากก่อนตัดสินใจ
- **Storage**: คงชื่อ IndexedDB และรูปแบบไฟล์สำรองเดิมผ่าน migration adapter; บันทึกในเครื่องก่อนแล้วจึง sync; บน server ใช้ storage ที่มีการตรวจสิทธิ์แทน broker/Blob สาธารณะ

## ขั้นตอนและเงื่อนไขก่อนเปิดใช้

1. สร้าง Cargo workspace ใน branch ทดลองและกำหนดสัญญาข้อมูลร่วมกับ TypeScript; เพิ่ม fixtures จากสมุดหลายหน้า, รูป, PDF และการลบ
2. ย้าย pure functions ได้แก่ geometry, stroke path, hit testing, eraser และ merge ทีละส่วน; เปรียบเทียบผลกับโค้ดเดิม ก่อนเปลี่ยนเส้นทางจริง
3. สร้าง vector PDF prototype และทดสอบเส้นที่แรงกดต่างกัน, opacity, ขนาดกระดาษ, ฟอนต์ไทย, ภาพแนบและ PDF ต้นฉบับ; ตรวจสอบไฟล์บน iPad
4. ย้าย cloud API/sync ไป Rust พร้อม authentication, room authorization, offline/conflict tests และสำรองข้อมูล; อย่าเปลี่ยน namespace หรือ schema ของข้อมูลเดิมโดยไม่มี migration
5. ประเมิน Rust frontend (Leptos) ด้วย prototype ทดสอบ Apple Pencil, pinch zoom, PWA/iPad Safari และโฟลเดอร์สมุด; ย้ายทีละหน้าถ้าผ่านเกณฑ์
6. เปิดใช้แบบ opt-in, มีทางกลับไปใช้ engine เดิม และวัดเวลาในการ export, ขนาดไฟล์, peak memory, latency การเขียน และความถูกต้องของการ sync ก่อน cutover

Rust ไม่รับประกันความคมชัดหรือความเร็วเอง: ต้องเลือก vector export, รักษาทรัพยากรต้นฉบับ, จัดการ memory และวัดผลบน iPad จริง การเขียนเว็บยังต้องเชื่อม Browser API ผ่าน WebAssembly/JavaScript และความสามารถของระบบปฏิบัติการ
