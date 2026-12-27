# ShootNote: development gate สำหรับทุกระบบ Rust

## คำสั่งพัฒนาต่อ (Prompt Master)

> พัฒนา ShootNote ไป Rust ทีละระบบจาก GitHub main ล่าสุด โดยเริ่มใน branch ทดลองตาม roadmap และรักษาข้อมูลสมุดเก่า รูปแบบไฟล์สำรอง และพฤติกรรมบนเว็บ/iPad เดิมไว้
>
> ก่อนลงมือระบุขอบเขตระบบย่อยและเกณฑ์ตรวจรับที่ตรวจซ้ำได้ อ่าน source ปัจจุบันและเพิ่ม fixtures ที่ครอบคลุมกรณีปกติ ขอบเขต ความเข้ากันได้ และ failure modes ใช้ Rust unit tests, parity tests กับ TypeScript, formatter, Clippy และ build/CI ตามขอบเขต
>
> ตรวจผลจากคำสั่งจริงหรือ GitHub Actions ของ commit นั้นเท่านั้น แยกผล written / inspected / executed / passed / blocked. ถ้าขาด compiler, access, runner, dependency หรือผลทดสอบไม่ผ่าน ให้บันทึก blocker และหยุดขั้นที่ต้องพึ่งผลนั้น ห้ามข้ามไปขั้นถัดไปหรือ merge เข้า main โดยถือว่าการตรวจโค้ดคือการทดสอบผ่าน
>
> เมื่อทุก gate ของระบบย่อยผ่าน ให้ตรวจว่าระบบเดิมไม่เสียหาย เก็บ baseline, fixture, commit และผลทดสอบไว้ พร้อมแจ้งข้อจำกัด ก่อนเริ่มระบบย่อยถัดไป การเชื่อม engine เข้า production ต้องผ่าน WASM/browser/iPad tests แยกต่างหากและมี fallback; ห้ามเปลี่ยน schema หรือ storage keys โดยไม่มี migration ที่ทดสอบและย้อนกลับได้.

## เกณฑ์รับงาน

| ID | เกณฑ์ | หลักฐาน |
| --- | --- | --- |
| R1 | หนึ่งระบบย่อยต่อขั้น | ขอบเขตและ isolated branch |
| R2 | พฤติกรรมเดิมต้องเท่ากัน | shared fixtures ฝั่ง TS และ Rust |
| R3 | Rust ต้อง compile และทดสอบจริง | `cargo fmt`, `cargo clippy`, `cargo test` exit 0 |
| R4 | ไม่ขึ้น main/เปิดใช้ก่อนผ่าน | ตรวจ commit + branch; browser/WASM gates ก่อนเปิดจริง |
| R5 | ห้ามสร้างผลผ่านปลอม | logs และผล CI ของ SHA จริง |
| R6 | ไม่ทำข้อมูลเดิมหาย | schema/storage keys ไม่เปลี่ยน; migration tests เมื่อจำเป็น |

## ลำดับงาน

1. Stage 01 — Paper Geometry: A4/A5/A3/B5/Letter/สไลด์/ขนาด PDF แบบกำหนดเอง, orientation และ legacy fallback.
2. Stage 02 — Stroke geometry, hit testing และ pressure points.
3. Stage 03 — Partial eraser และ merge/undo; ทดสอบ fragments และ tombstones.
4. Stage 04 — WASM adapter และการเลือก engine แบบ opt-in.
5. Stage 05 — Vector PDF; ฟอนต์ไทยและภาพพื้นหลังต้นฉบับ.
6. Stage 06 — Offline sync, cloud API/auth.
7. Stage 07 — Frontend Rust prototype และ migration ทีละหน้าหลังผ่าน iPad tests.

### Stage 01 test oracle / stop conditions

- 22 shared cases: `tests/fixtures/paper-geometry.tsv` ต้องตรงทั้ง width, height, orientation, paper size ทุกแถวใน TS และ Rust
- กรณี legacy slide ต้องได้ 1280 × 720 แม้ไม่มี paper size; explicit orientation ต้องไม่ถูกกลับเอง
- ค่าที่ไม่จำกัด (NaN/Infinity) ใน Rust ต้อง fallback ไม่ส่งต่อไป renderer
- ถ้า TypeScript ผ่านแต่ Rust ยังไม่ได้ run ถือว่า **Blocked** ไม่ใช่ Passed
- หาก CI ผ่านเฉพาะ branch นี้ ก็ยังไม่ถือว่า WASM หรือ iPad ผ่านเพราะยังไม่มี integration
- ขั้นนี้เพิ่ม core ทดลองเท่านั้น ไม่เปลี่ยน production rendering, IndexedDB หรือ release version

