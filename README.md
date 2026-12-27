# ShootNote

<img src="public/icons/icon-192.png" alt="" width="76" height="76" />

**สมุดจดดิจิทัล · พื้นที่ทำงานร่วมกัน · ถอดเสียงประชุม AI**

[เปิดใช้งาน ShootNote](https://jodprachum-ai.vercel.app) · [การตั้งค่าคลาวด์](CLOUD_SETUP.md) · [แผน Rust](docs/RUST_MIGRATION.md) · [ประวัติการพัฒนา](https://github.com/nutfull123/jodprachum-ai/commits/main/)

เวอร์ชันปัจจุบันในซอร์สโค้ด: **v3.4.0**

ShootNote เป็นเว็บแอปและ Progressive Web App (PWA) สำหรับจดโน้ต เรียน ทำงานวิจัย ประชุม และทำงานร่วมกัน รองรับคอมพิวเตอร์ มือถือ และ iPad พร้อม Apple Pencil

## ฟีเจอร์

### สมุดจดและเอกสาร
- คลังสมุดจดหลายหน้า โฟลเดอร์ และ ShortNote พร้อมบันทึกในเครื่องผ่าน IndexedDB
- ปากกา ไฮไลต์ Apple Pencil / โหมดใช้นิ้วเลื่อน และยางลบทั้งเส้นหรือเฉพาะส่วน
- กระดาษหลายลาย หลายขนาด ทั้งแนวตั้งและแนวนอน พร้อมเทมเพลตที่สร้างเองได้
- นำเข้า PDF เพื่อเขียนทับ ส่งออก PDF, PNG, PowerPoint และไฟล์สำรอง `.shootnote.json` พร้อมตั้งชื่อไฟล์/สมุดก่อนนำเข้าหรือส่งออก
- ส่งออกความละเอียดสูง (สูงสุด 2.5× โดยจำกัดขนาดเพื่อใช้งานบนมือถือ) และ PDF แบบ lossless ในเบราว์เซอร์ที่รองรับ; PDF ที่นำเข้าใหม่เป็น PNG ความละเอียดสูง
- โพสต์อิท สติกเกอร์ ตาราง 16 รูปทรง แนบรูป เสียง วิดีโอ และลิงก์
- เครื่องคิดเลขวิทยาศาสตร์และแก้สมการ รวมถึงการแนบภาพสมการ (การอ่านภาพด้วย AI ต้องตั้งค่า Gemini)

### ทำงานร่วมกัน
- สร้างห้องแชร์ด้วยรหัส `SN-XXXXXX` และลิงก์ `?room=...`
- ซิงก์แบบเรียลไทม์ผ่าน MQTT over WebSocket และ BroadcastChannel
- รองรับการรวมสมุดที่แก้ไขแบบออฟไลน์ และการบันทึกสถานะห้องผ่าน Upstash Redis เมื่อตั้งค่า
- อัปโหลดไฟล์แนบผ่าน Vercel Blob เมื่อตั้งค่า (ไฟล์แบบ public)

### ถอดเสียงและสรุปประชุม
- อัดเสียงหรืออัปโหลดไฟล์เสียงเพื่อถอดเสียงและวิเคราะห์ด้วย Google Gemini
- สรุปหัวข้อ รายการงาน Checklist / Kanban, Mind Map และบทถอดเสียง
- ส่งสรุปจากการประชุมเข้าสมุดเพื่อจดเพิ่มเติมได้

## เริ่มใช้งานในเครื่อง

แนะนำ Node.js 24 และ npm

```bash
npm ci
cp .env.example .env.local
npm run dev
```

เปิด http://localhost:3000 จากเบราว์เซอร์

ตั้งค่าเฉพาะบริการที่ต้องการใน `.env.local` ตามตัวอย่าง `.env.example` ไม่ต้องใส่ API key เพื่อใช้สมุดจดทั่วไป แต่การวิเคราะห์ด้วย Gemini ต้องมี API key ที่ใช้งานได้ (ตั้งที่เซิร์ฟเวอร์หรือกรอกในหน้าเว็บ)

## Deploy บน Vercel

1. เชื่อม GitHub Repository `nutfull123/jodprachum-ai` ใน Vercel เลือก Next.js
2. ตั้ง Environment Variables ตามฟีเจอร์ที่ต้องการ
3. Deploy แล้วเปิด URL ที่ Vercel สร้างให้

| ตัวแปร | การใช้งาน |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key กลาง |
| `ACCESS_PASSCODE` | จำกัดการใช้ Gemini key กลาง |
| `GEMINI_MODEL` | กำหนดโมเดล Gemini (ไม่บังคับ) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | บันทึกสถานะห้องบนคลาวด์ (รองรับชื่อ KV เดิม) |
| `BLOB_READ_WRITE_TOKEN` | เปิดใช้การอัปโหลดไฟล์คลาวด์ |

## เทคโนโลยี

Next.js 15 · React 19 · TypeScript · Tailwind CSS · perfect-freehand · PDF.js · PptxGenJS · IndexedDB · MQTT-WSS · Google Gemini

## ตรวจสอบและทดสอบ

```bash
npm run lint
npm test
npm run build
```

## ข้อควรทราบ

- ควรส่งออกไฟล์สำรองก่อนล้างข้อมูลเบราว์เซอร์หรือย้ายอุปกรณ์
- ห้องแชร์ใช้ broker สาธารณะ และไฟล์ Blob ถูกอัปโหลดแบบ public ในโค้ดปัจจุบัน จึงไม่เหมาะกับเอกสารลับหรือข้อมูลส่วนบุคคลที่ละเอียดอ่อน
- ค่าบริการ โควต้า และความพร้อมใช้งานของ Gemini, Redis, Blob และ broker ขึ้นอยู่กับผู้ให้บริการ ไม่รับประกันว่าใช้ฟรีหรือออนไลน์ตลอดเวลา
- ชื่อ Repository และ URL เดิมยังคงไว้เพื่อความเข้ากันได้กับ deployment และลิงก์เดิม
