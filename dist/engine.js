export function parsePages(value, count) {
 if (!value.trim()) throw new Error('Enter at least one page or range.');
 const result=[];
 for(const part of value.split(',')){
  const match=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
  if(!match)throw new Error('Use page numbers and ranges, for example 1, 3-5.');
  const start=Number(match[1]),end=Number(match[2]||start);
  if(start<1||end>count||end<start)throw new Error(`Pages must be between 1 and ${count}, with ranges in ascending order.`);
  for(let i=start;i<=end;i++)result.push(i-1);
 }
 return [...new Set(result)];
}
export async function transform(PDFLib, kind, sources, options={}){
 const {PDFDocument,degrees,rgb,StandardFonts}=PDFLib;
 const load=bytes=>PDFDocument.load(bytes);
 const first=await load(sources[0]);
 const output=await PDFDocument.create();
 if(kind==='merge'){
  if(sources.length<2)throw new Error('Choose at least two PDFs to merge.');
  for(const bytes of sources){const doc=await load(bytes);for(const p of await output.copyPages(doc,doc.getPageIndices()))output.addPage(p);}
 }else if(kind==='organize'){
  const pages=options.layout;
  if(!Array.isArray(pages)||!pages.length)throw new Error('Keep at least one page in the document.');
  const seen=new Set();
  for(const entry of pages){
   if(!Number.isInteger(entry.index)||entry.index<0||entry.index>=first.getPageCount()||seen.has(entry.index))throw new Error('Invalid or duplicate page in organizer.');
   if(!Number.isInteger(entry.rotation)||entry.rotation%90!==0)throw new Error('Page rotations must be multiples of 90 degrees.');
   seen.add(entry.index);
   const [page]=await output.copyPages(first,[entry.index]);
   page.setRotation(degrees(((page.getRotation().angle+entry.rotation)%360+360)%360));
   output.addPage(page);
  }
 }else if(['split','extract','remove'].includes(kind)){
  let indices=parsePages(options.pages,first.getPageCount());
  if(kind==='remove')indices=first.getPageIndices().filter(i=>!indices.includes(i));
  if(!indices.length)throw new Error('Keep at least one page in the document.');
  for(const p of await output.copyPages(first,indices))output.addPage(p);
 }else {
  if(kind==='rotate')first.getPages().forEach(p=>p.setRotation(degrees((p.getRotation().angle+Number(options.angle))%360)));
  if(kind==='watermark'||kind==='numbers'){
   const font=await first.embedFont(StandardFonts.Helvetica);
   if(kind==='watermark'&&!options.text.trim())throw new Error('Enter watermark text.');
   first.getPages().forEach((p,i)=>{
    const text=kind==='numbers'?`${i+1} / ${first.getPageCount()}`:options.text;
    const size=kind==='numbers'?11:Math.min(48,p.getWidth()/(Math.max(text.length,1)*.65));
    const width=font.widthOfTextAtSize(text,size);
    p.drawText(text,{x:Math.max(10,(p.getWidth()-width)/2),y:kind==='numbers'?20:p.getHeight()/2,size,font,color:rgb(.3,.4,.3),opacity:kind==='numbers'?1:.25});
   });
  }
  return first.save({useObjectStreams:true});
 }
 return output.save({useObjectStreams:true});
}
