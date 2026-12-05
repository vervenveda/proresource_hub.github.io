import assert from "node:assert/strict";
import {commitPdfDraft,createPdfImporter} from "../Protools/shared/pdf-isolation/transaction.mjs";
const key="library",original=JSON.stringify({old:{docId:"old",content:"original",metadata:{unknown:true}}});
function setup(){
 const map=new Map([[key,original],["active","old"],["recents","unchanged"]]);
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const draft={pages:1,text:"<script>literal</script>",title:"PDF"};
 return {map,storage,draft,libraryKey:key,normalizeDoc:d=>d,isCurrent:()=>true,makeId:()=>"new"};
}
let o=setup();const doc=commitPdfDraft(o);assert.equal(doc.docId,"new");assert(doc.content.includes("&lt;script&gt;"));assert.deepEqual(JSON.parse(o.map.get(key)).old,JSON.parse(original).old);assert.equal(o.map.get("active"),"old");assert.equal(o.map.get("recents"),"unchanged");
for(const [code,alter] of [["LIBRARY_FULL",o=>o.maxDocuments=1],["ID_COLLISION",o=>o.makeId=()=>"old"],["STALE",o=>o.isCurrent=()=>false],["STORAGE_WRITE",o=>o.storage.setItem=()=>{throw Error("quota");}]]){
 o=setup();alter(o);assert.throws(()=>commitPdfDraft(o),{code});assert.equal(o.map.get(key),original);
}
o=setup();o.map.set(key,"broken");assert.throws(()=>commitPdfDraft(o),{code:"LIBRARY_INVALID"});assert.equal(o.map.get(key),"broken");
o=setup();let reads=0;o.storage.getItem=k=>++reads===1?original:original+" ";assert.throws(()=>commitPdfDraft(o),{code:"STALE"});
const result={pages:1,text:"test"},file={name:"PDF.pdf"};
o=setup();let saved=0;
const cancel=createPdfImporter({extract:async()=>result,preview:async()=>null});
assert.equal(await cancel(file,{...o,protectCurrent:()=>{saved++;return true;}}),null);assert.equal(saved,0);assert.equal(o.map.get(key),original);
let approve;const importer=createPdfImporter({extract:async()=>result,preview:()=>new Promise(r=>approve=r)});
const options={...o,protectCurrent:()=>true};
const pending=importer(file,options);await Promise.resolve();await assert.rejects(importer(file,options),{code:"BUSY"});approve(o.draft);assert.equal((await pending).docId,"new");
o=setup();const denied=createPdfImporter({extract:async()=>result,preview:async()=>o.draft});await assert.rejects(denied(file,{...o,protectCurrent:()=>false}),{code:"CURRENT_SAVE"});assert.equal(o.map.get(key),original);
o=setup();let current=true;const stale=createPdfImporter({extract:async()=>result,preview:async()=>{current=false;return o.draft;}});await assert.rejects(stale(file,{...o,isCurrent:()=>current,protectCurrent:()=>true}),{code:"STALE"});assert.equal(o.map.get(key),original);
console.log("PASS: single-key library commit, original preservation, quota, capacity, collision, cancel, duplicate and stale import");
