import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {validateOrigins} from "./prose-pdf-production-server.mjs";
import {chromium} from "playwright";
const {parent,child}=validateOrigins(process.env.PROSE_PARENT_ORIGIN,process.env.PROSE_PROCESSOR_ORIGIN);
const root=new URL("../",import.meta.url),shared="Protools/shared/pdf-isolation/",vendor="Protools/shared/vendor/pdfjs/6.5.438/legacy/build/";
const modulePath="/frame.mjs?parent="+encodeURIComponent(parent);
const common="default-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none';";
const frameCsp=common+" script-src 'self'; worker-src 'self'; frame-src 'none'; frame-ancestors "+parent+";";
const workerCsp=common+" script-src 'self'; worker-src 'none'; frame-ancestors 'none';";
const routes=new Map([[modulePath,[shared+"frame.mjs",frameCsp]],...["limits.mjs","protocol.mjs","fixture.mjs"].map(n=>["/"+n,[shared+n,frameCsp]]),["/probe.mjs",[shared+"probe.mjs",workerCsp]],["/engine/pdf.mjs",[vendor+"pdf.mjs",frameCsp]],["/engine/pdf.worker.mjs",[vendor+"pdf.worker.mjs",workerCsp]]]);
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
async function fetchExact(path,method="GET"){
 const r=await fetch(child+path,{method,redirect:"error",signal:AbortSignal.timeout(15000)});
 assert.equal(r.url,child+path);assert(!r.headers.has("set-cookie"),"Processor must not set cookies");
 return r;
}
function headers(r,csp,type){
 assert.equal(r.headers.get("content-security-policy"),csp);
 assert.equal(r.headers.get("cache-control"),"no-store");
 assert.equal(r.headers.get("x-content-type-options"),"nosniff");
 assert.equal(r.headers.get("referrer-policy"),"no-referrer");
 assert.equal(r.headers.get("content-type"),type);
}
const frame=await fetchExact("/frame");assert.equal(frame.status,200);headers(frame,frameCsp,"text/html; charset=utf-8");
const expectedHtml='<!doctype html><meta charset="utf-8"><title>PROSE isolated processor</title><p id="status">RUNNING</p><script type="module" src="'+modulePath+'"></script>';
assert.equal(await frame.text(),expectedHtml);
for(const [path,[local,csp]] of routes){
 const r=await fetchExact(path);assert.equal(r.status,200,path);headers(r,csp,"text/javascript; charset=utf-8");
 assert.equal(hash(Buffer.from(await r.arrayBuffer())),hash(await readFile(new URL(local,root))),path+" byte identity");
}
for(const path of ["/","/parent.mjs","/invalid-fixtures.mjs","/blocked-probe","/frame?unexpected=1","/frame.mjs?parent="+encodeURIComponent(child)]){
 const r=await fetchExact(path);assert.equal(r.status,404,path);await r.body?.cancel();
}
const post=await fetchExact("/frame","POST");assert.equal(post.status,405);await post.body?.cancel();
console.log("PASS: live HTTPS headers, exact committed assets, fixed routes, upload rejection");
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({serviceWorkers:"block"});
 const allowed=new Set([child+"/frame",...[...routes.keys()].map(p=>child+p)]);
 const unexpected=[];
 // Synthetic parent document only; actual processor responses are never intercepted or replaced.
 const harnessUrl=parent+"/__prose_pdf_commissioning_synthetic__";
 await context.route("**/*",route=>{
  const url=route.request().url();
  if(url===harnessUrl)return route.fulfill({contentType:"text/html",body:"<!doctype html><meta charset=utf-8><title>Synthetic commissioning parent</title>"});
  if(!allowed.has(url)){unexpected.push(url);return route.abort();}
  return route.continue();
 });
 const page=await context.newPage();await page.goto(harnessUrl);
 const protocol=await readFile(new URL(shared+"protocol.mjs",root),"utf8");
 const limits=await readFile(new URL(shared+"limits.mjs",root),"utf8");
 const adapter=await readFile(new URL(shared+"import-adapter.mjs",root),"utf8");
 const fixture=await readFile(new URL(shared+"fixture.mjs",root),"utf8");
 const result=await page.evaluate(async ({child,protocol,limits,adapter,fixture})=>{
  const urls=[];const mod=s=>{const u=URL.createObjectURL(new Blob([s],{type:"text/javascript"}));urls.push(u);return u;};
  try{
   const l=mod(limits),p=mod(protocol.replace("./limits.mjs",l));
   const a=mod(adapter.replace("./protocol.mjs",p).replace("./limits.mjs",l));
   const {extractPdf}=await import(a),{fixture:make}=await import(mod(fixture));
   localStorage.setItem("synthetic-commissioning-marker","preserved");
   const file=new Blob([make(2,true)],{type:"application/pdf"});
   const options={processorOrigin:child,isCurrent:()=>true};
   const text=await extractPdf(file,options);
   const controller=new AbortController();
   const pending=extractPdf(file,{...options,signal:controller.signal});controller.abort();
   const cancelled=await pending.then(()=>null,e=>e.code);
   const blank=await extractPdf(new Blob([make(1)]),options).then(()=>null,e=>e.code);
   return {text,cancelled,blank,frames:document.querySelectorAll("iframe").length,marker:localStorage.getItem("synthetic-commissioning-marker")};
  }finally{for(const u of urls)URL.revokeObjectURL(u);localStorage.removeItem("synthetic-commissioning-marker");}
 },{child,protocol,limits,adapter,fixture});
 assert.equal(result.text.pages,2);assert.equal(result.text.text.match(/PROSE synthetic text/g)?.length,2);
 assert.equal(result.cancelled,"CANCELLED");assert.equal(result.blank,"NO_TEXT");assert.equal(result.frames,0);assert.equal(result.marker,"preserved");
 assert.deepEqual(unexpected,[]);
 console.log("PASS: live processor synthetic browser extraction, readiness, blank outcome, cancellation and cleanup");
 console.log("LIMITATION: synthetic parent at approved origin, not live editorial page; browser route interception is supplemental and not proof of all possible network egress.");
}finally{await browser.close();}
