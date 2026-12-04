import assert from "node:assert/strict";
import {crc32,imageTarget,openWordArchive} from "../Protools/shared/sixbit-docx-media.v1.mjs";
  function proseWordZip(parts){
    const encode=s=>Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0));
    const chunks=[],directory=[];let offset=0,centralSize=0;
    for(const [name,xml] of Object.entries(parts)){
      const n=encode(name),data=xml instanceof Uint8Array?xml:encode(xml),crc=crc32(data);
      const local=new Uint8Array(30+n.length),l=new DataView(local.buffer);
      l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);local.set(n,30);
      const central=new Uint8Array(46+n.length),v=new DataView(central.buffer);
      v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(14,33,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,n.length,true);v.setUint32(42,offset,true);central.set(n,46);
      chunks.push(local,data);directory.push(central);offset+=local.length+data.length;centralSize+=central.length;
    }
    const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,directory.length,true);e.setUint16(10,directory.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
    const out=new Uint8Array(offset+centralSize+22);let p=0;for(const chunk of [...chunks,...directory,end]){out.set(chunk,p);p+=chunk.length;}return out;
  }
assert.equal(imageTarget("media/image1.png"),"word/media/image1.png");
for(const t of ["../media/x.png","media/../x.png","https://example.org/x.png","media/x.svg","media/%2e%2e.png","/media/x.png"])assert.equal(imageTarget(t),null);
const doc=proseWordZip({"word/document.xml":"<test/>","word/media/image1.png":Uint8Array.of(1,2,3)});
const archive=openWordArchive(doc);
assert.equal((await archive.read("word/document.xml",100)).length,7);
assert.equal((await archive.read("word/media/image1.png",3))[2],3);
await assert.rejects(()=>archive.read("word/media/image1.png",2));
assert.throws(()=>openWordArchive(proseWordZip({"word/document.xml":"x","WORD/DOCUMENT.XML":"y"})));
assert.throws(()=>openWordArchive(proseWordZip({"../evil":"x"})));
const bad=doc.slice();bad[30+"word/document.xml".length]^=1;
await assert.rejects(()=>openWordArchive(bad).read("word/document.xml",100));
console.log("DOCX media ZIP: 13 assertions passed");
