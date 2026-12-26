import assert from "node:assert/strict";
import {createRequire} from "node:module";
const require=createRequire(process.env.PLAYWRIGHT_REQUIRE_PATH);
const {chromium}=require("playwright");
const browser=await chromium.launch({headless:true});
const origin="http://127.0.0.1:3010";
async function makePage(){
 const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:"block"});
 await page.route("https://**",route=>route.abort());
 page.on("pageerror",error=>console.log("Browser error:",error.message));
 return page;
}
async function status(page, expected){
 await page.waitForFunction(expected=>document.documentElement.dataset.shootnoteInkEngine===expected,expected,{timeout:90000});
}
try{
 const normal=await makePage();
 await normal.goto(origin,{waitUntil:"domcontentloaded",timeout:120000});
 await status(normal,"typescript"); console.log("Default TS passed");
 await normal.close();
 const rust=await makePage();
 await rust.goto(origin+"/?ink-engine=rust",{waitUntil:"domcontentloaded",timeout:120000});
 await status(rust,"rust"); console.log("Rust load passed");
 // Open the starter notebook if the initial view is the library.
 const surface=rust.locator("[data-paper-surface='true']").first();
 if(!await surface.isVisible()){
   await rust.getByText("สมุดจด ShootNote · เริ่มต้นใช้งาน",{exact:true}).first().click({timeout:30000});
 }
 await surface.waitFor({state:"visible",timeout:30000});
 const box=await surface.boundingBox();
 assert.ok(box && box.width>100);
 const x=box.x+box.width*0.75;
 const y=box.y+Math.min(140,box.height*0.13);
 await rust.mouse.move(x,y);
 await rust.mouse.down();
 await rust.mouse.move(x+45,y+50,{steps:8});
 await rust.mouse.up();
 await rust.waitForFunction(()=>document.documentElement.dataset.shootnoteInkUsed==="true",null,{timeout:30000});
 console.log("Rust canvas draw passed"); await rust.close();
 const fallback=await makePage();
 await fallback.route("**/wasm/ink-v1.json",route=>route.abort());
 await fallback.goto(origin+"/?ink-engine=rust",{waitUntil:"domcontentloaded",timeout:120000});
 await status(fallback,"typescript-fallback");
 await fallback.close();
 console.log("Chromium app smoke: default TS, opt-in Rust actual canvas draw, blocked-WASM fallback passed");
}finally{await browser.close()}
