import assert from "node:assert/strict";
import {chromium} from "playwright";
import {startHarness} from "./prose-pdf-isolation-server.mjs";
const harness=await startHarness();let browser;
try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({serviceWorkers:"block"});
  const allowed=new Set([harness.parentOrigin+"/",...["/frame","/frame.mjs","/probe.mjs","/engine/pdf.mjs","/engine/pdf.worker.mjs"].map(p=>harness.childOrigin+p)]);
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
  assert.equal(harness.blockedHits(),0);
  assert.deepEqual(unexpected,[]);
  console.log("PASS: synthetic one-page PDF; distinct origin; parent storage denied; frame and probe worker fetch blocked; explicit PDF worker.");
}finally{await browser?.close();await harness.close();}
