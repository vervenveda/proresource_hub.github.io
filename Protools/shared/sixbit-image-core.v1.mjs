/* SixBit Bun shared core v1.0.0 — local byte preflight, not a full image decoder.
 * SHA-256 fallback extracted from SixBit Bun Studio v4.
 * No DOM, UI, network, or storage dependencies. */
export const VERSION="1.0.0";
export const PROSE_POLICY=Object.freeze({maxBytes:5*1024*1024,maxPixels:20000000,maxDimension:16000});
export const STUDIO_POLICY=Object.freeze({maxBytes:25*1024*1024,maxPixels:50000000,maxDimension:16000});
function policy(p=PROSE_POLICY){
  for(const k of ["maxBytes","maxPixels","maxDimension"])if(!Number.isSafeInteger(p[k])||p[k]<=0)throw Error("Invalid image policy");
  if(p.maxBytes>50*1024*1024||p.maxPixels>50000000||p.maxDimension>32768)throw Error("Policy exceeds shared hard limit");
  return p;
}
function checkBytes(bytes,p){if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>p.maxBytes)throw Error("Image byte limit or invalid bytes");}
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function decodeBase64(raw,p=PROSE_POLICY){
  p=policy(p);if(typeof raw!=="string"||!raw.length||raw.length>4*Math.ceil(p.maxBytes/3)||raw.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))throw Error("Invalid or oversized Base64");
  const pad=raw.endsWith("==")?2:raw.endsWith("=")?1:0,n=raw.length/4*3-pad;
  if(n>p.maxBytes||!n)throw Error("Image byte limit");
  if((pad===2&&(alphabet.indexOf(raw[raw.length-3])&15))||(pad===1&&(alphabet.indexOf(raw[raw.length-2])&3)))throw Error("Noncanonical Base64");
  const bytes=new Uint8Array(n);let j=0;
  for(let i=0;i<raw.length;i+=4){const a=alphabet.indexOf(raw[i]),b=alphabet.indexOf(raw[i+1]),c=Math.max(0,alphabet.indexOf(raw[i+2])),d=Math.max(0,alphabet.indexOf(raw[i+3]));bytes[j++]=(a<<2)|(b>>4);if(j<n)bytes[j++]=(b<<4)|(c>>2);if(j<n)bytes[j++]=(c<<6)|d;}
  return bytes;
}
export function inspectRaster(bytes,p=PROSE_POLICY){
  p=policy(p);checkBytes(bytes,p);
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=bytes.length;
  const str=(i,l)=>String.fromCharCode(...bytes.subarray(i,i+l));
  let mime="",width=0,height=0;
  if(n>=33&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(8)===13&&str(12,4)==="IHDR"){
    mime="image/png";width=v.getUint32(16);height=v.getUint32(20);
  }else if(n>=13&&["GIF87a","GIF89a"].includes(str(0,6))){
    mime="image/gif";width=v.getUint16(6,true);height=v.getUint16(8,true);
  }else if(n>=4&&v.getUint16(0)===0xffd8){
    mime="image/jpeg";let i=2;
    while(i+4<=n){if(bytes[i++]!==255)break;while(i<n&&bytes[i]===255)i++;const marker=bytes[i++];if(marker===0xda||marker===0xd9||i+2>n)break;const len=v.getUint16(i);if(len<2||i+len>n)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&len>=8){height=v.getUint16(i+3);width=v.getUint16(i+5);break;}i+=len;}
  }else if(n>=20&&str(0,4)==="RIFF"&&str(8,4)==="WEBP"&&v.getUint32(4,true)+8===n){
    mime="image/webp";let i=12;
    while(i+8<=n){const tag=str(i,4),len=v.getUint32(i+4,true),s=i+8;if(len>n-s)break;
      if(tag==="VP8X"&&len===10){width=1+bytes[s+4]+256*bytes[s+5]+65536*bytes[s+6];height=1+bytes[s+7]+256*bytes[s+8]+65536*bytes[s+9];break;}
      if(tag==="VP8L"&&len>=5&&bytes[s]===0x2f){const bits=v.getUint32(s+1,true);width=1+(bits&0x3fff);height=1+((bits>>>14)&0x3fff);break;}
      if(tag==="VP8 "&&len>=10&&bytes[s+3]===0x9d&&bytes[s+4]===1&&bytes[s+5]===0x2a){width=v.getUint16(s+6,true)&0x3fff;height=v.getUint16(s+8,true)&0x3fff;break;}i=s+len+(len&1);}
  }
  if(!mime||!width||!height)throw Error("Unsupported image or unrecognized dimensions");
  if(width>p.maxDimension||height>p.maxDimension||width*height>p.maxPixels)throw Error("Image dimensions exceed policy");
  return Object.freeze({mime,width,height,byteLength:n,validation:"header-only"});
}
function sha256Fallback(bytes){
  const rotr=(n,x)=>(x>>>n)|(x<<(32-n));
  const K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const bitLen=bytes.length*8,paddedLen=((bytes.length+9+63)>>6)<<6,msg=new Uint8Array(paddedLen);msg.set(bytes);msg[bytes.length]=0x80;const view=new DataView(msg.buffer);const high=Math.floor(bitLen/0x100000000),low=bitLen>>>0;view.setUint32(paddedLen-8,high);view.setUint32(paddedLen-4,low);
  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;const w=new Uint32Array(64);
  for(let off=0;off<paddedLen;off+=64){for(let i=0;i<16;i++)w[i]=view.getUint32(off+i*4);for(let i=16;i<64;i++){const s0=rotr(7,w[i-15])^rotr(18,w[i-15])^(w[i-15]>>>3),s1=rotr(17,w[i-2])^rotr(19,w[i-2])^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;for(let i=0;i<64;i++){const S1=rotr(6,e)^rotr(11,e)^rotr(25,e),ch=(e&f)^((~e)&g),t1=(h+S1+ch+K[i]+w[i])>>>0,S0=rotr(2,a)^rotr(13,a)^rotr(22,a),maj=(a&b)^(a&c)^(b&c),t2=(S0+maj)>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}h0=(h0+a)>>>0;h1=(h1+b)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0;h4=(h4+e)>>>0;h5=(h5+f)>>>0;h6=(h6+g)>>>0;h7=(h7+h)>>>0;}
  return[h0,h1,h2,h3,h4,h5,h6,h7].map(n=>n.toString(16).padStart(8,'0')).join('');
}
export async function sha256Hex(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length>50*1024*1024)throw Error("Invalid hash input");
  if(globalThis.crypto?.subtle){const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");}
  return sha256Fallback(bytes);
}
export async function verifyBunLink(payload,p=PROSE_POLICY){
  p=policy(p);
  if(!payload||payload.schema!=="sixbit-bunlink"||payload.schemaVersion!==4||typeof payload.hasPrefix!=="boolean")throw Error("Unsupported BunLink schema");
  if(typeof payload.sha256!=="string"||!/^[a-f0-9]{64}$/i.test(payload.sha256))throw Error("Missing or invalid SHA-256");
  if(!Number.isSafeInteger(payload.outputBytes)||payload.outputBytes<=0||payload.outputBytes>p.maxBytes)throw Error("Invalid declared output bytes");
  const mime=payload.outputMime;
  if(!["image/png","image/jpeg","image/gif","image/webp"].includes(mime))throw Error("Unsupported BunLink MIME");
  const prefix="data:"+mime+";base64,";
  if(typeof payload.base64!=="string"||(payload.hasPrefix&&!payload.base64.startsWith(prefix)))throw Error("BunLink prefix mismatch");
  const bytes=decodeBase64(payload.hasPrefix?payload.base64.slice(prefix.length):payload.base64,p);
  if(bytes.length!==payload.outputBytes)throw Error("BunLink size mismatch");
  const info=inspectRaster(bytes,p);
  if(info.mime!==mime||info.width!==payload.width||info.height!==payload.height)throw Error("BunLink MIME or dimensions mismatch");
  const sha256=await sha256Hex(bytes);
  if(sha256!==payload.sha256.toLowerCase())throw Error("BunLink checksum mismatch");
  return {bytes,info,sha256,integrityVerified:true};
}
