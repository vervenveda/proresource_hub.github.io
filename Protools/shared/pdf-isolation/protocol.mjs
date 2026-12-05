export const VERSION=1,MAX_BYTES=12*1024*1024,MAX_PAGES=100;
const id=v=>typeof v==="string"&&/^[a-f0-9]{32}$/.test(v);
const shape=(v,keys)=>v!==null&&typeof v==="object"&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function trusted(event,source,origin){return !!source&&typeof origin==="string"&&origin!=="null"&&event.source===source&&event.origin===origin;}
export function validateRequest(v){
 if(!shape(v,["version","type","requestId","documentId","bytes"])||v.version!==VERSION||v.type!=="inspect"||!id(v.requestId)||!id(v.documentId))return false;
 if(!(v.bytes instanceof ArrayBuffer)||v.bytes.byteLength<8||v.bytes.byteLength>MAX_BYTES)return false;
 const h=new Uint8Array(v.bytes,0,8);
 return h[0]===37&&h[1]===80&&h[2]===68&&h[3]===70&&h[4]===45&&h[5]>=48&&h[5]<=57&&h[6]===46&&h[7]>=48&&h[7]<=57;
}
export function validateResponse(v,expected){
 if(!expected||!v||v.version!==VERSION||v.requestId!==expected.requestId||v.documentId!==expected.documentId||!id(v.requestId)||!id(v.documentId))return false;
 if(v.type==="result")return shape(v,["version","type","requestId","documentId","pages"])&&Number.isSafeInteger(v.pages)&&v.pages>=1&&v.pages<=MAX_PAGES;
 return v.type==="error"&&shape(v,["version","type","requestId","documentId","code"])&&["LIMIT","PROCESSING","CANCELLED","TIMEOUT","PASSWORD_REQUIRED","INVALID_PDF"].includes(v.code);
}
export function response(request,pages){
 const base={version:VERSION,requestId:request.requestId,documentId:request.documentId};
 return Number.isSafeInteger(pages)&&pages>=1&&pages<=MAX_PAGES?{...base,type:"result",pages}:{...base,type:"error",code:"LIMIT"};
}
export function consume(event,source,origin,expected){return trusted(event,source,origin)&&validateResponse(event.data,expected)?event.data:null;}

export function validateCancel(v,expected){
 return !!expected&&shape(v,["version","type","requestId","documentId"])&&v.version===VERSION&&v.type==="cancel"&&id(v.requestId)&&id(v.documentId)&&v.requestId===expected.requestId&&v.documentId===expected.documentId;
}
