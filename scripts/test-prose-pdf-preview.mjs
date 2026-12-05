import assert from "node:assert/strict";
import {chromium} from "playwright";
import {startHarness} from "./prose-pdf-isolation-server.mjs";
import {reconstructPdf} from "../Protools/shared/pdf-isolation/preview.mjs";
const raw="<img src=x onerror=alert(1)> & <script>evil</script>\nمرحبا 世界\n\nSecond line";
const draft=reconstructPdf({pages:2,text:raw},"folder/Example.pdf");
assert.equal(draft.title,"Example");assert.equal(draft.text,raw);assert(draft.html.includes("&lt;img"));assert(!draft.html.includes("<img"));assert(Object.isFrozen(draft));
assert.throws(()=>reconstructPdf({pages:101,text:"x"}));assert.throws(()=>reconstructPdf({pages:1,text:"x".repeat(250001)}));assert.throws(()=>reconstructPdf({pages:1,text:"\u0000 "}),{code:"NO_TEXT"});
const harness=await startHarness();let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage();await page.goto(harness.parentOrigin+"/");
 await page.evaluate(async raw=>{
  const {previewPdf}=await import("/preview.mjs");
  localStorage.setItem("synthetic-manuscript","preserved");
  window.current=true;
  window.launch=()=>{window.pending=previewPdf({pages:2,text:raw},"Example.pdf",{isCurrent:()=>window.current});};
  window.launch();
 },raw);
 const dialog=page.getByRole("dialog",{name:"Review PDF import"});
 await dialog.waitFor();
 assert.equal(await dialog.getByRole("textbox").inputValue(),raw);
 assert.equal(await dialog.locator("img,script").count(),0);
 await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
 assert.equal(await page.evaluate(()=>window.pending),null);
 await page.evaluate(()=>window.launch());
 await dialog.getByRole("button",{name:"Approve editable text"}).click();
 const accepted=await page.evaluate(()=>window.pending);assert.equal(accepted.html,draft.html);
 await page.evaluate(()=>{window.launch();window.current=false;});
 assert.equal(await page.evaluate(()=>window.pending),null);
 await page.evaluate(()=>{window.current=true;window.launch();});
 await dialog.waitFor();await page.keyboard.press("Escape");assert.equal(await page.evaluate(()=>window.pending),null);
 assert.equal(await page.locator("dialog").count(),0);
 assert.equal(await page.evaluate(()=>localStorage.getItem("synthetic-manuscript")),"preserved");
 console.log("PASS: literal text preview, escaped reconstruction, approval, cancel, Escape, stale identity, storage preservation");
}finally{await browser?.close();await harness.close();}