### คำสั่งทดสอบ

```bash
node --experimental-strip-types --test tests/paper-geometry-parity.test.ts
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
```

## บันทึก Stage 01 และขอบเขต Stage 02A

- Stage 01 PASS (commit 669d125800b04cfbb1ef5418b601f825048c7abf; [CI run 51969537131](https://github.com/nutfull123/jodprachum-ai/actions/runs/51969537131)): TypeScript 22/22, Rust fmt, Clippy และ cargo test ทั้ง unit และ 22 fixture cases ผ่านหลังแก้ rustfmt รอบแรก; Vercel preview ผ่าน. Merge PR #1 แล้ว. Production core ยังเป็น TypeScript.
- Stage 02A: Hit testing เท่านั้น (ส่วนหนึ่งของ Stage 02) — 20 shared fixture cases, invalid coordinates Rust unit test, รัน Stage 01 ซ้ำใน CI เพื่อป้องกัน regression. ห้ามถือว่าแรงกด/การสร้าง stroke path หรือ WASM integration เสร็จจากผล hit-testing นี้.

## Stage 02B: Pen input and pressure policy

- Stage 02A PASS (3c0acf0fb1bbeb9c42a86b9dc7067296e62f1488; [CI run 51969892983](https://github.com/nutfull123/jodprachum-ai/actions/runs/51969892983)): TypeScript 42/42, Rust fmt/Clippy/cargo test and Vercel preview passed; PR #2 merged.
- Stage 02B acceptance: 30 new shared cases (12 pressure, 12 sample spacing, 6 renderer options); TypeScript tests compare extracted helpers to the expressions in the previous UI. Rust boundary safety tests reject nonfinite coordinates. Existing 42 cases must still pass.
- Refactor only the TypeScript input policy and perfect-freehand options using equivalent helpers. The web still renders via perfect-freehand. The Rust outline/path engine and actual Apple Pencil/WASM integration remain separate. Preserve stored stroke points and existing IDs.

## Stage 02C: Vector outline path serialization

- Stage 02B PASS (b57b3fdc75383775c44dcde27dfd8cf7886eb7d1; [CI run 51970551698](https://github.com/nutfull123/jodprachum-ai/actions/runs/51970551698)): 72/72 TypeScript cases, Rust fmt/Clippy/cargo test and Vercel preview passed. PR #3 merged.
- Stage 02C: serialize existing outline points into matching closed SVG quadratic path commands M/Q/Z, including single-dot, duplicates, negative zero, decimal midpoint and rounding. 15 shared fixtures generated from the original TypeScript function; Rust rejects nonfinite or unsupported coordinate magnitude. All previous 72 cases must still pass. This does not port the perfect-freehand outline algorithm or enable WASM yet.

- Stage 02C PASS (9e5fd22e826a703f9da2e1878002166c7e711930; [CI run 51971028794](https://github.com/nutfull123/jodprachum-ai/actions/runs/51971028794)): 87/87 shared fixtures, Rust fmt/Clippy/cargo test and Vercel preview passed. PR #4 merged; main deployment passed.

## Stage 02D: stroke centerline preprocessing

- Port the adjusted point, pressure, distance, direction and running-length calculation, not the outline generator. Keep production TypeScript unchanged.
- 18 new inputs must be compared to the actual locked perfect-freehand 1.2.3 package in CI (absolute tolerance 1e-9 for each number; exact output length). CI fails if reference output is missing. Include dots, two-point interpolation, duplicates, minimum size, complete stroke and negative/default pressure. Invalid inputs return an error rather than propagating NaN.
- Generate oracle via `npm ci --ignore-scripts --no-audit --no-fund` then `node tests/generate-centerline-reference.mjs /tmp/centerline.tsv`; run `SHOOTNOTE_CENTERLINE_FIXTURES=/tmp/centerline.tsv cargo test --workspace --locked`. The existing 87 reference cases must still pass. Browser remains unchanged.

- Stage 02D PASS (7d64f932c60d13ce1ccf11902de18f733be27e6f; [CI run 51972042384](https://github.com/nutfull123/jodprachum-ai/actions/runs/51972042384)): 18 live JS/Rust centerline cases plus 87 shared regression cases; fmt, Clippy, cargo test and Vercel preview passed. PR #5 merged; main deployment passed.

## Stage 02E: app ink outline + SVG

- 54 real-package outline fixtures, crossing the 18 centerline cases with stylus pen, simulated pressure pen and highlighter. Check vertex counts, every vertex within 1e-8, and exact serialized SVG path. Round caps and no taper, as used in production. Existing 105 reference cases must still pass. The TypeScript renderer is still authoritative until WASM/browser tests pass.

- Stage 02E PASS (3e8d2923a6d2f9cb262971af989e0e8fa0f5422e; [CI run 51972621988](https://github.com/nutfull123/jodprachum-ai/actions/runs/51972621988)): 54 live outline/SVG cases (exact SVG), 105 previous cases, fmt/Clippy/cargo test and Vercel preview passed. PR #6 merged. Production still TypeScript.

## Stage 03A: partial eraser geometry

- Scope: single circle, interpolation and retained runs. 20 live reference cases against existing TypeScript `eraseStrokePartially` including no-op, full removal, two fragments, short survivor, long segment cap, pressure and radius boundaries. Match changed flag, run count, point count, coordinates and pressure within 1e-9. TS oracle also verifies immutable input, tombstone and fragment metadata. Do not move collaboration IDs or timestamps into Rust yet; multi-circle drag and merge are later stages. Require all 159 previous cases and CI gate.

- Stage 03A PASS (0eb75e51458e5e1e51a191080b829180bf233835; [CI run 51973029828](https://github.com/nutfull123/jodprachum-ai/actions/runs/51973029828)): 20 circle eraser cases, 159 prior cases, fmt/Clippy/cargo test and Vercel preview passed. PR #7 merged.

## Stage 03B: ordered drag eraser plan

- 14 live fixtures from the real TypeScript `applyPartialEraseAlongSegment`: page isolation, legacy first-page strokes, already deleted strokes, crossing/multiple strokes, long drags, tap and reverse. Compare original index/deletion, ordered fragments, coordinates/pressure within 1e-8, tombstone indexes and changed flag. Actual random fragment IDs and timestamps remain browser responsibility; the Rust plan deliberately returns source indexes instead. Require existing 179 cases. No production or schema change.

- Stage 03B PASS (c55fee5b4ad94d9394e86619989caa5da5966e71; [CI run 51973564950](https://github.com/nutfull123/jodprachum-ai/actions/runs/51973564950)): 14 drag eraser cases, 179 previous cases, fmt/Clippy/cargo test and Vercel preview passed. PR #8 merged.

## Stage 03C: last-writer-wins stroke/item selection

- Extract the unchanged TS mergeByIdLWW function; compare 16 live cases for insertion order, duplicate IDs, equal/older/newer timestamps, tombstones and Unicode IDs. Rust returns source indexes to preserve all original payload fields, rejects nonfinite timestamps, and deliberately retains the legacy remote-wins-on-tie behavior (including tie resurrection). Do not claim convergence or change conflict policy in this parity stage. Require 193 prior cases; page-specific merge and undo still separate. No storage-schema change.

- Stage 03C PASS (5c6273cfd0e189e38010c1aa3d289ff6f36808d9; [CI run 51973900375](https://github.com/nutfull123/jodprachum-ai/actions/runs/51973900375)): 16 LWW cases + 193 previous cases, fmt/Clippy/test and Vercel passed. PR #9 merged, main deployment successful.

## Stage 03D: page-specific merge
- Extract unchanged TS page merge and comparator. Rust compares selected payload tag and all geometry/optional fields for 16 live cases: rotation, size changes, defaults, missing assets, timestamps and duplicates. Browser retains locale-sensitive sorting; no schema change. Require 209 previous cases.

- Stage 03D PASS (d3c85df3651f52be23f1d2304dc52d980c1a0a56; [CI run 51974667318](https://github.com/nutfull123/jodprachum-ai/actions/runs/51974667318)): 16 page cases + 209 prior cases, fmt/Clippy/test and Vercel preview passed. PR #10 merged.

## Stage 03E: undo/redo snapshot ordering
- 12 live traces including bounds, 25-entry history, switching notebooks, empty active state, redo invalidation and edits without history. TS helper retains the existing array operations. Rust generic snapshot history does not alter sync timestamps or persistence. Compare every transition; require 225 previous cases. iPad and cross-device conflict behavior still not verified.

- Stage 03E PASS (4fedf103242c3695718937ad95ab67803aa63aa2; [CI run 51975055382](https://github.com/nutfull123/jodprachum-ai/actions/runs/51975055382)): 12 undo/redo traces + 225 prior cases, fmt/Clippy/test and Vercel preview passed. PR #11 merged.

## Stage 04A: compiled WebAssembly ink bridge
- Build an app-specific scalar-only ABI using pinned rustc 1.101.0 and no third-party crate. Validate invalid inputs, poison partial failed buffer, explicit reset, ABI version and path bounds. Actual WASM is instantiated by Node and compared byte-for-byte against 54 live TS SVG fixtures. Require all 237 previous cases. Publish tested artifact and SHA-256. Avoid production activation until the browser adapter and feature flag are validated. No iPad test yet.

- Stage 04A PASS (f4939afb8d89e1f945cacce99855943e8f7c3477; [CI run 51975434152](https://github.com/nutfull123/jodprachum-ai/actions/runs/51975434152)): actual WASM 54 exact SVG cases, ABI error/reset tests, 237 native/shared cases, fmt/Clippy/test and Vercel preview passed. PR #12 merged. Artifact SHA-256 9a4cb8c3c00d332fbea6ae4d48a3f5064dc83322b23442661a6b5dc751c1f0d5.

## Stage 04B: opt-in web integration
- TypeScript default, URL `?ink-engine=rust` activates on a full page load. Failure to load, checksum mismatch, unsupported ABI, or invalid stroke falls back to TypeScript. No storage changes. CI verifies exact checked-in compiled asset and all 54 paths through web adapter; Chromium tests default, actual canvas draw, and blocked-asset graceful fallback. Require previous gate and Vercel. Not a performance claim or iPad test; retain TypeScript default until device tests.

- Stage 04B PASS (f50d888f882157bcc86f959a5e73e97f92c8dce5; [CI run 51978488440](https://github.com/nutfull123/jodprachum-ai/actions/runs/51978488440)): actual Chromium canvas pointer draw, default TS and blocked-WASM fallback, 54 exact SVG adapter cases, 237 native/shared cases, Vercel passed. PR #13 merged. iPad remains unverified.

## Stage 05A: native vector ink PDF prototype
- Scope: new dependency-free (apart from shootnote-core) native writer for plain/lined paper and pressure-dependent ink. Keep exact legacy logical-pixel to point scale (0.75), translate y-down to PDF y-up, convert closed M/Q/Z paths to cubic curves, preserve per-stroke RGB and opacity, clip to page, support multiple MediaBoxes. Validate bounded inputs.
- Test each of the 54 real SVG reference cases against quadratic/cubic sampled geometry. Independently render generated PDF using Poppler at 72 and 288 DPI, validate 2 page dimensions, zero raster images, opaque ink, transparent highlighter and lined margin. All previous gates still required.
- Not a complete notebook export: no images, text/fonts (including Thai), custom paper or imported PDFs yet. No production export change, no storage migration or default Rust switch. Do not use this prototype for notebooks with unsupported content.

- Stage 05A PASS (6efdcb85549eea305ec3f158409b5f9c11954051; [CI run 52057617871](https://github.com/nutfull123/jodprachum-ai/actions/runs/52057617871)): 54 live SVG geometry cases, valid two-page vector PDF and Poppler raster checks at 72/288 DPI, all previous tests, browser and Vercel passed. PR #14 merged.

## Stage 05B: all built-in vector paper styles
- Preserve the existing export Canvas background (not necessarily the CSS editor preview) for blank, lined, grid, dotted, cream, Cornell and three dark styles. Compare 36 live-recorded Canvas primitive sequences (9 styles × 4 page sizes including boundaries) against Rust. Dots become four cubic paths; reject oversized dot grids to bound memory.
- Independently render nine-page PDF with Poppler at 288 DPI and check 22 color/position samples, with zero image objects. Publish example PDFs as CI artifacts. Require Stage 05A and all earlier gates. Custom background textures, attached content, and browser integration remain separate.

- Stage 05B PASS (626a6ecde86f0ef84f7cf58991f888151d9fdc38; [CI run 52058182377](https://github.com/nutfull123/jodprachum-ai/actions/runs/52058182377)): 36 live Canvas cases, nine-page PDF, 22 color/position samples, zero raster images, previous tests and browser/Vercel passed. PR #15 merged. Verified PDF examples published in CI artifact.

## Stage 05C: independent PDF WASM bridge
- New bounded scalar-only WASM crate; supports page/stroke operations, explicit reset, no partial output from failed or unfinished document, strict state transitions. Caps: 64 pages, 20k points, 10k strokes, 50k paper dots, 25 MB result, 4000 logical px dimensions. Unsupported documents must fall back rather than omit content.
- CI compiles real pinned WASM, compares complete 2-page ink and 9-page paper PDF bytes with native examples, checks state/error/reset and limits, and renders both via Poppler. Keep all previous gates. Publish tested binary with checksum. No browser download integration or production export change yet.

- Stage 05C PASS (fc1e86103b44e16d64526a2c3d43fa08e6883fe4; [CI run 52058637197](https://github.com/nutfull123/jodprachum-ai/actions/runs/52058637197)): compiled WASM byte-identical 2-page ink and 9-page paper PDFs, state/error/bounds tests and Poppler passed; previous gates and Vercel passed. PR #16 merged. WASM SHA-256 9c18e1b7362c6bf242af6b7145b2fb078884943e26900d78b0a7518e33fe33d1.

## Stage 05D: opt-in vector PDF browser export
- Opt-in URL `?pdf-engine=rust`. Default existing raster exporter unchanged. For built-in paper and ink-only notebooks, use the verified PDF WASM artifact locally. If any visible canvas item, imported or custom paper asset, unsupported value, capacity, artifact digest/load failure or invalid state exists, use the original full raster export without omitting content. Preserve the existing export filename dialog and file name.
- Compare real checked-in asset to pinned build. Adapter native PDF byte parity and Poppler verification, 13 fail-closed cases plus legacy page mapping. Chromium actual user-flow draw/download and filename checks for Rust, default raster, unsupported item fallback and blocked WASM fallback. No iPad validation or default cutover. Text, shapes, original PDF images and custom paper vector handling remain separate work.

- Stage 05D PASS (883127d6c802d48627f7c6965ab5ab8848ef8308; [CI 52059107497](https://github.com/nutfull123/jodprachum-ai/actions/runs/52059107497)): verified web adapter, native PDF parity, 13 rejects, Chromium actual vector ink download with Thai filename and default/unsupported/blocked WASM fallback, previous gates and Vercel. PR #17 merged; production deployment READY. Opt-in only.

## Stage 05E: native hybrid PDF
- Render correctly oriented opaque RGB8 underlays losslessly with PDF RunLengthDecode, preserve vector ink and transparency above the underlay, and preserve pure vector pages within mixed documents. Validate layer dimensions, exact byte length and total budget before writing. Do not change legacy vector output or existing WASM ABI.
- Independent Poppler checks on 3-page/mixed-size example at 72/288 DPI: two image objects only on their intended pages; four quadrant colors, no-ink background, vector ink and highlighter composition, correct MediaBoxes. Roundtrip binary packet boundaries, reject invalid dimensions and mismatched lengths, require pure-vector byte equality and all previous CI gates. No browser integration or text font embedding in this step.

- Stage 05E PASS (ebebf58f081e6cb2c4c19148c5e205e7575473eb; [CI 52062557072](https://github.com/nutfull123/jodprachum-ai/actions/runs/52062557072)): independent hybrid 3-page visual checks, binary roundtrips, previous browser/CI and unchanged PDF WASM SHA-256. PR #18 merged. Native only.

## Stage 05F: separate hybrid PDF WASM
- Separate crate, same pinned toolchain, keep deployed v1 ink/PDF assets byte-identical. Hybrid feature enabled only for new WASM. Bounds: 64 pages, 20k points, 10k strokes, 50k dots, 40 MB total opaque RGB underlays, 35 MB output. Exact-size, owned RGB staging Vec is exposed only as a WASM linear-memory offset; JS must copy synchronously within bounds and commit exact length before further operations; no pointer input or unsafe dereference. Copy result before mutation. Invalid, unfinished or duplicate layers poison doc, no stale output.
- Actual WASM byte parity against native mixed example, independent Poppler checks and state/capacity tests. Publish verified binary; no web export activation yet.
