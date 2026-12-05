import {getDocument,PDFWorker,version} from "/engine/pdf.mjs";
const status=document.querySelector("#status");
import {fixture} from "/fixture.mjs";
import {trusted,validateRequest,response,VERSION,validateCancel,MAX_PAGES,validateHello,readyReply} from "/protocol.mjs";
const parentOrigin=new URL(import.meta.url).searchParams.get("parent");
import {lifecycle,addCharacters} from "/limits.mjs";
let accepted=false,ready=false,current=null,session=null;
window.addEventListener("message",event=>{
 if(!ready||!trusted(event,parent,parentOrigin))return;
 if(current&&validateCancel(event.data,current.request)){current.life.finish("CANCELLED");return;}
 if(validateHello(event.data)&&!accepted){
  if(!session)session=event.data;
  if(session.requestId===event.data.requestId&&session.documentId===event.data.documentId)parent.postMessage(readyReply(session),parentOrigin);
  return;
 }
 if(!validateRequest(event.data)||accepted||!session||event.data.requestId!==session.requestId||event.data.documentId!==session.documentId)return;
 accepted=true;
 const request=event.data;
 let port,worker,task;
 const life=lifecycle({
  terminate(){
   // Do not wait for an unresponsive PDF worker to acknowledge destruction.
   try{if(task)void task.destroy().catch(()=>{});}catch{}
   try{worker?.destroy();}catch{}
   port?.terminate();
   status.dataset.cleanup="terminated";
  },
  settle(code,value){
   current=null;
   parent.postMessage(code==="OK"?response(request,value.pages,value.text):{version:VERSION,type:"error",requestId:request.requestId,documentId:request.documentId,code},parentOrigin);
  }
 });
 current={request,life};
 void (async()=>{
  try{
   port=new Worker("/engine/pdf.worker.mjs",{type:"module"});
   port.addEventListener("error",()=>life.finish("PROCESSING"),{once:true});
   worker=PDFWorker.create({port});
   await worker.promise;if(!life.active)return;
   if(worker.port!==port)throw Error("worker fallback");
   task=getDocument({data:new Uint8Array(request.bytes),worker,withCredentials:false,disableRange:true,disableStream:true,disableAutoFetch:true,enableXfa:false,useWasm:false,useWorkerFetch:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true,maxImageSize:20000000,disableWorkerRendering:true});
   task.onPassword=()=>life.finish("PASSWORD_REQUIRED");
   const doc=await task.promise;if(!life.active)return;
   if(!Number.isSafeInteger(doc.numPages)||doc.numPages<1||doc.numPages>MAX_PAGES){life.finish("LIMIT");return;}
   let count=0;const parts=[];const append=text=>{count=addCharacters(count,text);if(request.type==="extract"&&text.length)parts.push(text);};
   for(let n=1;n<=doc.numPages;n++){
    if(n>1&&request.type==="extract")append("\n\n");
    const page=await doc.getPage(n);if(!life.active)return;
    const reader=page.streamTextContent().getReader();
    try{
     while(life.active){
      const {done,value}=await reader.read();if(!life.active)return;if(done)break;
      for(const item of value.items)if(typeof item.str==="string"){append(item.str);if(request.type==="extract")append(item.hasEOL?"\n":" ");}
     }
    }finally{if(!life.active)void reader.cancel().catch(()=>{});reader.releaseLock();}
    page.cleanup();
   }
   if(!life.active)return;
   await task.destroy();task=null;
   life.finish("OK",{pages:doc.numPages,text:request.type==="extract"?parts.join(""):undefined});
  }catch(e){life.finish(e?.message==="LIMIT"?"LIMIT":e?.name==="InvalidPDFException"?"INVALID_PDF":e?.name==="PasswordException"?"PASSWORD_REQUIRED":"PROCESSING");}
 })();
});
window.addEventListener("pagehide",()=>current?.life.finish("CANCELLED"));
async function run(){
  let port,worker,task,timer,probe;
  const result={version,storageDenied:false,frameFetchDenied:false,workerFetchDenied:false,realWorker:false,pages:0};
  try{
    if(version!=="6.5.438"||window.parent===window)throw Error("Isolation precondition");
    try{void parent.localStorage.length;}catch(e){result.storageDenied=e.name==="SecurityError";}
    if(!result.storageDenied)throw Error("Parent storage reachable");
    try{await fetch("/blocked-probe");}catch{result.frameFetchDenied=true;}
    if(!result.frameFetchDenied)throw Error("Frame network probe unexpectedly allowed");
    probe=new Worker("/probe.mjs",{type:"module"});
    result.workerFetchDenied=await new Promise((resolve,reject)=>{
      const t=setTimeout(()=>reject(Error("Probe timeout")),3000);
      probe.onmessage=e=>{clearTimeout(t);resolve(e.data===true);};
      probe.onerror=()=>{clearTimeout(t);reject(Error("Probe worker failed"));};
    });
    probe.terminate();probe=null;
    if(!result.workerFetchDenied)throw Error("Worker network probe unexpectedly allowed");
    port=new Worker("/engine/pdf.worker.mjs",{type:"module"});
    worker=PDFWorker.create({port});
    const failed=new Promise((_,reject)=>{port.addEventListener("error",()=>reject(Error("PDF worker failed")),{once:true});timer=setTimeout(()=>reject(Error("PDF worker timeout")),10000);});
    const doc=await Promise.race([(async()=>{
      await worker.promise;
      if(worker.port!==port)throw Error("Unexpected worker fallback");
      task=getDocument({data:fixture(),worker,withCredentials:false,disableRange:true,disableStream:true,disableAutoFetch:true,enableXfa:false,useWasm:false,useWorkerFetch:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true,maxImageSize:20000000,disableWorkerRendering:true});
      task.onPassword=()=>{void task.destroy();};
      return task.promise;
    })(),failed]);
    result.realWorker=worker.port===port;result.pages=doc.numPages;
    if(!result.realWorker||result.pages!==1)throw Error("Unexpected fixture result");
    await Promise.race([task.destroy(),failed]);task=null;
    ready=true;status.textContent="PASS";status.dataset.result=JSON.stringify(result);
  }catch(e){status.textContent="FAIL";status.dataset.error=String(e?.message||e);}
  finally{clearTimeout(timer);probe?.terminate();if(task)void task.destroy().catch(()=>{});worker?.destroy();port?.terminate();}
}
void run();
