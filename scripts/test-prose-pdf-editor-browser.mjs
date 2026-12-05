import assert from "node:assert/strict";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {createServer as httpsServer} from "node:https";
import {request as httpRequest} from "node:http";
import {execFileSync} from "node:child_process";
import {createHash,X509Certificate} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium} from "playwright";
import {createProcessor} from "./prose-pdf-production-server.mjs";
import {testFixture} from "../Protools/shared/pdf-isolation/invalid-fixtures.mjs";
let parent,child;
const base="/proresource_hub.github.io/",dir="Protools/PROSE/Editorial Suite/",entry=dir+"editingsuite_index.html";
const root=new URL("../",import.meta.url);
const paths=new Set([entry,dir+"editorial-suite_core.html",...["transaction","preview","import-adapter","protocol","limits"].map(n=>"Protools/shared/pdf-isolation/"+n+".mjs")]);
const releaseMarker="const pdfReleaseOrigin = null;";
const loader=await readFile(new URL(entry,root),"utf8");
assert.equal(loader.split(releaseMarker).length,2,"Production PDF gate must remain disabled");
const temp=await mkdtemp(join(tmpdir(),"prose-pdf-https-"));
let browser,processor,editorServer,proxy;
const unexpected=[],alerts=[],errors=[],loaded=new Set(),diagnostics=[];
const listen=server=>new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",()=>resolve(server.address().port));});
try{
 execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout",join(temp,"key.pem"),"-out",join(temp,"cert.pem"),"-days","1","-subj","/CN=editor.example.test","-addext","subjectAltName=DNS:editor.example.test,DNS:processor.example.test"],{stdio:"ignore"});
 const tls={key:await readFile(join(temp,"key.pem")),cert:await readFile(join(temp,"cert.pem"))};
 const pin=createHash("sha256").update(new X509Certificate(tls.cert).publicKey.export({type:"spki",format:"der"})).digest("base64");
 let candidate;
 editorServer=httpsServer(tls,async(req,res)=>{
  try{
   const u=new URL(req.url,parent),path=decodeURIComponent(u.pathname).slice(base.length);
   if(req.method!=="GET"||req.headers.host!==new URL(parent).host){res.writeHead(403);return res.end();}
   if(paths.has(path)&&u.pathname.startsWith(base)){
    loaded.add(path);res.writeHead(200,{"Content-Type":path.endsWith(".mjs")?"text/javascript; charset=utf-8":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
    return res.end(path===entry?candidate:await readFile(new URL(path,root)));
   }
   if(u.pathname===base+"templates/mini-cloud.json"||u.pathname===base+"templates/manifest.json"){
    res.writeHead(200,{"Content-Type":"application/json"});return res.end(u.pathname.endsWith("mini-cloud.json")?'{"schema":"prose-template-mini-cloud","sources":[{"manifest":"manifest.json"}],"extensions":[]}':'{"templates":[]}');
   }
   if(u.pathname==="/favicon.ico"){res.writeHead(204);return res.end();}
   unexpected.push("editor "+u.pathname);res.writeHead(404);res.end();
  }catch(e){diagnostics.push("editor server: "+e.message);res.writeHead(500);res.end();}
 });
 const ep=await listen(editorServer);parent="https://editor.example.test:"+ep;
 proxy=httpsServer(tls,(req,res)=>{
  if(req.headers.host!==new URL(child).host||req.method!=="GET"){unexpected.push("processor method or host");res.writeHead(403);return res.end();}
  const permitted=new Set(["/frame","/frame.mjs?parent="+encodeURIComponent(parent),"/limits.mjs","/protocol.mjs","/fixture.mjs","/probe.mjs","/engine/pdf.mjs","/engine/pdf.worker.mjs"]);
  if(!permitted.has(req.url)){unexpected.push("processor "+req.url);res.writeHead(404);return res.end();}
  loaded.add(req.url.split("?")[0]);
  const forward=httpRequest({hostname:"127.0.0.1",port:processor.address().port,path:req.url,method:"GET",headers:{host:req.headers.host}},upstream=>{res.writeHead(upstream.statusCode,upstream.headers);upstream.pipe(res);});
  forward.on("error",e=>{diagnostics.push("proxy: "+e.message);res.writeHead(502);res.end();});forward.end();
 });
 const cp=await listen(proxy);child="https://processor.example.test:"+cp;
 candidate=loader.replace(releaseMarker,"const pdfReleaseOrigin = "+JSON.stringify(child)+";");
 processor=createProcessor({parentOrigin:parent,childOrigin:child});await listen(processor);
 browser=await chromium.launch({args:["--no-proxy-server","--host-resolver-rules=MAP editor.example.test 127.0.0.1, MAP processor.example.test 127.0.0.1","--ignore-certificate-errors-spki-list="+pin]});
 const context=await browser.newContext({serviceWorkers:"block"});
 // Real HTTPS requests for both origins, with only this ephemeral test certificate trusted.
 // Public shell is stubbed; no document data or test hostname goes to an external host.
 await context.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.origin===parent||u.origin===child)return route.continue();
  if(u.origin==="https://vervenveda.com"&&/^\/assets\/(vnv-333-ticker|vnv-ticker-autopopulate|vnv-header-autopopulate|khaemenes-campus-phrases|khaemenes-interlingual-core|vnv-language|vnv-class-tools-toolbar|vnv-ecosystem-toolbar)\.js$/.test(u.pathname))return route.fulfill({contentType:"text/javascript",body:"/* synthetic shell */"});
  unexpected.push(u.href);return route.abort();
 });
 const page=await context.newPage();
 page.on("pageerror",e=>errors.push(e.message));
 page.on("console",m=>{if(["error","warning"].includes(m.type()))diagnostics.push(m.type()+": "+m.text().slice(0,500));});
 page.on("requestfailed",r=>diagnostics.push("request failed: "+r.url()+" "+r.failure()?.errorText));
 await page.addInitScript(()=>document.addEventListener("securitypolicyviolation",e=>console.warn("CSP",e.effectiveDirective,e.blockedURI)));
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
 }catch(e){console.error(JSON.stringify({alerts,errors,unexpected,loaded:[...loaded],diagnostics:diagnostics.slice(-40)},null,2));throw e;}
 finally{
  await browser?.close();
  await Promise.all([processor,editorServer,proxy].filter(Boolean).map(server=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();})));
  await rm(temp,{recursive:true,force:true});
 }
