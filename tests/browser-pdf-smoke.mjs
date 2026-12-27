import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
const require=createRequire(process.env.PLAYWRIGHT_REQUIRE_PATH);
const {chromium}=require("playwright");
const browser=await chromium.launch({headless:true});
const watchdog=setTimeout(()=>{console.error("PDF browser watchdog expired");process.exit(1)},240000);watchdog.unref();
const origin="http://127.0.0.1:3010";
async function open(search,starter=false,blocked=false){
 const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:"block",acceptDownloads:true});
 page.setDefaultTimeout(20000);
 page.on("pageerror",error=>console.log("Browser error:",error.message));
 await page.route("https://**",route=>route.abort());
 if(blocked)await page.route(blocked==="hybrid"?"**/wasm/hybrid-v2.json":"**/wasm/pdf-v1.json",route=>route.abort());
 await page.goto(origin+search,{waitUntil:"domcontentloaded"});
 await page.getByText("สมุดจด ShootNote · เริ่มต้นใช้งาน",{exact:true}).first().waitFor();
 if(starter)await page.getByText("สมุดจด ShootNote · เริ่มต้นใช้งาน",{exact:true}).first().click();
 else await page.getByRole("button",{name:"+ สมุดจด",exact:true}).click();
 const surface=page.locator("[data-editor-paper='true']");
 await surface.waitFor({state:"visible"});
 {
  const box=await surface.boundingBox();
  assert.ok(box&&box.height>300);
  const x=box.x+box.width*0.65,y=starter?Math.min(820,box.y+box.height*0.44):Math.min(700,box.y+140);
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+45,y+50,{steps:8});await page.mouse.up();
 }
 return page;
}
async function check(page,expected,name){
 await page.getByRole("button",{name:"ส่งออก",exact:true}).click();
 await page.getByRole("button",{name:"ส่งออกทุกหน้าเป็น PDF (.pdf)",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"ตั้งชื่อไฟล์ PDF"});
 await dialog.getByRole("textbox").fill(name);
 const downloading=page.waitForEvent("download",{timeout:60000});
 await dialog.getByRole("button",{name:"ส่งออก",exact:true}).click();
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
 console.log("PDF browser download passed",expected,name,bytes.length);
 await page.close();
}
try{
 await check(await open("?pdf-engine=rust"),"rust","สมุดทดสอบ-เวกเตอร์");
 await check(await open(""),"raster","default-qa");
 await check(await open("?pdf-engine=rust",true),"rust-hybrid","สมุดทดสอบ-ไฮบริด");
 await check(await open("?pdf-engine=rust",true,"hybrid"),"raster-fallback","blocked-hybrid-qa");
 await check(await open("?pdf-engine=rust",false,true),"raster-fallback","blocked-qa");
 console.log("Chromium PDF export: vector handwritten download, filename, default raster, mixed-content hybrid, blocked-hybrid fallback and blocked-WASM fallback passed");
}catch(error){console.error(error);process.exitCode=1;}finally{await browser.close();clearTimeout(watchdog)}
