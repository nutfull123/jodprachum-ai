import {readFileSync,writeFileSync} from "node:fs";
import {pushUndoSnapshot,popSnapshot,appendSnapshot,lastSnapshot} from "../src/lib/history-stack.ts";
const lines=readFileSync(new URL("./fixtures/history-input.tsv",import.meta.url),"utf8").trim().split("\n").filter(l=>!l.startsWith("#"));
const rows=lines.map(line=>{
 const [name,ops]=line.split("\t");let active=0,undo=[],redo=[];
 const trace=ops.split(",").map(op=>{
  const value=op.slice(1)==="-"?null:Number(op.slice(1));
  if(op[0]==="s"){active=value;undo=[];redo=[]}
  else if(op[0]==="e"||op[0]==="n"){if(op[0]==="e"&&active!==null){undo=pushUndoSnapshot(undo,active);redo=[]}active=value}
  else if(op==="u"&&active!==null&&undo.length){const prev=lastSnapshot(undo);undo=popSnapshot(undo);redo=appendSnapshot(redo,active);active=prev}
  else if(op==="r"&&active!==null&&redo.length){const next=lastSnapshot(redo);redo=popSnapshot(redo);undo=appendSnapshot(undo,active);active=next}
  return [active??"-",undo.join(",")||"-",redo.join(",")||"-"].join("/");
 });
 return [name,trace.join("|")].join("\t");
});writeFileSync(process.argv[2],rows.join("\n")+"\n");console.log("TypeScript undo/redo reference: "+rows.length+" cases");
