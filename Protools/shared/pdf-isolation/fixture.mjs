export function fixture(count=1,withText=false){
 if(!Number.isSafeInteger(count)||count<1||count>101)throw Error("Fixture page count");
 const stream=withText?"BT /F1 12 Tf 72 720 Td (PROSE synthetic text) Tj ET":"";
 const objects=["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids ["+Array.from({length:count},(_,i)=>(i+4)+" 0 R").join(" ")+"] /Count "+count+" >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream"];
 for(let n=0;n<count;n++)objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources "+(withText?"<< /Font << /F1 "+(count+4)+" 0 R >> >>":"<< >>")+" /Contents 3 0 R >>");
 if(withText)objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
 let pdf="%PDF-1.4\n";const offsets=[0];
 for(const [i,obj] of objects.entries()){offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+obj+"\nendobj\n";}
 const xref=pdf.length;pdf+="xref\n0 "+offsets.length+"\n0000000000 65535 f \n";
 for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,"0")+" 00000 n \n";
 pdf+="trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 return new TextEncoder().encode(pdf);
}
