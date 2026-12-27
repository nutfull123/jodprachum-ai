import type { NotebookPage, ShootNotebook } from "../types/notebook.ts";
import { planHybridPdf, type HybridPage } from "./rust-pdf.ts";
import { getRasterDimensions } from "./export-quality.ts";

type Api = {
  memory: WebAssembly.Memory;
  shootnote_hybrid_abi_version(): number;
  shootnote_hybrid_begin(): void;
  shootnote_hybrid_page(w:number,h:number,p:number): number;
  shootnote_hybrid_stroke(size:number,tool:number,stylus:number,rgb:number,alpha:number): number;
  shootnote_hybrid_point(x:number,y:number,pressure:number,has:number): number;
  shootnote_hybrid_end_stroke(): number;
  shootnote_hybrid_layer_begin(w:number,h:number): number;
  shootnote_hybrid_layer_len(): number;
  shootnote_hybrid_layer_ptr(): number;
  shootnote_hybrid_layer_finish(n:number): number;
  shootnote_hybrid_render(): number;
  shootnote_hybrid_len(): number;
  shootnote_hybrid_output_ptr(): number;
};

// Callback writes an opaque RGB layer synchronously; do not retain a WASM memory view.
export type WriteLayer = (index:number, width:number, height:number, rgb:Uint8Array)=>void;
type PrepareLayer = (index:number)=>Promise<WriteLayer>;

export async function renderHybridPdf(bytes:ArrayBuffer, pages:HybridPage[], prepareLayer:PrepareLayer):Promise<Uint8Array<ArrayBuffer>> {
  const {instance} = await WebAssembly.instantiate(bytes,{});
  const a = instance.exports as unknown as Api;
  if (!(a.memory instanceof WebAssembly.Memory) || a.shootnote_hybrid_abi_version?.() !== 1) throw Error("Unsupported hybrid ABI");
  const check=(r:number)=>{if(r!==1)throw Error("Hybrid PDF rejected");};
  const view=(ptr:number,len:number)=>{
    if(!Number.isInteger(ptr)||ptr<=0||!Number.isInteger(len)||len<1||ptr+len>a.memory.buffer.byteLength)throw Error("Invalid WASM range");
    return new Uint8Array(a.memory.buffer,ptr,len);
  };
  let total=0;
  a.shootnote_hybrid_begin();
  try {
    for(const [i,p] of pages.entries()){
      check(a.shootnote_hybrid_page(p.width,p.height,p.paper));
      if(p.layer){
        const {width,height}=getRasterDimensions(p.width,p.height);
        const n=width*height*3;
        total+=n;
        if(total>40_000_000)throw Error("Hybrid RGB limit");
        // The instance is private to this export; no WASM mutations while preparing the browser layer.
        check(a.shootnote_hybrid_layer_begin(width,height));
        const len=a.shootnote_hybrid_layer_len();
        if(len!==n)throw Error("Invalid hybrid layer length");
        const ptr=a.shootnote_hybrid_layer_ptr();
        const rgb=view(ptr,len);
        const writer=await prepareLayer(i);
        writer(i,width,height,rgb);
        check(a.shootnote_hybrid_layer_finish(len));
      }
      for(const s of p.strokes){
        check(a.shootnote_hybrid_stroke(s.size,s.tool,s.stylus,s.rgb,s.alpha));
        for(const [x,y,pressure] of s.points)check(a.shootnote_hybrid_point(x,y,pressure??0,pressure===undefined?0:1));
        check(a.shootnote_hybrid_end_stroke());
      }
    }
    check(a.shootnote_hybrid_render());
    const n=a.shootnote_hybrid_len();
    if(n<100||n>35_000_000)throw Error("Invalid hybrid output length");
    const pdf=new Uint8Array(n);
    pdf.set(view(a.shootnote_hybrid_output_ptr(),n));
    if(new TextDecoder().decode(pdf.subarray(0,8))!=="%PDF-1.4")throw Error("Invalid PDF signature");
    return pdf;
  }finally{
    a.shootnote_hybrid_begin();
  }
}

export async function tryHybridPdf(notebook:ShootNotebook,pages:NotebookPage[],prepareLayer:PrepareLayer):Promise<Blob|null>{
  try{
    const plan=planHybridPdf(notebook,pages);
    if(!plan)return null;
    // Reject aggregate limits ahead of canvas allocation.
    let total=0;
    for(const p of plan)if(p.layer){
      const {width,height}=getRasterDimensions(p.width,p.height);
      total+=width*height*3;
      if(total>40_000_000)return null;
    }
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),5000);
    let artifact;
    try{
      const r=await fetch("/wasm/hybrid-v1.json",{cache:"force-cache",signal:controller.signal});
      if(!r.ok)return null;
      artifact=await r.json();
    }finally{clearTimeout(timer);}
    if(artifact.abiVersion!==1||typeof artifact.base64!=="string"||artifact.base64.length>2_000_000||!/^[0-9a-f]{64}$/.test(artifact.sha256))return null;
    const bytes=Uint8Array.from(atob(artifact.base64),c=>c.charCodeAt(0));
    const hash=await crypto.subtle.digest("SHA-256",bytes.buffer);
    if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("")!==artifact.sha256)return null;
    return new Blob([await renderHybridPdf(bytes.buffer,plan,prepareLayer)],{type:"application/pdf"});
  }catch{return null;}
}
