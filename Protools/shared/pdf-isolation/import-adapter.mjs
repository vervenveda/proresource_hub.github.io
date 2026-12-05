import {VERSION,MAX_BYTES,validateRequest,validateReady,trusted,consume} from "./protocol.mjs";
import {PARENT_MS} from "./limits.mjs";
const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
const failure=code=>Object.assign(new Error(code),{code});
function originCheck(value,loopback){
 const u=new URL(value),parent=new URL(location.origin);
 if(u.origin!==value||u.origin===parent.origin)throw failure("ISOLATION");
 if(loopback===true&&u.protocol==="http:"&&parent.protocol==="http:"&&u.hostname==="127.0.0.1"&&parent.hostname==="127.0.0.1")return u.origin;
 if(u.protocol!=="https:"||parent.protocol!=="https:"||u.hostname===parent.hostname)throw failure("ISOLATION");
 return u.origin;
}
// The caller supplies an owner-approved, deployment-verified origin; this module does not certify hosting.
// No editor mutation, HTML interpretation, persistence, or network upload.
export async function extractPdf(file,{processorOrigin,signal,isCurrent,syntheticLoopback=false}={}){
 const origin=originCheck(processorOrigin,syntheticLoopback);
 if(typeof isCurrent!=="function")throw failure("IDENTITY");
 const current=()=>!signal?.aborted&&isCurrent()===true;
 if(!current())throw failure("CANCELLED");
 if(!(file instanceof Blob)||file.size<8||file.size>MAX_BYTES)throw failure("LIMIT");
 const bytes=await file.arrayBuffer();
 if(!current())throw failure("CANCELLED");
 const request={version:VERSION,type:"extract",requestId:randomId(),documentId:randomId(),bytes};
 if(!validateRequest(request))throw failure("INVALID_PDF");
 return new Promise((resolve,reject)=>{
  const frame=document.createElement("iframe");
  frame.title="Isolated PDF processor";frame.hidden=true;frame.setAttribute("sandbox","allow-scripts allow-same-origin");frame.referrerPolicy="no-referrer";
  let settled=false,sent=false,retry,timer;
  const hello={version:VERSION,type:"hello",requestId:request.requestId,documentId:request.documentId};
  function finish(error,result){
   if(settled)return;settled=true;clearInterval(retry);clearTimeout(timer);
   window.removeEventListener("message",message);window.removeEventListener("pagehide",cancel);signal?.removeEventListener("abort",cancel);
   if(error&&sent){try{frame.contentWindow?.postMessage({...hello,type:"cancel"},origin);}catch{}}
   frame.remove();error?reject(error):resolve(result);
  }
  function cancel(){finish(failure("CANCELLED"));}
  function ping(){
   try{if(!current())return cancel();if(!sent)frame.contentWindow?.postMessage(hello,origin);}catch{finish(failure("PROCESSING"));}
  }
  function message(event){
   try{
    if(!current())return cancel();
    if(!trusted(event,frame.contentWindow,origin))return;
    if(!sent){
     if(!validateReady(event.data,request))return;
     sent=true;frame.contentWindow.postMessage(request,origin,[bytes]);return;
    }
    const result=consume(event,frame.contentWindow,origin,request);
    if(!result)return;
    if(result.type==="error")return finish(failure(result.code));
    finish(null,{pages:result.pages,text:result.text});
   }catch{finish(failure("PROCESSING"));}
  }
  window.addEventListener("message",message);window.addEventListener("pagehide",cancel,{once:true});signal?.addEventListener("abort",cancel,{once:true});
  try{
   if(!current())return cancel();
   frame.src=origin+"/frame";document.body.append(frame);
   retry=setInterval(ping,100);timer=setTimeout(()=>finish(failure("TIMEOUT")),PARENT_MS+10000);ping();
  }catch{finish(failure("PROCESSING"));}
 });
}
