import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
import {docx,png,marker} from "./prose-docx-fixtures.mjs";
import {openWordArchive} from "../Protools/shared/sixbit-docx-media.v1.mjs";
const base="/proresource_hub.github.io/",dir="Protools/PROSE/Editorial Suite/",entry=dir+"editingsuite_index.html";
const modules=["sixbit-docx-media.v1.mjs","sixbit-prose-image-adapter.v1.mjs","sixbit-image-core.v1.mjs"].map(n=>"Protools/shared/"+n);
const files=new Set([entry,dir+"editorial-suite_core.html",...modules]);
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,"http://localhost").pathname).slice(base.length);
  if(req.method!=="GET"||!files.has(path)){res.writeHead(404);return res.end();}
  res.writeHead(200,{"Content-Type":path.endsWith(".mjs")?"text/javascript; charset=utf-8":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  res.end(await readFile(new URL("../"+path,import.meta.url)));
 }catch{res.writeHead(500);res.end();}
});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
const origin="http://127.0.0.1:"+server.address().port,route=origin+base+entry;
let browser;
try{
 browser=await chromium.launch();
 const context=await browser.newContext({acceptDownloads:true,serviceWorkers:"block"});
 const unexpected=[],loaded=new Set(),violations=[],alerts=[],errors=[];
 // Deliberately stub public shell scripts and template manifests, not editor code or its policy.
 await context.route("**/*",async r=>{
  const url=new URL(r.request().url());
  if(url.origin===origin&&files.has(decodeURIComponent(url.pathname).slice(base.length)))return r.continue();
  if(url.origin==="https://vervenveda.com"&&/^\/assets\/(vnv-333-ticker|vnv-ticker-autopopulate|vnv-header-autopopulate|khaemenes-campus-phrases|khaemenes-interlingual-core|vnv-language|vnv-class-tools-toolbar|vnv-ecosystem-toolbar)\.js$/.test(url.pathname))return r.fulfill({status:200,contentType:"text/javascript",body:"/* isolated shell stub */"});
  if(url.origin===origin&&url.pathname===base+"templates/mini-cloud.json")return r.fulfill({status:200,contentType:"application/json",body:JSON.stringify({schema:"prose-template-mini-cloud",sources:[{manifest:"manifest.json"}],extensions:[]})});
  if(url.origin===origin&&url.pathname===base+"templates/manifest.json")return r.fulfill({status:200,contentType:"application/json",body:'{"templates":[]}'});
  if(url.origin===origin&&url.pathname==="/favicon.ico")return r.fulfill({status:204,body:""});
  unexpected.push(url.origin+url.pathname);return r.abort();
 });
 const page=await context.newPage();
 page.on("response",r=>{if(r.status()===200)loaded.add(decodeURIComponent(new URL(r.url()).pathname));});
 page.on("pageerror",e=>errors.push(e.message));
 page.on("dialog",async d=>{if(d.type()==="confirm")await d.accept();else{alerts.push(d.message());await d.dismiss();}});
 await page.addInitScript(()=>{document.addEventListener("securitypolicyviolation",e=>{(window.__proseCspViolations??=[]).push({directive:e.effectiveDirective,blocked:e.blockedURI});});});
 await page.goto(route);
 await page.locator("#prose-editor").waitFor();
 await page.waitForFunction(()=>document.querySelector("#prose-import-document-file")?.onchange&&document.querySelector("#prose-export-docx")?.onclick);
 const input=page.locator("#prose-import-document-file");
 const mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
 async function importFile(name,buffer){await input.setInputFiles({name,mimeType:mime,buffer});await page.waitForFunction(title=>document.querySelector("#prose-title").value===title,name.replace(/\.docx$/,""),{timeout:15000});}
 async function content(image){
  assert.equal(await page.locator("#prose-editor h1").textContent(),"Regression heading");
  const boldParagraph=page.locator("#prose-editor p strong").filter({hasText:marker});
  assert.equal(await boldParagraph.count(),1,"Expected one bold body-text marker");
  assert.equal(await boldParagraph.textContent(),marker);
  assert.equal(await page.locator("#prose-editor td").textContent(),"Table cell");
  if(image){await page.waitForFunction(()=>{const i=document.querySelector("#prose-editor img");return i?.complete&&i.naturalWidth===2&&i.naturalHeight===2;});assert.equal(await page.locator("#prose-editor img").getAttribute("src"),"data:image/png;base64,"+png.toString("base64"));}
  else assert.equal(await page.locator("#prose-editor img").count(),0);
 }
 const accept=await input.getAttribute("accept");assert(!accept.includes(".pdf"));assert(accept.includes(".html")&&accept.includes(".docx")&&accept.includes(".txt"));
 await input.setInputFiles({name:"Synthetic-text.txt",mimeType:"text/html",buffer:Buffer.from("<b>Literal marker</b>")});
 await page.waitForFunction(()=>document.querySelector("#prose-title").value==="Synthetic-text");
 assert.equal(await page.locator("#prose-editor b").count(),0);assert.match(await page.locator("#prose-editor").textContent(),/<b>Literal marker<\/b>/);
 await input.setInputFiles({name:"Synthetic-html.html",mimeType:"text/plain",buffer:Buffer.from("<h1>HTML heading</h1><p><strong>HTML emphasis</strong></p>")});
 await page.waitForFunction(()=>document.querySelector("#prose-title").value==="Synthetic-html");
 assert.equal(await page.locator("#prose-editor h1").textContent(),"HTML heading");assert.equal(await page.locator("#prose-editor strong").textContent(),"HTML emphasis");
 await input.setInputFiles({name:"Fidelity.HTM",mimeType:"text/plain",buffer:Buffer.from("<h2>Résumé 世界</h2><p><em>Italic</em> &amp; <strong>Bold</strong></p><ul><li>First item</li></ul><table><tbody><tr><td>Cell</td></tr></tbody></table><p onclick='alert(1)'>Safe text</p><script>alert(2)</script>")});
 await page.waitForFunction(()=>document.querySelector("#prose-title").value==="Fidelity");
 assert.equal(await page.locator("#prose-editor h2").textContent(),"Résumé 世界");
 assert.equal(await page.locator("#prose-editor em").textContent(),"Italic");
 assert.equal(await page.locator("#prose-editor strong").textContent(),"Bold");
 assert.equal(await page.locator("#prose-editor li").textContent(),"First item");
 assert.equal(await page.locator("#prose-editor td").textContent(),"Cell");
 assert.equal(await page.locator("#prose-editor script, #prose-editor [onclick]").count(),0);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem("prose_suite_v1_doc")||"null")?.title==="Fidelity");
 await input.setInputFiles({name:"Unicode.txt",mimeType:"text/plain",buffer:Buffer.from("Café — مرحبا 世界\r\n\r\nSecond paragraph & <literal>")});
 await page.waitForFunction(()=>document.querySelector("#prose-title").value==="Unicode");
 assert.match(await page.locator("#prose-editor").textContent(),/Café — مرحبا 世界/);
 assert.match(await page.locator("#prose-editor").textContent(),/Second paragraph & <literal>/);
 assert.equal(await page.locator("#prose-editor p").count(),2);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem("prose_suite_v1_doc")||"null")?.title==="Unicode");
 const protectedBefore=await page.evaluate(()=>localStorage.getItem("prose_suite_v1_doc"));
 await input.setInputFiles({name:"Disabled.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4")});
 for(let i=0;i<100&&!alerts.length;i++)await page.waitForTimeout(50);
 assert.match(alerts.shift()||"",/PDF import is not yet available/);assert.equal(await page.evaluate(()=>localStorage.getItem("prose_suite_v1_doc")),protectedBefore);
 await importFile("Synthetic-text.docx",docx({method:8}));await content(false);
 await importFile("Synthetic-media.docx",docx({image:true,method:8}));await content(true);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem("prose_suite_v1_doc")||"null")?.title==="Synthetic-media");
 const before=await page.evaluate(()=>localStorage.getItem("prose_suite_v1_doc"));
 await input.setInputFiles({name:"Broken.docx",mimeType:mime,buffer:Buffer.from("not a zip")});
 await page.waitForFunction(()=>document.querySelector("#prose-title").value==="Synthetic-media");
 // Wait for the actual rejection dialog, not merely an unchanged title.
 for(let i=0;i<100&&!alerts.length;i++)await page.waitForTimeout(50);
 assert.equal(alerts.length,1);assert.match(alerts.pop(),/^Document import failed:/);
 assert.equal(await page.evaluate(()=>localStorage.getItem("prose_suite_v1_doc")),before);
 const downloadPromise=page.waitForEvent("download");
 await page.locator("#prose-export-docx").evaluate(el=>el.click());
 const download=await downloadPromise;assert.match(download.suggestedFilename(),/\.docx$/i);
 const bytes=await readFile(await download.path());
 const archive=openWordArchive(new Uint8Array(bytes));
 assert.match(new TextDecoder().decode(await archive.read("word/document.xml",4000000)),/Regression heading/);
 assert.deepEqual(Buffer.from(await archive.read("word/media/image1.png",10000)),png);
 await importFile("Synthetic-roundtrip.docx",bytes);await content(true);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem("prose_suite_v1_doc")||"null")?.title==="Synthetic-roundtrip");
 await page.reload();await page.waitForFunction(()=>document.querySelector("#prose-title")?.value==="Synthetic-roundtrip");await content(true);
 // Standalone image input uses the same authorized adapter and core.
 await page.locator("#prose-image-input").setInputFiles({name:"synthetic.png",mimeType:"image/png",buffer:png});
 await page.waitForFunction(()=>document.querySelectorAll("#prose-editor img").length===2);
 for(const path of modules)assert(loaded.has(base+path),"Module was not actually loaded: "+path);
 violations.push(...await page.evaluate(()=>window.__proseCspViolations||[]));
 assert.deepEqual(violations.filter(v=>v.blocked.includes("/sixbit-")),[]);
 assert.deepEqual(alerts,[]);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log("PASS: official loader, compressed DOCX text and PNG import, invalid ZIP preserves active manuscript, native export and reimport, saved reload, standalone PNG, all three modules fetched");
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
