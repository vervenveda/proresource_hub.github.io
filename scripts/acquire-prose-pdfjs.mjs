// Run on the owner workstation or trusted CI. No user PDFs are involved.
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,statSync,cpSync,mkdirSync,rmSync,existsSync,renameSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve,relative} from "node:path";
import {createHash} from "node:crypto";
const version="6.5.438",spec="pdfjs-dist@"+version,registry="https://registry.npmjs.org/";
const root=resolve("Protools/shared/vendor/pdfjs",version);
const tmp=mkdtempSync(join(tmpdir(),"prose-pdfjs-"));
const npm=(args)=>execFileSync("npm",[...args,"--registry="+registry,"--ignore-scripts"],{cwd:tmp,encoding:"utf8",maxBuffer:8*1024*1024});
const hash=(bytes,algorithm="sha256",encoding="hex")=>createHash(algorithm).update(bytes).digest(encoding);
function list(dir){return readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{const p=join(dir,e.name);if(e.isSymbolicLink())throw Error("Unexpected symbolic link");if(e.isDirectory())return list(p);if(!e.isFile())throw Error("Unexpected non-file asset");return [p];});}
let stage;
try{
  if(existsSync(root))throw Error("Version already present; verify or remove explicitly before acquisition");
  const meta=JSON.parse(npm(["view",spec,"--json"]));
  if(meta.name!=="pdfjs-dist"||meta.version!==version||meta.license!=="Apache-2.0"||!/^sha512-[A-Za-z0-9+/]+=*$/.test(meta.dist?.integrity||"")||meta.dist.tarball!==registry+"pdfjs-dist/-/pdfjs-dist-"+version+".tgz")throw Error("Unexpected registry metadata");
  const packed=JSON.parse(npm(["pack",spec,"--json"]))[0];
  const archive=join(tmp,"pdfjs-dist-"+version+".tgz");
  if(packed.filename!=="pdfjs-dist-"+version+".tgz"||packed.integrity!==meta.dist.integrity||"sha512-"+hash(readFileSync(archive),"sha512","base64")!==meta.dist.integrity)throw Error("Package integrity mismatch");
  // npm pack verified against registry metadata. Inspect archive paths before extraction.
  const members=execFileSync("tar",["-tzf",archive],{encoding:"utf8",maxBuffer:8*1024*1024}).trim().split("\n");
  if(members.some(n=>!n.startsWith("package/")||n.split("/").some(s=>s===".."||s===".")||/[\\\u0000-\u001f]/.test(n)))throw Error("Unsafe package member");
  const verbose=execFileSync("tar",["-tvzf",archive],{encoding:"utf8",maxBuffer:8*1024*1024});
  if(verbose.trim().split("\n").some(line=>!/^[-d]/.test(line)))throw Error("Unexpected archive member type");
  execFileSync("tar",["-xzf",archive,"-C",tmp]);
  const source=join(tmp,"package"),pkg=JSON.parse(readFileSync(join(source,"package.json"),"utf8"));
  if(pkg.name!=="pdfjs-dist"||pkg.version!==version||pkg.license!=="Apache-2.0")throw Error("Unexpected package identity");
  mkdirSync(resolve("Protools/shared/vendor/pdfjs"),{recursive:true});
  stage=mkdtempSync(join(resolve("Protools/shared/vendor/pdfjs"),".staging-"));
  // Preserve the complete distribution including license/notice and all lazy assets.
  list(source);
  for(const entry of readdirSync(source)){
    cpSync(join(source,entry),join(stage,entry),{recursive:true,errorOnExist:true,force:false});
  }
  for(const p of ["LICENSE","package.json","legacy/build/pdf.mjs","legacy/build/pdf.worker.mjs","cmaps","standard_fonts","wasm"])if(!existsSync(join(stage,p)))throw Error("Missing required distribution component: "+p);
  const files=list(stage).map(p=>({path:relative(stage,p).split("\\").join("/"),bytes:statSync(p).size,sha256:hash(readFileSync(p))}));
  writeFileSync(join(stage,"prose-integrity-manifest.json"),JSON.stringify({name:pkg.name,version,license:pkg.license,registryIntegrity:meta.dist.integrity,files},null,2)+"\n",{flag:"wx"});
  renameSync(stage,root);stage=null;
  console.log("Acquired",version,files.length,"files. Review license notices and run verification before commit.");
}finally{if(stage)rmSync(stage,{recursive:true,force:true});rmSync(tmp,{recursive:true,force:true});}
