import {reconstructPdf,previewPdf} from "./preview.mjs";
import {extractPdf} from "./import-adapter.mjs";
const fail=code=>Object.assign(new Error(code),{code});
// Commit only the library key. Do not change the active document, recents or editor
// until the new record is durably accepted. Storage.setItem is atomic for one key,
// not a cross-tab transaction; the caller must prevent competing workspace writers.
export function commitPdfDraft({storage,libraryKey,draft,normalizeDoc,isCurrent,maxDocuments=100,makeId=()=>crypto.randomUUID()}){
 if(typeof isCurrent!=="function"||!isCurrent())throw fail("STALE");
 const checked=reconstructPdf({pages:draft.pages,text:draft.text},draft.title+".pdf");
 const previous=storage.getItem(libraryKey);
 let library;
 try{library=previous===null?{}:JSON.parse(previous);}catch{throw fail("LIBRARY_INVALID");}
 if(!library||typeof library!=="object"||Array.isArray(library))throw fail("LIBRARY_INVALID");
 for(const [key,value] of Object.entries(library)){
  if(!value||typeof value!=="object"||Array.isArray(value)||String(value.docId)!==key)throw fail("LIBRARY_INVALID");
 }
 if(Object.keys(library).length>=maxDocuments)throw fail("LIBRARY_FULL");
 const id=makeId();
 if(typeof id!=="string"||!/^[a-zA-Z0-9-]{1,120}$/.test(id)||["constructor","prototype","__proto__"].includes(id)||Object.hasOwn(library,id))throw fail("ID_COLLISION");
 const now=new Date().toISOString();
 const doc=normalizeDoc({docId:id,createdAt:now,updatedAt:now,title:checked.title,content:checked.html});
 if(!doc||String(doc.docId)!==id||typeof doc.content!=="string"||!doc.content.trim())throw fail("NORMALIZATION");
 const next=JSON.stringify({...library,[id]:doc});
 if(!isCurrent()||storage.getItem(libraryKey)!==previous)throw fail("STALE");
 try{storage.setItem(libraryKey,next);}catch{throw fail("STORAGE_WRITE");}
 if(storage.getItem(libraryKey)!==next)throw fail("STORAGE_UNVERIFIED");
 return doc;
}
// One operation per editor instance, no mutation before explicit approval.
export function createPdfImporter({extract=extractPdf,preview=previewPdf,commit=commitPdfDraft}={}){
 let busy=false;
 return async function importPdf(file,options){
  if(busy)throw fail("BUSY");
  busy=true;
  try{
   const current=()=>!options.signal?.aborted&&options.isCurrent()===true;
   if(!current())throw fail("STALE");
   const result=await extract(file,{processorOrigin:options.processorOrigin,isCurrent:current,signal:options.signal});
   if(!current())throw fail("STALE");
   const draft=await preview(result,file.name,{isCurrent:current,signal:options.signal});
   if(!draft)return null;
   if(!current())throw fail("STALE");
   // Existing manuscript must be protected before writing the new library entry.
   if(options.protectCurrent()!==true)throw fail("CURRENT_SAVE");
   if(!current())throw fail("STALE");
   return commit({...options,draft,isCurrent:current});
  }finally{busy=false;}
 };
}
