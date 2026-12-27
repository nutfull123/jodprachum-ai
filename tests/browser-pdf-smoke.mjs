import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
const require=createRequire(process.env.PLAYWRIGHT_REQUIRE_PATH);
const { chromium, webkit, devices } = require("playwright");
const engine = process.argv[2] ?? "chromium";
assert.ok(engine === "chromium" || engine === "webkit", `Unknown browser: ${engine}`);
const ipad = engine === "webkit";
const profile = ipad ? devices["iPad Pro 11 landscape"] : { viewport: { width: 1440, height: 1000 } };
assert.ok(profile, "Missing Playwright iPad profile");
const browser = await (ipad ? webkit : chromium).launch({ headless: true });

function activate(locator) {
 return ipad ? locator.tap() : locator.click();
}
const watchdog=setTimeout(()=>{console.error("PDF browser watchdog expired");process.exit(1)},240000);watchdog.unref();
const origin="http://127.0.0.1:3010";
async function open(search,starter=false,blocked=false){
 const page=await browser.newPage({...profile,serviceWorkers:"block",acceptDownloads:true});
 page.setDefaultTimeout(20000);
 page.on("pageerror",error=>console.log("Browser error:",error.message));
 await page.route("https://**",route=>route.abort());
 if(blocked)await page.route(blocked==="hybrid"?"**/wasm/hybrid-v2.json":"**/wasm/pdf-v1.json",route=>route.abort());
 await page.goto(origin+search,{waitUntil:"domcontentloaded"});
 await page.locator('header img[src="/icons/paper-v1/icon-192.png"]').evaluate(image => image.decode());
 const appleIcon = page.locator('link[rel="apple-touch-icon"]');
 assert.equal(await appleIcon.getAttribute("href"), "/icons/paper-v1/apple-touch-icon.png");
 const manifest = await (await page.request.get(origin + "/manifest.webmanifest")).json();
 assert.equal(manifest.start_url, "/");
 assert.equal(manifest.id, "/");
 const maskable = manifest.icons.find(icon => icon.purpose === "maskable");
 assert.equal((await page.request.get(origin + maskable.src)).headers()["content-type"], "image/png");
 assert.deepEqual(manifest.icons.map(icon => icon.src), [
  "/icons/paper-v1/icon-192.png",
  "/icons/paper-v1/icon-512.png",
  "/icons/paper-v1/icon-maskable-512.png",
 ]);
 await page.getByText("สมุดจด ShootNote · เริ่มต้นใช้งาน",{exact:true}).first().waitFor();
 if(starter)await activate(page.getByText("สมุดจด ShootNote · เริ่มต้นใช้งาน",{exact:true}).first());
 else await activate(page.getByRole("button",{name:"+ สมุดจด",exact:true}));
 const surface=page.locator("[data-editor-paper='true']");
 await surface.waitFor({state:"visible"});
 {
  const box=await surface.boundingBox();
  assert.ok(box&&box.height>300);
  const viewport = page.viewportSize();
  const x = Math.min(viewport.width - 65, box.x + box.width * 0.65);
  const y = Math.min(viewport.height - 90, starter ? box.y + box.height * 0.44 : box.y + 140);
  // Playwright mouse input draws the test stroke. Apple Pencil pressure needs a device.
  assert.ok(x > box.x && y > box.y, "Drawing test coordinates outside paper");
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+45,y+50,{steps:8});await page.mouse.up();
 }
 return page;
}
async function check(page,expected,name){
 await activate(page.getByRole("button",{name:"ส่งออก",exact:true}));
 await activate(page.getByRole("button",{name:"ส่งออกทุกหน้าเป็น PDF (.pdf)",exact:true}));
 const dialog=page.getByRole("dialog",{name:"ตั้งชื่อไฟล์ PDF"});
 await dialog.getByRole("textbox").fill(name);
 const downloading=page.waitForEvent("download",{timeout:60000});
 const started = performance.now();
 await activate(dialog.getByRole("button",{name:"ส่งออก",exact:true}));
 const download=await downloading;
 assert.equal(download.suggestedFilename(),name+".pdf");
 const bytes=readFileSync(await download.path());
 assert.equal(bytes.subarray(0,8).toString(),"%PDF-1.4");
 assert.equal(await page.locator("html").getAttribute("data-shootnote-pdf-engine"),expected);
 const content=bytes.toString("latin1");
 if(expected==="rust"){
  assert.ok(!content.includes("/Subtype /Image"));
  assert.ok(content.includes("/GS1000 gs")&&content.includes(" c\n"),"Actual drawn vector ink missing");
 }else if(expected==="rust-hybrid"){
  assert.ok(content.includes("/Subtype /Image")&&content.includes("/FlateDecode")&&content.includes("/Bg Do"),"Hybrid RGB layer missing");
  assert.ok(content.includes("/GS1000 gs")&&content.includes(" c\n"),"Hybrid vector ink missing");
  // The same notebook exported at 6,368,486 bytes before Deflate.
  assert.ok(bytes.length < 1_000_000, `Expected hybrid download under 1 MB, got ${bytes.length} bytes`);
 }else assert.ok(content.includes("/Subtype /Image"),"Raster fallback image missing");
 console.log("PDF browser download passed",engine,expected,name,bytes.length,`${Math.round(performance.now() - started)}ms`);
 await page.close();
}
try{
 await check(await open("?pdf-engine=rust"),"rust","สมุดทดสอบ-เวกเตอร์");
 await check(await open(""),"raster","default-qa");
 await check(await open("?pdf-engine=rust",true),"rust-hybrid","สมุดทดสอบ-ไฮบริด");
 await check(await open("?pdf-engine=rust",true,"hybrid"),"raster-fallback","blocked-hybrid-qa");
 await check(await open("?pdf-engine=rust",false,true),"raster-fallback","blocked-qa");
 console.log(`${engine} PDF export: vector handwritten download, filename, default raster, mixed-content hybrid, blocked-hybrid fallback and blocked-WASM fallback passed`);
}catch(error){console.error(error);process.exitCode=1;}finally{await browser.close();clearTimeout(watchdog)}
