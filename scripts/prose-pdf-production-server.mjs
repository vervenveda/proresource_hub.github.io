import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
const here=new URL("../Protools/shared/pdf-isolation/",import.meta.url);
const vendor=new URL("../Protools/shared/vendor/pdfjs/6.5.438/legacy/build/",import.meta.url);
const common="default-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none';";
export function validateOrigins(parent,child){
 for(const value of [parent,child]){
  if(typeof value!=="string")throw Error("Explicit HTTPS origins required");
  const u=new URL(value);
  if(u.protocol!=="https:"||u.origin!==value||!/^[a-z0-9.-]+$/.test(u.hostname)||!u.hostname.includes("."))throw Error("Canonical HTTPS origin required");
 }
 if(new URL(parent).hostname===new URL(child).hostname)throw Error("Dedicated processing hostname required");
 return {parent,child};
}
// Run behind a dedicated HTTPS reverse proxy. Never share the editor hostname.
// Only fixed static assets are served; no upload endpoint or document persistence.
export function createProcessor({parentOrigin,childOrigin}){
 const {parent,child}=validateOrigins(parentOrigin,childOrigin);
 const frameCsp=common+" script-src 'self'; worker-src 'self'; frame-src 'none'; frame-ancestors "+parent+";";
 const workerCsp=common+" script-src 'self'; worker-src 'none'; frame-ancestors 'none';";
 const modulePath="/frame.mjs?parent="+encodeURIComponent(parent);
 const routes=new Map([[modulePath,[new URL("frame.mjs",here),frameCsp]],...["limits.mjs","protocol.mjs","fixture.mjs"].map(n=>["/"+n,[new URL(n,here),frameCsp]]),["/probe.mjs",[new URL("probe.mjs",here),workerCsp]],["/engine/pdf.mjs",[new URL("pdf.mjs",vendor),frameCsp]],["/engine/pdf.worker.mjs",[new URL("pdf.worker.mjs",vendor),workerCsp]]]);
 return createServer(async(req,res)=>{
  const send=(code,body,type="text/plain; charset=utf-8",csp=workerCsp)=>{
   res.writeHead(code,{"Content-Type":type,"Content-Security-Policy":csp,"X-Content-Type-Options":"nosniff","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=()"});res.end(body);
  };
  if(req.headers.host!==new URL(child).host)return send(421,"Unexpected host");
  if(req.method!=="GET")return send(405,"Denied");
  if(req.url==="/frame")return send(200,'<!doctype html><meta charset="utf-8"><title>PROSE isolated processor</title><p id="status">RUNNING</p><script type="module" src="'+modulePath+'"></script>',"text/html; charset=utf-8",frameCsp);
  const route=routes.get(req.url);
  if(!route)return send(404,"Not found");
  try{return send(200,await readFile(route[0]),"text/javascript; charset=utf-8",route[1]);}catch{return send(500,"Asset unavailable");}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=createProcessor({parentOrigin:process.env.PROSE_PARENT_ORIGIN,childOrigin:process.env.PROSE_PROCESSOR_ORIGIN});
 const port=Number(process.env.PORT||8080);
 if(!Number.isInteger(port)||port<1||port>65535)throw Error("Invalid port");
 server.listen(port,"127.0.0.1");
}
