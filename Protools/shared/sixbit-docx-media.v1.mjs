/* Local bounded OPC reader for PROSE. No network or storage access. */
import {prepareProseImage} from "./sixbit-prose-image-adapter.v1.mjs";
const MAX_ARCHIVE=12*1024*1024,MAX_TOTAL=12*1024*1024,MAX_IMAGE=5*1024*1024;
const REL_NS="http://schemas.openxmlformats.org/package/2006/relationships";
const R_NS="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const A_NS="http://schemas.openxmlformats.org/drawingml/2006/main";
const W_NS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const WP_NS="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const utf8=new TextDecoder("utf-8",{fatal:true});
export function crc32(bytes){let c=0xffffffff;for(const x of bytes){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
export function validPartName(name){
  return typeof name==="string"&&name.length>0&&name.length<=512&&!/[\\%?#:\u0000-\u001f\u007f]/.test(name)&&name.split("/").every((x,i,parts)=>x!=="."&&x!==".."&&(x!==""||i===parts.length-1&&i>0));
}
export function imageTarget(target){
  if(typeof target!=="string"||!validPartName(target)||!/^media\/[A-Za-z0-9_.-]+\.(png|jpe?g)$/i.test(target))return null;
  return "word/"+target;
}
export function openWordArchive(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>MAX_ARCHIVE)throw Error("Invalid Word archive size");
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);
  let end=-1;for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--)if(u32(p)===0x06054b50&&p+22+u16(p+20)===bytes.length){end=p;break;}
  if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))throw Error("Invalid or split Word archive");
  const count=u16(end+10),start=u32(end+16),length=u32(end+12);
  if(!count||count>2048||start+length!==end)throw Error("Unsupported Word archive directory");
  const entries=new Map(),folded=new Set(),intervals=[];let p=start;
  for(let i=0;i<count;i++){
    if(p+46>start+length||u32(p)!==0x02014b50)throw Error("Invalid archive directory");
    const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),packed=u32(p+20),size=u32(p+24),nl=u16(p+28),extra=u16(p+30),comment=u16(p+32),offset=u32(p+42);
    if(p+46+nl+extra+comment>start+length||u16(p+34)!==0)throw Error("Invalid archive entry");
    const name=utf8.decode(bytes.subarray(p+46,p+46+nl));p+=46+nl+extra+comment;
    if(!validPartName(name)||folded.has(name.toLowerCase()))throw Error("Unsafe or duplicate archive path");
    folded.add(name.toLowerCase());
    if(flags&0x2041||![0,8].includes(method)||offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method)throw Error("Unsupported or invalid local ZIP entry");
    const localNL=u16(offset+26),data=offset+30+localNL+u16(offset+28);
    if(data+packed>start||utf8.decode(bytes.subarray(offset+30,offset+30+localNL))!==name)throw Error("ZIP local part mismatch");
    if(!(flags&8)&&(u32(offset+14)!==crc||u32(offset+18)!==packed||u32(offset+22)!==size))throw Error("ZIP local metadata mismatch");
    if(method===0&&packed!==size)throw Error("ZIP stored size mismatch");
    intervals.push([offset,data+packed]);entries.set(name,{method,crc,packed,size,data});
  }
  if(p!==start+length)throw Error("ZIP directory length mismatch");
  intervals.sort((a,b)=>a[0]-b[0]);for(let i=1;i<intervals.length;i++)if(intervals[i][0]<intervals[i-1][1])throw Error("Overlapping ZIP parts");
  let total=0;const cache=new Map();
  async function read(name,limit){
    if(cache.has(name)){const cached=cache.get(name);if(cached.length>limit)throw Error("Word part exceeds protected limit");return cached;}
    const entry=entries.get(name);if(!entry)throw Error("Missing Word part: "+name);
    if(entry.size>limit||total+entry.size>MAX_TOTAL)throw Error("Word expansion limit exceeded");
    total+=entry.size;let out=bytes.slice(entry.data,entry.data+entry.packed);
    if(entry.method===8){
      const reader=new Blob([out]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(),chunks=[];let n=0;
      try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>entry.size||n>limit)throw Error("Word decompression limit exceeded");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
      out=new Uint8Array(n);let at=0;for(const chunk of chunks){out.set(chunk,at);at+=chunk.length;}
    }
    if(out.length!==entry.size||crc32(out)!==entry.crc)throw Error("Word part checksum mismatch");
    cache.set(name,out);return out;
  }
  return {has:name=>entries.has(name),read};
}
function parseXml(text,ns,local){
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("Unsupported Word XML declaration");
  const doc=new DOMParser().parseFromString(text,"application/xml");
  if(doc.querySelector("parsererror")||doc.documentElement.namespaceURI!==ns||doc.documentElement.localName!==local)throw Error("Invalid Word XML");
  return doc;
}
export async function recoverWordImages(file,{approveResize=()=>false}={}){
  if(!file||file.size>MAX_ARCHIVE)throw Error("Word archive exceeds protected limit");
  const archive=openWordArchive(new Uint8Array(await file.arrayBuffer()));
  const xml=utf8.decode(await archive.read("word/document.xml",4000000)),doc=parseXml(xml,W_NS,"document");
  const drawings=Array.from(doc.getElementsByTagNameNS(W_NS,"drawing"));
  if(drawings.length>16)throw Error("Word document exceeds 16 drawing limit");
  const ids=new Map(),images=new Map(),warnings=[];
  if(drawings.length&&archive.has("word/_rels/document.xml.rels")){
    const rel=parseXml(utf8.decode(await archive.read("word/_rels/document.xml.rels",1000000)),REL_NS,"Relationships");
    for(const node of rel.documentElement.children){
      if(node.namespaceURI!==REL_NS||node.localName!=="Relationship")continue;
      const id=node.getAttribute("Id");if(!id||ids.has(id))throw Error("Duplicate or missing Word relationship ID");
      const type=node.getAttribute("Type"),mode=node.getAttribute("TargetMode");
      ids.set(id,type===R_NS+"/image"&&(!mode||mode==="Internal")?imageTarget(node.getAttribute("Target")):null);
    }
  }
  let encodedUnits=0;
  for(let index=0;index<drawings.length;index++){
    const drawing=drawings[index],blips=Array.from(drawing.getElementsByTagNameNS(A_NS,"blip"));
    const id=blips.length===1?blips[0].getAttributeNS(R_NS,"embed"):"",target=ids.get(id);
    if(!target){warnings.push("Drawing "+(index+1)+": unsupported or external image");continue;}
    if(!archive.has(target))throw Error("Missing embedded image part");
    if(!images.has(id)){
      const bytes=await archive.read(target,MAX_IMAGE),mime=/\.png$/i.test(target)?"image/png":"image/jpeg";
      const result=await prepareProseImage(new Blob([bytes],{type:mime}),{approveResize});
      images.set(id,result);
    }
    const result=images.get(id);encodedUnits+=result.dataUrl.length;
    if(encodedUnits>1800000)throw Error("Embedded images exceed protected document storage estimate");
  }
  return {xml,images,warnings};
}
