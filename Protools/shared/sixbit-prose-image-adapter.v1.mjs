/* SixBit Bun browser adapter — preview only; no storage, network images or DOM insertion. */
import {inspectRaster,sha256Hex,decodeBase64,PROSE_POLICY} from "./sixbit-image-core.v1.mjs";
export function checkProseImageBudget(currentUnits,oldActiveUnits,oldMapUnits,newActiveUnits,newMapUnits){
  const values=[currentUnits,oldActiveUnits,oldMapUnits,newActiveUnits,newMapUnits];
  if(values.some(n=>!Number.isSafeInteger(n)||n<0)||oldActiveUnits+oldMapUnits>currentUnits)throw Error("Storage budget unavailable");
  const projected=currentUnits-oldActiveUnits-oldMapUnits+newActiveUnits+newMapUnits;
  // Conservative UTF-16 accounting, not a browser quota guarantee. Reserve space for other metadata.
  if(projected*2>4*1024*1024)throw Error("Image would exceed the conservative local document storage budget. Resize it in SixBit Bun or export a backup first.");
  return projected;
}
export function checkProseRaster(bytes,declaredMime){
  const info=inspectRaster(bytes,PROSE_POLICY);
  if(!["image/png","image/jpeg"].includes(info.mime))throw Error("Verified preview import currently accepts PNG and JPEG. Convert other formats locally in SixBit Bun.");
  if(declaredMime&&declaredMime!=="application/octet-stream"&&declaredMime!==info.mime)throw Error("Image MIME does not match its bytes.");
  return info;
}
function asDataURL(bytes,mime){
  let s="";for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return "data:"+mime+";base64,"+btoa(s);
}
function decodeImage(src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("Browser could not decode image"));img.src=src;});}
export async function prepareProseImage(file,{approveResize=()=>false}={}){
  if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>PROSE_POLICY.maxBytes)throw Error("Image exceeds the protected 5 MiB input limit or is empty.");
  const bytes=new Uint8Array(await file.arrayBuffer()),info=checkProseRaster(bytes,String(file.type||"").toLowerCase());
  if(bytes.length!==file.size)throw Error("Image read length mismatch");
  const originalSha256=await sha256Hex(bytes);
  let dataUrl=asDataURL(bytes,info.mime),img=await decodeImage(dataUrl),w=img.naturalWidth,h=img.naturalHeight;
  if(!w||!h||w>PROSE_POLICY.maxDimension||h>PROSE_POLICY.maxDimension||w*h>PROSE_POLICY.maxPixels)throw Error("Decoded image exceeds protected dimensions");
  if(!((w===info.width&&h===info.height)||(info.mime==="image/jpeg"&&w===info.height&&h===info.width)))throw Error("Decoded dimensions differ from inspected dimensions");
  let output=bytes,transformed=false;
  if(w>1800){
    if(!approveResize({width:w,height:h,mime:info.mime}))throw Error("Image resize declined; nothing inserted");
    h=Math.max(1,Math.round(h*1800/w));w=1800;
    const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d");
    if(!ctx)throw Error("Canvas unavailable");
    if(info.mime==="image/jpeg"){ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);}
    ctx.drawImage(img,0,0,w,h);dataUrl=canvas.toDataURL(info.mime,.88);
    const prefix="data:"+info.mime+";base64,";
    if(!dataUrl.startsWith(prefix))throw Error("Unexpected converted image format");
    output=decodeBase64(dataUrl.slice(prefix.length),PROSE_POLICY);
    const verified=checkProseRaster(output,info.mime);
    if(verified.width!==w||verified.height!==h)throw Error("Converted dimensions mismatch");
    const check=await decodeImage(dataUrl);if(check.naturalWidth!==w||check.naturalHeight!==h)throw Error("Converted image decode mismatch");
    transformed=true;
  }
  return {dataUrl,width:w,height:h,mime:info.mime,originalSha256,outputSha256:transformed?await sha256Hex(output):originalSha256,transformed};
}
