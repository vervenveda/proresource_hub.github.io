import {getDocument,PDFWorker,version} from "/engine/pdf.mjs";
const status=document.querySelector("#status");
function fixture(){
  const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> /Contents 4 0 R >>","<< /Length 0 >>\nstream\n\nendstream"];
  let pdf="%PDF-1.4\n";const offsets=[0];
  for(const [i,obj] of objects.entries()){offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";}
  const xref=pdf.length;pdf+="xref\n0 5\n0000000000 65535 f \n";
  for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,"0")+" 00000 n \n";
  pdf+="trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
  return new TextEncoder().encode(pdf);
}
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
    status.textContent="PASS";status.dataset.result=JSON.stringify(result);
  }catch(e){status.textContent="FAIL";status.dataset.error=String(e?.message||e);}
  finally{clearTimeout(timer);probe?.terminate();if(task)void task.destroy().catch(()=>{});worker?.destroy();port?.terminate();}
}
void run();
