import {MAX_CHARS} from "./limits.mjs";
import {MAX_PAGES} from "./protocol.mjs";
const fail=code=>Object.assign(new Error(code),{code});
export function reconstructPdf(result,filename){
 if(!result||!Number.isSafeInteger(result.pages)||result.pages<1||result.pages>MAX_PAGES||typeof result.text!=="string"||result.text.length>MAX_CHARS)throw fail("INVALID_RESULT");
 const text=result.text.replace(/\r\n?/g,"\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"");
 if(!text.trim())throw fail("NO_TEXT");
 // The extraction protocol does not distinguish paragraph breaks from page breaks.
 // Preserve line breaks rather than invent headings, tables or exact page boundaries.
 const title=String(filename||"Imported PDF").split(/[\\/]/).pop().replace(/\.pdf$/i,"").replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,160)||"Imported PDF";
 const escape=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 const html="<p>"+escape(text).replace(/\n/g,"<br>")+"</p>";
 return Object.freeze({title,text,html,pages:result.pages});
}
// A detached, text-only preview. Nothing is saved or applied to the editor here.
export function previewPdf(result,filename,{isCurrent,signal}={}){
 if(typeof isCurrent!=="function")throw fail("IDENTITY");
 const draft=reconstructPdf(result,filename);
 const current=()=>!signal?.aborted&&isCurrent()===true;
 if(!current())return Promise.resolve(null);
 return new Promise((resolve,reject)=>{
  const dialog=document.createElement("dialog");
  dialog.setAttribute("aria-label","Review PDF import");
  const heading=document.createElement("h2");heading.textContent="Review PDF import";
  const title=document.createElement("p");title.textContent=draft.title+" · "+draft.pages+" PDF page(s)";
  const note=document.createElement("p");note.textContent="Editable text only. Images, tables, columns, fonts and exact page layout may not be preserved. Review the reading order before importing.";
  const content=document.createElement("textarea");content.readOnly=true;content.rows=12;content.cols=60;content.setAttribute("aria-label","Recovered PDF text");content.dir="auto";content.value=draft.text;
  const cancelButton=document.createElement("button");cancelButton.type="button";cancelButton.textContent="Cancel";cancelButton.autofocus=true;
  const approve=document.createElement("button");approve.type="button";approve.textContent="Approve editable text";
  dialog.append(heading,title,note,content,cancelButton,approve);
  let done=false,timer;
  function finish(value,error){
   if(done)return;done=true;clearInterval(timer);
   signal?.removeEventListener("abort",cancel);window.removeEventListener("pagehide",cancel);
   if(dialog.open)dialog.close();dialog.remove();error?reject(error):resolve(value);
  }
  function cancel(){finish(null);}
  function check(){try{if(!current())cancel();}catch(e){finish(null,e);}}
  cancelButton.addEventListener("click",cancel);dialog.addEventListener("cancel",e=>{e.preventDefault();cancel();});
  dialog.addEventListener("close",cancel);
  approve.addEventListener("click",()=>{try{finish(current()?draft:null);}catch(e){finish(null,e);}});
  signal?.addEventListener("abort",cancel,{once:true});window.addEventListener("pagehide",cancel,{once:true});
  try{if(!current())return cancel();document.body.append(dialog);dialog.showModal();timer=setInterval(check,100);}catch(e){finish(null,e);}
 });
}
