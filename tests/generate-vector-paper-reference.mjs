import {readFileSync, writeFileSync} from "node:fs";
import {isDarkPaperTemplate, PAPER_TEMPLATES} from "../src/types/notebook.ts";
const source=readFileSync(new URL("../src/lib/slide-export.ts",import.meta.url),"utf8");
const start=source.indexOf("function drawTemplateBackground(");
const end=source.indexOf("\nasync function drawItemToContext",start);
if(start<0||end<0) throw Error("Cannot locate raster background oracle");
const body=source.slice(start,end).replace(/function drawTemplateBackground\([\s\S]*?\) \{/, "function drawTemplateBackground(ctx, tpl, width, height) {");
const draw=new Function("isDarkPaperTemplate",body+"\nreturn drawTemplateBackground;")(isDarkPaperTemplate);
const rows=[];
for(const {id} of PAPER_TEMPLATES){
 for(const [w,h] of [[320,240],[24,24],[239,36],[1000,1414]]){
  const result=[]; let from,to,dot;
  const ctx={
   fillStyle:"",strokeStyle:"",lineWidth:1,
   fillRect(x,y,w,h){if(x!==0||y!==0) throw Error("unexpected rectangle");result.push(["B",this.fillStyle,w,h].join(","));},
   beginPath(){from=to=dot=undefined;},
   moveTo(x,y){from=[x,y];},
   lineTo(x,y){to=[x,y];},
   stroke(){result.push(["L",this.strokeStyle,this.lineWidth,...from,...to].join(","));},
   arc(x,y,r,a,b){if(a!==0||b!==Math.PI*2) throw Error("unsupported arc");dot=[x,y,r];},
   fill(){result.push(["D",this.fillStyle,...dot].join(","));}
  };
  draw(ctx,id,w,h);
  rows.push([id,w,h,result.join(";")].join("\t"));
 }
}
if(rows.length!==36) throw Error("unexpected templates/case count");
writeFileSync(process.argv[2],rows.join("\n")+"\n");
console.log("Live Canvas background oracle: "+rows.length+" cases");
