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
export function watermarkOptions(options){
 const text=String(options.text??'').trim();
 if(!text)throw new Error('Enter watermark text.');
 if(text.length>80)throw new Error('Watermark text must be 80 characters or fewer.');
 const size=options.size===undefined?48:Number(options.size);
 const opacity=options.opacity===undefined?.25:Number(options.opacity);
 const color=options.color??'#4d664d',position=options.position??'center';
 if(!Number.isFinite(size)||size<8||size>120)throw new Error('Text size must be between 8 and 120 points.');
 if(!Number.isFinite(opacity)||opacity<.05||opacity>1)throw new Error('Opacity must be between 5% and 100%.');
 if(!/^#[0-9a-f]{6}$/i.test(color))throw new Error('Choose a valid watermark color.');
 if(!['top-left','top-center','top-right','middle-left','center','middle-right','bottom-left','bottom-center','bottom-right'].includes(position))throw new Error('Choose a valid watermark position.');
 return {text,size,opacity,color,position};
}
export function watermarkPlacement(page,font,options){
 const crop=page.getCropBox(),angle=((page.getRotation().angle%360)+360)%360;
 const vertical=angle===90||angle===270,w=vertical?crop.height:crop.width,h=vertical?crop.width:crop.height;
 const margin=Math.min(24,w/10,h/10);
 const size=Math.min(options.size,(w-2*margin)/font.widthOfTextAtSize(options.text,1),(h-2*margin)/font.heightAtSize(1));
 const width=font.widthOfTextAtSize(options.text,size),ascent=font.heightAtSize(size,{descender:false});
 const height=font.heightAtSize(size),descent=height-ascent;
 const x=options.position.endsWith('left')?margin:options.position.endsWith('right')?w-margin-width:(w-width)/2;
 const y=options.position.startsWith('top')?h-margin-ascent:options.position.startsWith('bottom')?margin+descent:(h-height)/2+descent;
 const point=angle===90?{x:crop.x+crop.width-y,y:crop.y+x}:angle===180?{x:crop.x+crop.width-x,y:crop.y+crop.height-y}:angle===270?{x:crop.x+y,y:crop.y+crop.height-x}:{x:crop.x+x,y:crop.y+y};
 return {...point,size,angle};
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
  if(kind==='watermark'){
   const settings=watermarkOptions(options),font=await first.embedFont(StandardFonts.Helvetica);
   try{font.encodeText(settings.text);}catch{throw new Error('This font supports Latin text. Remove unsupported characters from the watermark.');}
   const color=rgb(...[1,3,5].map(start=>parseInt(settings.color.slice(start,start+2),16)/255));
   for(const page of first.getPages()){
    const {angle,...placement}=watermarkPlacement(page,font,settings);
    page.drawText(settings.text,{...placement,rotate:degrees(angle),font,color,opacity:settings.opacity});
   }
  }
  if(kind==='numbers'){
   const font=await first.embedFont(StandardFonts.Helvetica);
   first.getPages().forEach((page,index)=>{
    const text=`${index+1} / ${first.getPageCount()}`,size=11,width=font.widthOfTextAtSize(text,size);
    page.drawText(text,{x:Math.max(10,(page.getWidth()-width)/2),y:20,size,font,color:rgb(.3,.4,.3),opacity:1});
   });
  }
  return first.save({useObjectStreams:true});
 }
 return output.save({useObjectStreams:true});
}
