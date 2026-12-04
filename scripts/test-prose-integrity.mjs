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
