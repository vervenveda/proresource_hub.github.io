import assert from "node:assert/strict";
import {chromium} from "playwright";
import {startHarness} from "./prose-pdf-isolation-server.mjs";
const harness=await startHarness();let browser;
try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({serviceWorkers:"block"});
  const allowed=new Set([...["/","/parent.mjs","/protocol.mjs","/fixture.mjs","/limits.mjs","/invalid-fixtures.mjs","/import-adapter.mjs"].map(p=>harness.parentOrigin+p),...["/frame","/frame.mjs?parent="+encodeURIComponent(harness.parentOrigin),"/protocol.mjs","/fixture.mjs","/limits.mjs","/probe.mjs","/engine/pdf.mjs","/engine/pdf.worker.mjs"].map(p=>harness.childOrigin+p)]);
  const unexpected=[];
  await context.route("**/*",route=>{const url=route.request().url();if(!allowed.has(url)){unexpected.push(url);return route.abort();}return route.continue();});
  const page=await context.newPage();
  await page.goto(harness.parentOrigin+"/");
  const status=page.frameLocator("iframe").locator("#status");
  await status.waitFor({state:"attached"});
  await page.waitForFunction(()=>true);
  const child=page.frames().find(f=>f.url()===harness.childOrigin+"/frame");
  assert(child,"Missing distinct processing origin");
  await child.waitForFunction(()=>["PASS","FAIL"].includes(document.querySelector("#status")?.textContent),{},{timeout:20000});
  assert.equal(await status.textContent(),"PASS",await status.getAttribute("data-error")||"Fixture failed");
  const result=JSON.parse(await status.getAttribute("data-result"));
  assert.deepEqual(result,{version:"6.5.438",storageDenied:true,frameFetchDenied:true,workerFetchDenied:true,realWorker:true,pages:1});
  await page.locator("#inspect").click();
  await page.waitForFunction(()=>["PASS","FAIL"].includes(document.querySelector("#communication").textContent),{},{timeout:20000});
  const comm=page.locator("#communication");assert.equal(await comm.textContent(),"PASS");
  const reply=JSON.parse(await comm.getAttribute("data-result"));
  assert.equal(reply.pages,1);assert.equal(reply.requestId,await comm.getAttribute("data-request-id"));assert.equal(reply.documentId,await comm.getAttribute("data-document-id"));assert.equal(await comm.getAttribute("data-transferred"),"true");
  assert.equal(await status.getAttribute("data-cleanup"),"terminated");
  async function fresh(){
   await page.reload();
   const f=page.frames().find(f=>f.url()===harness.childOrigin+"/frame");
   await f.waitForFunction(()=>document.querySelector("#status")?.textContent==="PASS");
  }
  await fresh();
  await page.locator("#pages").selectOption("101");
  await page.locator("#inspect").click();
  await page.waitForFunction(()=>document.querySelector("#communication").textContent==="LIMIT");
  assert.equal(await page.frameLocator("iframe").locator("#status").getAttribute("data-cleanup"),"terminated");
  for(const [button,expected] of [["#cancel","CANCELLED"],["#switch","SWITCHED"]]){
   await fresh();
   await page.evaluate(button=>{document.querySelector("#inspect").click();document.querySelector(button).click();},button);
   assert.equal(await page.locator("#communication").textContent(),expected);
   assert.equal(await page.locator("iframe").count(),0);
  }
  await page.evaluate(()=>localStorage.setItem("prose-synthetic-manuscript","preserved"));
  for(const [kind,expected] of [["nonpdf",["INVALID_PDF"]],["badheader",["INVALID_PDF"]],["truncated",["INVALID_PDF","PROCESSING"]],["broken",["INVALID_PDF","PROCESSING"]],["encrypted",["PASSWORD_REQUIRED"]]]){
   await fresh();
   await page.locator("#pages").selectOption(kind);
   await page.locator("#inspect").click();
   await page.waitForFunction(()=>!["READY","RUNNING"].includes(document.querySelector("#communication").textContent),{},{timeout:20000});
   const state=await page.locator("#communication").textContent();
   assert(expected.includes(state),kind+": "+state);
   if(kind==="nonpdf"||kind==="badheader")assert.equal(await page.frameLocator("iframe").locator("#status").getAttribute("data-cleanup"),null);
   else assert.equal(await page.frameLocator("iframe").locator("#status").getAttribute("data-cleanup"),"terminated");
   assert.equal(await page.evaluate(()=>localStorage.getItem("prose-synthetic-manuscript")),"preserved");
  }
  await fresh();
  await page.locator("#inspect").click();
  await page.waitForFunction(()=>document.querySelector("#communication").textContent==="PASS");
  assert.equal(await page.evaluate(()=>localStorage.getItem("prose-synthetic-manuscript")),"preserved");
  console.log("PASS: invalid signatures, truncated/broken PDF, password-required PDF, cleanup and fresh-frame recovery");
  for(const [kind,state] of [["extract-text","PASS"],["extract-empty","NO_TEXT"]]){
   await fresh();await page.locator("#pages").selectOption(kind);await page.locator("#inspect").click();
   await page.waitForFunction(()=>!["READY","RUNNING"].includes(document.querySelector("#communication").textContent));
   assert.equal(await comm.textContent(),state);
   const reply=JSON.parse(await comm.getAttribute("data-result"));
   if(kind==="extract-text"){assert.equal(reply.type,"text");assert.equal(reply.pages,2);assert.equal(reply.text.trim().split(/\s*\n\s*\n\s*/).length,2);assert.equal(reply.text.match(/PROSE synthetic text/g)?.length,2);}
   else assert.equal(reply.code,"NO_TEXT");
   assert.equal(await page.frameLocator("iframe").locator("#status").getAttribute("data-cleanup"),"terminated");
  }
  await fresh();
  const adapterResult=await page.evaluate(async origin=>{
   const {extractPdf}=await import("/import-adapter.mjs");
   const {fixture}=await import("/fixture.mjs");
   const file=new Blob([fixture(2,true)],{type:"application/pdf"});
   const options={processorOrigin:origin,syntheticLoopback:true,isCurrent:()=>true};
   const before=document.querySelectorAll("iframe").length;
   const result=await extractPdf(file,options);
   const after=document.querySelectorAll("iframe").length;
   const controller=new AbortController();const pending=extractPdf(file,{...options,signal:controller.signal});controller.abort();
   const cancelled=await pending.then(()=>null,e=>e.code);
   const invalid=await extractPdf(new Blob(["not a pdf"]),options).then(()=>null,e=>e.code);
   const same=await extractPdf(file,{...options,processorOrigin:location.origin}).then(()=>null,e=>e.code);
   return {result,before,after,cancelled,invalid,same,final:document.querySelectorAll("iframe").length};
  },harness.childOrigin);
  assert.equal(adapterResult.result.pages,2);assert.equal(adapterResult.result.text.match(/PROSE synthetic text/g)?.length,2);
  assert.equal(adapterResult.before,adapterResult.after);assert.equal(adapterResult.before,adapterResult.final);
  assert.equal(adapterResult.cancelled,"CANCELLED");assert.equal(adapterResult.invalid,"INVALID_PDF");assert.equal(adapterResult.same,"ISOLATION");
  assert.equal(harness.blockedHits(),0);
  assert.deepEqual(unexpected,[]);
  console.log("PASS: synthetic one-page PDF; distinct origin; parent storage denied; frame and probe worker fetch blocked; explicit PDF worker.");
}finally{await browser?.close();await harness.close();}
