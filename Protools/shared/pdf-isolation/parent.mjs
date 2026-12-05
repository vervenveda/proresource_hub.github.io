import {testFixture} from "/invalid-fixtures.mjs";
import {consume,VERSION,validateRequest,validateReady,trusted} from "/protocol.mjs";
import {PARENT_MS} from "/limits.mjs";
const frame=document.querySelector("iframe"),childOrigin=new URL(frame.src).origin;
const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
const status=document.querySelector("#communication");
let pending=null,started=false;
function cancel(reason){
 if(!pending)return;
 const {requestId,documentId,timer,retry}=pending;clearTimeout(timer);clearInterval(retry);pending=null;
 frame.contentWindow.postMessage({version:VERSION,type:"cancel",requestId,documentId},childOrigin);
 status.textContent=reason;
 // Removing the processing context is the parent-side hard stop.
 frame.remove();
}
document.querySelector("#cancel").addEventListener("click",()=>cancel("CANCELLED"));
document.querySelector("#switch").addEventListener("click",()=>cancel("SWITCHED"));
window.addEventListener("pagehide",()=>cancel("CANCELLED"));
window.addEventListener("message",event=>{
 if(pending&&!pending.sent&&trusted(event,frame.contentWindow,childOrigin)&&validateReady(event.data,pending)){
  clearInterval(pending.retry);pending.sent=true;
  const request=pending.request;
  frame.contentWindow.postMessage({...request,version:99},childOrigin);
  frame.contentWindow.postMessage(request,childOrigin,[request.bytes]);
  status.dataset.transferred=String(request.bytes.byteLength===0);
  return;
 }
 if(!pending?.sent)return;
 const result=consume(event,frame.contentWindow,childOrigin,pending);
 if(!result)return;
 clearTimeout(pending.timer);clearInterval(pending.retry);pending=null;
 status.dataset.result=JSON.stringify(result);
 status.textContent=["result","text"].includes(result.type)?"PASS":result.code;
});
document.querySelector("#inspect").addEventListener("click",()=>{
 if(started)return;started=true;
 const request={version:VERSION,type:document.querySelector("#pages").value.startsWith("extract-")?"extract":"inspect",requestId:id(),documentId:id(),bytes:testFixture(document.querySelector("#pages").value).buffer};
 if(!validateRequest(request)){status.textContent="INVALID_PDF";return;}
 const hello={version:VERSION,type:"hello",requestId:request.requestId,documentId:request.documentId};
 const ping=()=>frame.contentWindow?.postMessage(hello,childOrigin);
 pending={type:request.type,requestId:request.requestId,documentId:request.documentId,request,sent:false,retry:setInterval(ping,100),timer:setTimeout(()=>cancel("TIMEOUT"),PARENT_MS)};
 status.dataset.requestId=request.requestId;status.dataset.documentId=request.documentId;
 ping();
 status.textContent="RUNNING";
});
