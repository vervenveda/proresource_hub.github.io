import {testFixture} from "/invalid-fixtures.mjs";
import {consume,VERSION,validateRequest} from "/protocol.mjs";
import {PARENT_MS} from "/limits.mjs";
const frame=document.querySelector("iframe"),childOrigin=new URL(frame.src).origin;
const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
const status=document.querySelector("#communication");
let pending=null,started=false;
function cancel(reason){
 if(!pending)return;
 const {requestId,documentId,timer}=pending;clearTimeout(timer);pending=null;
 frame.contentWindow.postMessage({version:VERSION,type:"cancel",requestId,documentId},childOrigin);
 status.textContent=reason;
 // Removing the processing context is the parent-side hard stop.
 frame.remove();
}
document.querySelector("#cancel").addEventListener("click",()=>cancel("CANCELLED"));
document.querySelector("#switch").addEventListener("click",()=>cancel("SWITCHED"));
window.addEventListener("pagehide",()=>cancel("CANCELLED"));
window.addEventListener("message",event=>{
 const result=consume(event,frame.contentWindow,childOrigin,pending);
 if(!result)return;
 clearTimeout(pending.timer);pending=null;
 status.dataset.result=JSON.stringify(result);
 status.textContent=["result","text"].includes(result.type)?"PASS":result.code;
});
document.querySelector("#inspect").addEventListener("click",()=>{
 if(started)return;started=true;
 const request={version:VERSION,type:document.querySelector("#pages").value.startsWith("extract-")?"extract":"inspect",requestId:id(),documentId:id(),bytes:testFixture(document.querySelector("#pages").value).buffer};
 if(!validateRequest(request)){status.textContent="INVALID_PDF";return;}
 pending={type:request.type,requestId:request.requestId,documentId:request.documentId,timer:setTimeout(()=>cancel("TIMEOUT"),PARENT_MS)};
 status.dataset.requestId=request.requestId;status.dataset.documentId=request.documentId;
 frame.contentWindow.postMessage({...request,version:99},childOrigin);
 frame.contentWindow.postMessage(request,childOrigin,[request.bytes]);
 status.dataset.transferred=String(request.bytes.byteLength===0);
 status.textContent="RUNNING";
});
