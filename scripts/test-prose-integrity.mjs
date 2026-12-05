import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const dir = 'Protools/PROSE/Editorial Suite/';
const core=readFileSync(dir+'editorial-suite_core.html','utf8');
const loader=readFileSync(dir+'editingsuite_index.html','utf8');
for(const [name,html] of [['core',core],['loader',loader]]){
 const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)];
 assert.equal(scripts.length,1,name+' must contain exactly one complete inline script');
 assert.equal([...html.matchAll(/<script\b/gi)].length,1,name+' must not contain nested script markup');
 assert.ok(scripts[0][1].trim().endsWith('})();'),name+' initialization boundary');
 new Script(scripts[0][1],{filename:name+'.js'});
 assert.doesNotMatch(html,/<script\b[^>]*\bsrc\s*=/i,name+' must not load remote scripts');
}
assert.ok(core.includes('notesForExport()+"</body></html>";'));
assert.ok(core.includes("default-src 'none'"));
for(const key of ['prose_suite_v1_doc','prose_suite_v1_docs','prose_suite_v1_versions','prose_suite_v1_recents','prose_suite_v2_settings','prose_suite_v2_workspace_recovery'])assert.ok(core.includes(key));
assert.equal([...core.matchAll(/id="prose-panel-[^"]+"/g)].length,15);
const ids=new Set([...core.slice(0,core.indexOf('<script>')).matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
for(const id of ['prose-editor','prose-title','prose-save-button','prose-export-html','prose-import-document','prose-template-select'])assert.ok(ids.has(id),id);
console.log('PROSE script boundary, syntax, privacy baseline and feature-preservation checks passed');

const previewAlias=readFileSync(dir+'editingsuite_preview.html','utf8');
async function assemble(search,href='https://vervenveda.com/proresource_hub.github.io/Protools/PROSE/Editorial%20Suite/editingsuite_index.html'){
 let output='',error='';
 const script=loader.match(/<script>([\s\S]*?)<\/script>/)[1];
 const task=new Function('fetch','document','console','location','return '+script.trim().replace(/;$/,''));
 await task(async()=>({ok:true,text:async()=>core}),{open(){},write(s){output=s},close(){},body:{innerHTML:''},querySelector(){return {set textContent(v){error=v}}}},{error(e){error=String(e)}},{search,href,origin:new URL(href).origin});
 assert.ok(output,error||'loader did not assemble');
 return output;
}
const production=await assemble(''),recovery=await assemble('?workspace=preview');
assert.equal(production,recovery.replaceAll('prose_preview_','prose_suite_'));
for(const [name,html] of [['production',production],['recovery',recovery]]){
 assert.ok(html.includes('prose-ux03-sidebar-uniformity'),name);
 assert.ok(html.includes('PDF import is not yet available'),name);
 const inline=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 assert.equal(inline.length,3);
 for(const [i,m] of inline.entries())new Script(m[1],{filename:name+i+'.js'});
}
for(const key of ['prose_suite_v1_doc','prose_suite_v1_docs','prose_suite_v1_versions','prose_suite_v1_recents','prose_suite_v2_settings','prose_suite_v2_workspace_recovery'])assert.ok(production.includes(key));
let redirect='';
new Function('location',previewAlias.match(/<script>([\s\S]*?)<\/script>/)[1])({href:'https://example.test/a/editingsuite_preview.html?library=1#x',search:'?library=1',hash:'#x',replace(v){redirect=v}});
assert.equal(redirect,'https://example.test/a/editingsuite_index.html?library=1&workspace=preview#x');
console.log('PROSE production assembly, recovery namespace parity and legacy route checks passed');

for(const href of ['https://vervenveda.com/proresource_hub.github.io/Protools/PROSE/Editorial%20Suite/editingsuite_index.html','https://vervenveda.github.io/proresource_hub.github.io/Protools/PROSE/Editorial%20Suite/editingsuite_index.html','http://127.0.0.1:8080/Protools/PROSE/Editorial%20Suite/editingsuite_index.html']){
 const html=await assemble('',href);
 const csp=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
 const scripts=csp.match(/script-src ([^;]+);/)[1].split(' ');
 for(const name of ['sixbit-docx-media.v1.mjs','sixbit-prose-image-adapter.v1.mjs','sixbit-image-core.v1.mjs'])assert.ok(scripts.includes(new URL('../../shared/'+name,href).href),name);
 assert.equal(scripts.length,12);
 assert.ok(!scripts.includes("'self'")&&!scripts.includes("'unsafe-eval'")&&!scripts.includes('*'));
 assert.ok(csp.includes("connect-src 'self';")&&csp.includes("frame-src 'none';"));
}
console.log('PASS: exact local DOCX and image module CSP authorization on production, mirror and loopback routes');

for(const html of [production,recovery]){
 const picker=html.match(/id="prose-import-document-file"[^>]*accept="([^"]+)"/)[1];
 assert.deepEqual(picker.split(","),[".txt",".html",".htm",".docx","text/plain","text/html","application/vnd.openxmlformats-officedocument.wordprocessingml.document"]);
 assert.ok(html.includes("const prosePdfOrigin=null;"));
 assert.ok(html.includes('if(importFormat==="pdf")return importProsePdf(file);'));
 assert.ok(html.includes('else if(importFormat==="html")'));
 assert.ok(html.includes("frame-src 'none';"));
}
console.log("PASS: canonical import registry, disabled PDF release, extension-owned HTML routing");
