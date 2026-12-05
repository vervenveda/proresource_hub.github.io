import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
const here=new URL("../Protools/shared/pdf-isolation/",import.meta.url);
const vendor=new URL("../Protools/shared/vendor/pdfjs/6.5.438/legacy/build/",import.meta.url);
const common="default-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none';";
const listen=server=>new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",()=>resolve("http://127.0.0.1:"+server.address().port));});
export async function startHarness(){
  let parentOrigin,childOrigin,blockedHits=0;
  const send=(res,status,body,type,csp)=>{res.writeHead(status,{"Content-Type":type,"Content-Security-Policy":csp,"X-Content-Type-Options":"nosniff","Cache-Control":"no-store","Referrer-Policy":"no-referrer"});res.end(body);};
  const child=createServer(async(req,res)=>{
    const csp=common+" script-src 'self'; worker-src 'self'; frame-src 'none'; frame-ancestors "+parentOrigin+";";
    const workerCsp=common+" script-src 'self'; worker-src 'none';";
    if(req.method!=="GET")return send(res,405,"Denied","text/plain",csp);
    const routes={["/frame.mjs?parent="+encodeURIComponent(parentOrigin)]:[new URL("frame.mjs",here),csp],"/limits.mjs":[new URL("limits.mjs",here),csp],"/protocol.mjs":[new URL("protocol.mjs",here),csp],"/fixture.mjs":[new URL("fixture.mjs",here),csp],"/probe.mjs":[new URL("probe.mjs",here),workerCsp],"/engine/pdf.mjs":[new URL("pdf.mjs",vendor),csp],"/engine/pdf.worker.mjs":[new URL("pdf.worker.mjs",vendor),workerCsp]};
    if(req.url==="/blocked-probe"){blockedHits++;return send(res,403,"Denied","text/plain",csp);}
    if(req.url==="/frame")return send(res,200,'<!doctype html><meta charset="utf-8"><title>PROSE synthetic PDF fixture</title><p id="status">RUNNING</p><script type="module" src="/frame.mjs?parent='+encodeURIComponent(parentOrigin)+'"></script>',"text/html; charset=utf-8",csp);
    const route=routes[req.url];if(!route||!Object.hasOwn(routes,req.url))return send(res,404,"Not found","text/plain",csp);
    try{return send(res,200,await readFile(route[0]),"text/javascript; charset=utf-8",route[1]);}catch{return send(res,500,"Asset unavailable","text/plain",csp);}
  });
  const parent=createServer(async(req,res)=>{
    const csp=common+" script-src 'self'; frame-src "+childOrigin+"; frame-ancestors 'none';";
    if(req.method==="GET"&&["/parent.mjs","/protocol.mjs","/fixture.mjs","/limits.mjs","/invalid-fixtures.mjs","/import-adapter.mjs","/preview.mjs"].includes(req.url)){try{return send(res,200,await readFile(new URL(req.url.slice(1),here)),"text/javascript; charset=utf-8",csp);}catch{return send(res,500,"Asset unavailable","text/plain",csp);}}
    if(req.method!=="GET"||req.url!=="/")return send(res,404,"Not found","text/plain",csp);
    send(res,200,'<!doctype html><meta charset="utf-8"><title>PROSE isolation test only</title><iframe title="Isolated synthetic fixture" sandbox="allow-scripts allow-same-origin" src="'+childOrigin+'/frame"></iframe><label>Fixture pages <select id="pages"><option>1</option><option>101</option><option>extract-text</option><option>extract-empty</option><option>nonpdf</option><option>badheader</option><option>truncated</option><option>broken</option><option>encrypted</option></select></label><button id="cancel">Cancel</button><button id="switch">Switch document</button><button id="inspect">Inspect synthetic PDF</button><p id="communication">READY</p><script type="module" src="/parent.mjs"></script>',"text/html; charset=utf-8",csp);
  });
  try{parentOrigin=await listen(parent);childOrigin=await listen(child);}
  catch(e){parent.close();child.close();throw e;}
  return {parentOrigin,childOrigin,blockedHits:()=>blockedHits,close:async()=>{await Promise.all([parent,child].map(s=>new Promise(r=>s.close(r))));}};
}
