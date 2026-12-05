import assert from "node:assert/strict";
import {request} from "node:http";
import {createProcessor,validateOrigins} from "./prose-pdf-production-server.mjs";
const parent="https://editor.example.test",child="https://processor.example.test";
for(const pair of [[undefined,child],["http://editor.example.test",child],[parent,parent],[parent,parent+":444"],[parent+"/path",child],[parent,child+"/"]])assert.throws(()=>validateOrigins(...pair));
const server=createProcessor({parentOrigin:parent,childOrigin:child});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const get=(path,method="GET",host="processor.example.test")=>new Promise((resolve,reject)=>{
 const req=request({hostname:"127.0.0.1",port:server.address().port,path,method,headers:{host}},res=>{let bytes=0;res.on("data",b=>bytes+=b.length);res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,bytes}));});req.on("error",reject);req.end();
});
try{
 for(const path of ["/frame","/frame.mjs?parent="+encodeURIComponent(parent),"/protocol.mjs","/limits.mjs","/fixture.mjs","/engine/pdf.mjs","/engine/pdf.worker.mjs","/probe.mjs"]){
  const r=await get(path);assert.equal(r.status,200,path);assert(r.bytes>0);assert(r.headers["content-security-policy"].includes("connect-src 'none'"));assert.equal(r.headers["cache-control"],"no-store");assert.equal(r.headers["x-content-type-options"],"nosniff");
  if(path==="/frame")assert(r.headers["content-security-policy"].includes("frame-ancestors "+parent));
  if(path.endsWith("worker.mjs")||path==="/probe.mjs")assert(r.headers["content-security-policy"].includes("worker-src 'none'"));
 }
 for(const path of ["/","/parent.mjs","/invalid-fixtures.mjs","/blocked-probe","/frame.mjs?parent="+encodeURIComponent(child),"/engine/../frame","/frame?unexpected=1"])assert.equal((await get(path)).status,404,path);
 assert.equal((await get("/frame","POST")).status,405);
 assert.equal((await get("/frame","GET","editor.example.test")).status,421);
 console.log("PASS: fixed HTTPS origin configuration, static allowlist, response CSP, no upload endpoint");
}finally{await new Promise(resolve=>server.close(resolve));}
