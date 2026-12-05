import {deflateRawSync,deflateSync} from "node:zlib";
import {crc32} from "../Protools/shared/sixbit-docx-media.v1.mjs";
export const marker="Synthetic PROSE interoperability — café Ω";
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
function pngChunk(type,body){const data=Buffer.concat([Buffer.from(type),body]);return Buffer.concat([u32(body.length),data,u32(crc32(data))]);}
export const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk("IHDR",Buffer.concat([u32(2),u32(2),Buffer.from([8,2,0,0,0])])),pngChunk("IDAT",deflateSync(Buffer.from([0,255,0,0,0,255,0,0,0,0,255,255,255,255]))),pngChunk("IEND",Buffer.alloc(0))]);
export function zip(parts,method=8){
 const chunks=[],central=[];let offset=0,size=0;
 for(const [name,value] of Object.entries(parts)){
  const n=Buffer.from(name),data=Buffer.from(value),packed=method===8?deflateRawSync(data):data,crc=crc32(data);
  const l=Buffer.alloc(30),c=Buffer.alloc(46);
  l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(method,8);l.writeUInt32LE(crc,14);l.writeUInt32LE(packed.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(n.length,26);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(method,10);c.writeUInt32LE(crc,16);c.writeUInt32LE(packed.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
  chunks.push(l,n,packed);central.push(c,n);offset+=l.length+n.length+packed.length;size+=c.length+n.length;
 }
 const e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(Object.keys(parts).length,8);e.writeUInt16LE(Object.keys(parts).length,10);e.writeUInt32LE(size,12);e.writeUInt32LE(offset,16);
 return Buffer.concat([...chunks,...central,e]);
}
const w="http://schemas.openxmlformats.org/wordprocessingml/2006/main",r="http://schemas.openxmlformats.org/officeDocument/2006/relationships",a="http://schemas.openxmlformats.org/drawingml/2006/main",wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",pic="http://schemas.openxmlformats.org/drawingml/2006/picture";
const rel="http://schemas.openxmlformats.org/package/2006/relationships";
export function docx({image=false,method=8}={}){
 const drawing=image?'<w:p><w:r><w:drawing><wp:inline><wp:extent cx="19050" cy="19050"/><wp:docPr id="1" name="Fixture" descr="Synthetic pixels"/><a:graphic><a:graphicData uri="'+pic+'"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="fixture.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="19050" cy="19050"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>':"";
 const parts={
 "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 "_rels/.rels":'<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+r+'/officeDocument" Target="word/document.xml"/></Relationships>',
 "word/document.xml":'<w:document xmlns:w="'+w+'" xmlns:r="'+r+'" xmlns:a="'+a+'" xmlns:wp="'+wp+'" xmlns:pic="'+pic+'"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Regression heading</w:t></w:r></w:p><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>'+marker+'</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Table cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'+drawing+'</w:body></w:document>',
 "word/_rels/document.xml.rels":'<Relationships xmlns="'+rel+'">'+(image?'<Relationship Id="rId2" Type="'+r+'/image" Target="media/fixture.png"/>':"")+'</Relationships>'
 };
 if(image)parts["word/media/fixture.png"]=png;
 return zip(parts,method);
}
