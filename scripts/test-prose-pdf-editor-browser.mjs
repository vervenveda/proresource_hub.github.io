import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
import {createProcessor} from "./prose-pdf-production-server.mjs";
import {testFixture} from "../Protools/shared/pdf-isolation/invalid-fixtures.mjs";
const parent="https://editor.example.test",child="https://processor.example.test";
const base="/proresource_hub.github.io/",dir="Protools/PROSE/Editorial Suite/",entry=dir+"editingsuite_index.html";
const root=new URL("../",import.meta.url);
const paths=new Set([entry,dir+"editorial-suite_core.html",...["transaction","preview","import-adapter","protocol","limits"].map(n=>"Protools/shared/pdf-isolation/"+n+".mjs")]);
const releaseMarker="const pdfReleaseOrigin = null;";
const loader=await readFile(new URL(entry,root),"utf8");
assert.equal(loader.split(releaseMarker).length,2,"Production PDF gate must remain disabled");
const candidate=loader.replace(releaseMarker,"const pdfReleaseOrigin = "+JSON.stringify(child)+";");
const processor=createProcessor({parentOrigin:parent,childOrigin:child});
await new Promise((resolve,reject)=>{processor.once("error",reject);processor.listen(0,"127.0.0.1",resolve);});
const local="http://127.0.0.1:"+processor.address().port;
const childPaths=new Set(["/frame","/frame.mjs?parent="+encodeURIComponent(parent),"/limits.mjs","/protocol.mjs","/fixture.mjs","/probe.mjs","/engine/pdf.mjs","/engine/pdf.worker.mjs"]);
let browser;
try{
 browser=await chromium.launch();
 const context=await browser.newContext({serviceWorkers:"block"});
 const unexpected=[],alerts=[],errors=[],loaded=new Set();
 // Browser-only synthetic HTTPS origins. Real processor service generates all child responses.
 // No external host, TLS bypass, production configuration change or real user files.
 await context.route("**/*",async route=>{
  const u=new URL(route.request().url()),path=decodeURIComponent(u.pathname).slice(base.length);
  if(route.request().method()!=="GET"){unexpected.push(route.request().method()+" "+u.href);return route.abort();}
  if(u.origin===child&&childPaths.has(u.pathname+u.search)){
   const response=await fetch(local+u.pathname+u.search,{headers:{Host:new URL(child).host},redirect:"error"});
   const headers=Object.fromEntries(response.headers);
   delete headers["transfer-encoding"];delete headers["connection"];delete headers["keep-alive"];
   loaded.add(u.pathname);
   return route.fulfill({status:response.status,headers,body:Buffer.from(await response.arrayBuffer())});
  }
  if(u.origin===parent&&paths.has(path)){
   loaded.add(path);
   return route.fulfill({contentType:path.endsWith(".mjs")?"text/javascript; charset=utf-8":"text/html; charset=utf-8",body:path===entry?candidate:await readFile(new URL(path,root))});
  }
  if(u.origin==="https://vervenveda.com"&&/^\/assets\/(vnv-333-ticker|vnv-ticker-autopopulate|vnv-header-autopopulate|khaemenes-campus-phrases|khaemenes-interlingual-core|vnv-language|vnv-class-tools-toolbar|vnv-ecosystem-toolbar)\.js$/.test(u.pathname))return route.fulfill({contentType:"text/javascript",body:"/* synthetic shell */"});
  if(u.origin===parent&&u.pathname===base+"templates/mini-cloud.json")return route.fulfill({contentType:"application/json",body:'{"schema":"prose-template-mini-cloud","sources":[{"manifest":"manifest.json"}],"extensions":[]}'});
  if(u.origin===parent&&u.pathname===base+"templates/manifest.json")return route.fulfill({contentType:"application/json",body:'{"templates":[]}'});
  if(u.origin===parent&&u.pathname==="/favicon.ico")return route.fulfill({status:204,body:""});
  unexpected.push(u.href);return route.abort();
 });
 const page=await context.newPage();
 page.on("pageerror",e=>errors.push(e.message));
 page.on("dialog",async d=>{alerts.push(d.message());await d.dismiss();});
 await page.goto(parent+base+entry);
 await page.waitForFunction(()=>document.querySelector("#prose-import-document-file")?.onchange);
 const input=page.locator("#prose-import-document-file");
 assert.match(await input.getAttribute("accept"),/\.pdf/);
 const csp=await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
 assert(csp.includes("frame-src "+child+";"));
 const active=()=>page.evaluate(()=>localStorage.getItem("prose_suite_v1_doc"));
 const library=()=>page.evaluate(()=>localStorage.getItem("prose_suite_v1_docs"));
 const title=()=>page.locator("#prose-title").inputValue();
 await input.setInputFiles({name:"Original.txt",mimeType:"text/plain",buffer:Buffer.from("Preserve this manuscript.")});
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem("prose_suite_v1_doc")||"null")?.title==="Original");
 const before=await active(),beforeLibrary=await library(),oldId=String(JSON.parse(before).docId);
 const upload=(name,kind)=>input.setInputFiles({name:name+".pdf",mimeType:"application/pdf",buffer:Buffer.from(testFixture(kind))});
 const dialog=page.getByRole("dialog",{name:"Review PDF import"});
 await upload("Cancelled","extract-text");await dialog.waitFor({timeout:30000});
 assert.match(await dialog.getByRole("textbox").inputValue(),/PROSE synthetic text/);
 assert.equal(await active(),before);assert.equal(await library(),beforeLibrary);
 await dialog.getByRole("button",{name:"Cancel",exact:true}).click();await dialog.waitFor({state:"detached"});
 assert.equal(await title(),"Original");assert.equal(await active(),before);assert.equal(await library(),beforeLibrary);
 for(const [kind,pattern] of [["nonpdf",/INVALID_PDF/],["encrypted",/PASSWORD_REQUIRED/],["extract-empty",/NO_TEXT/],["broken",/INVALID_PDF|PROCESSING/],["101",/LIMIT/]]){
  await upload("Rejected-"+kind,kind);
  await expectAlert(pattern);
  assert.equal(await active(),before);assert.equal(await library(),beforeLibrary);assert.equal(await title(),"Original");
 }
 async function expectAlert(pattern){
  for(let i=0;i<700&&!alerts.length;i++)await page.waitForTimeout(50);
  assert.match(alerts.shift()||"",pattern);
  await page.waitForFunction(()=>!document.querySelector('iframe[title="Isolated PDF processor"]'));
 }
 await upload("Imported","extract-text");await dialog.waitFor({timeout:30000});
 assert.equal((await dialog.getByRole("textbox").inputValue()).match(/PROSE synthetic text/g)?.length,2);
 await dialog.getByRole("button",{name:"Approve editable text"}).click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem("prose_suite_v1_doc")||"null")?.title==="Imported");
 const saved=JSON.parse(await active()),records=JSON.parse(await library());
 assert.notEqual(String(saved.docId),oldId);
 assert.deepEqual(records[oldId],JSON.parse(beforeLibrary)[oldId]);assert.deepEqual(records[saved.docId],saved);
 assert.equal((await page.locator("#prose-editor").textContent()).match(/PROSE synthetic text/g)?.length,2);
 await page.reload();await page.waitForFunction(()=>document.querySelector("#prose-title")?.value==="Imported");
 assert.equal((await page.locator("#prose-editor").textContent()).match(/PROSE synthetic text/g)?.length,2);
 assert.equal(await page.locator('iframe[title="Isolated PDF processor"]').count(),0);
 for(const path of paths)assert(loaded.has(path),"Missing editor module "+path);
 assert(loaded.has("/engine/pdf.worker.mjs"),"Real PDF worker not loaded");
 assert.deepEqual(alerts,[]);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log("PASS: canonical candidate editor, real PDF worker, approval/cancel, invalid/encrypted/blank/oversized rejection, original preservation, library and reload");
}finally{await browser?.close();await new Promise(resolve=>processor.close(resolve));}
