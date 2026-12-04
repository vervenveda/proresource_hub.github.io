import {readFileSync,readdirSync,statSync} from "node:fs";
import {resolve,join,relative} from "node:path";
import {createHash} from "node:crypto";
const root=resolve("Protools/shared/vendor/pdfjs/6.5.438"),manifestName="prose-integrity-manifest.json";
const m=JSON.parse(readFileSync(join(root,manifestName),"utf8"));
if(m.name!=="pdfjs-dist"||m.version!=="6.5.438"||m.license!=="Apache-2.0"||!/^sha512-[A-Za-z0-9+/]+=*$/.test(m.registryIntegrity||"")||!Array.isArray(m.files)||!m.files.length)throw Error("Invalid manifest identity");
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{const p=join(dir,e.name);if(e.isSymbolicLink())throw Error("Symlink forbidden");if(e.isDirectory())return walk(p);if(!e.isFile())throw Error("Unexpected asset type");return [relative(root,p).split("\\").join("/")];});}
const actual=new Set(walk(root).filter(p=>p!==manifestName)),seen=new Set();
for(const f of m.files){
 if(typeof f.path!=="string"||!actual.has(f.path)||seen.has(f.path)||!Number.isSafeInteger(f.bytes)||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error("Invalid or missing manifest entry");
 seen.add(f.path);const p=join(root,f.path),bytes=readFileSync(p);
 if(statSync(p).size!==f.bytes||createHash("sha256").update(bytes).digest("hex")!==f.sha256)throw Error("Asset mismatch: "+f.path);
}
if(seen.size!==actual.size)throw Error("Untracked distribution assets");
for(const p of ["LICENSE","package.json","legacy/build/pdf.mjs","legacy/build/pdf.worker.mjs"])if(!seen.has(p))throw Error("Missing required asset: "+p);
console.log("PASS: verified",seen.size,"local PDF.js assets; not a security or browser certification.");
