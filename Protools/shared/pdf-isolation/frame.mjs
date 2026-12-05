import {getDocument,PDFWorker,version} from "/engine/pdf.mjs";
const status=document.querySelector("#status");
import {fixture} from "/fixture.mjs";
import {trusted,validateRequest,response,VERSION} from "/protocol.mjs";
const parentOrigin=new URL(import.meta.url).searchParams.get("parent");
let accepted=false,ready=false;
window.addEventListener("message",async event=>{
 if(!ready||!trusted(event,parent,parentOrigin)||!validateRequest(event.data)||accepted)return;
 accepted=true;
 const request=event.data;
 let port,worker,task,timer;
 try{
  port=new Worker("/engine/pdf.worker.mjs",{type:"module"});
  worker=PDFWorker.create({port});
  const fail=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("timeout")),10000);port.addEventListener("error",()=>reject(Error("worker")),{once:true});});
  const pages=await Promise.race([(async()=>{await worker.promise;if(worker.port!==port)throw Error("worker fallback");task=getDocument({data:new Uint8Array(request.bytes),worker,withCredentials:false,disableRange:true,disableStream:true,disableAutoFetch:true,enableXfa:false,useWasm:false,useWorkerFetch:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true,maxImageSize:20000000,disableWorkerRendering:true});task.onPassword=()=>{void task.destroy().catch(()=>{});};const doc=await task.promise;return doc.numPages;})(),fail]);
  await Promise.race([task.destroy(),fail]);task=null;
  parent.postMessage(response(request,pages),parentOrigin);
 }catch{parent.postMessage({version:VERSION,type:"error",requestId:request.requestId,documentId:request.documentId,code:"PROCESSING"},parentOrigin);}
 finally{clearTimeout(timer);if(task)void task.destroy().catch(()=>{});worker?.destroy();port?.terminate();}
});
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
