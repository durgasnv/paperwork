// Redact, add text, header & footer, resize and text export. Pure pdf-lib work, no DOM.
import {visibleSize,toPdfPoint,MM} from './pdf-edit.js';
import {watermarkPlacement} from './engine.js';

const hexColor=(rgb,hex)=>rgb(...[1,3,5].map(at=>parseInt(hex.slice(at,at+2),16)/255));

// ---- Redact ----
// Boxes are fractions of the visible page, origin top left. Painted a pixel wide of the box, never short of it.
export function paintBoxes(context,boxes,width,height){
 context.fillStyle='#000000';
 for(const box of boxes){
  const x=Math.floor(box.x*width)-1,y=Math.floor(box.y*height)-1;
  context.fillRect(x,y,Math.ceil((box.x+box.width)*width)+1-x,Math.ceil((box.y+box.height)*height)+1-y);
 }
}

// PDFs often share one resource list between pages, so a page can hold images or text blocks it never shows.
// Keep only what each page's own content names; otherwise a clean page could carry a redacted page's content along.
function resourceCleaner(PDFLib,context){
 const {PDFName,PDFDict,PDFStream,PDFRawStream,decodePDFRawStream}=PDFLib,name=text=>PDFName.of(text),seen=new Set();
 const latin1=new TextDecoder('latin1');
 const read=stream=>latin1.decode(stream instanceof PDFRawStream?decodePDFRawStream(stream).decode():stream.getUnencodedContents());
 const namesIn=text=>new Set([...text.matchAll(/\/([^\x00\s()<>[\]{}/%]+)/g)].map(match=>PDFName.of(match[1])));
 const isForm=item=>item instanceof PDFStream&&item.dict.lookup(name('Subtype'))===name('Form');
 function cleanStream(stream){
  if(!(stream instanceof PDFStream)||seen.has(stream))return;seen.add(stream);
  const resources=stream.dict.lookupMaybe(name('Resources'),PDFDict);
  if(resources)stream.dict.set(name('Resources'),clean(resources,read(stream)));
 }
 function clean(resources,text){
  // A form with no resources of its own borrows these, so what it names counts as used too.
  const forms=resources.lookupMaybe(name('XObject'),PDFDict),borrowed=new Set();let used=namesIn(text),grew=true;
  while(grew){
   grew=false;
   for(const key of forms?.keys()||[]){
    const form=forms.lookup(key);if(!used.has(key)||borrowed.has(key)||!isForm(form)||form.dict.has(name('Resources')))continue;
    borrowed.add(key);for(const more of namesIn(read(form)))used.add(more);grew=true;
   }
  }
  const copy=resources.clone(context);
  for(const kind of ['XObject','Pattern','ExtGState','Properties','Shading','Font']){
   const list=copy.lookupMaybe(name(kind),PDFDict)?.clone(context);if(!list)continue;
   for(const key of list.keys()){
    if(!used.has(key)){list.delete(key);continue;}
    const item=list.lookup(key);
    if(isForm(item)||(kind==='Pattern'&&item instanceof PDFStream))cleanStream(item);
    if(kind==='ExtGState'){const mask=item instanceof PDFDict?item.lookup(name('SMask')):null;if(mask instanceof PDFDict)cleanStream(mask.lookup(name('G')));}
   }
   copy.set(name(kind),list);
  }
  return copy;
 }
 return {read,clean,cleanStream};
}

const annotationsOf=(PDFLib,node)=>(node.Annots()?.asArray()||[]).map(ref=>node.context.lookup(ref)).filter(item=>item instanceof PDFLib.PDFDict);

function cleanKeptPage(PDFLib,node,cleaner){
 const {PDFName,PDFDict,PDFArray,PDFStream}=PDFLib,contents=node.Contents();
 const streams=contents instanceof PDFArray?contents.asArray().map(ref=>node.context.lookup(ref)):contents?[contents]:[];
 const resources=node.Resources();if(resources)node.set(PDFName.of('Resources'),cleaner.clean(resources,streams.map(cleaner.read).join('\n')));
 node.delete(PDFName.of('PieceInfo'));node.delete(PDFName.of('B'));
 for(const annotation of annotationsOf(PDFLib,node)){
  // Form fields link to every other field through their parent. The drawn answer stays; the link goes.
  annotation.delete(PDFName.of('Parent'));
  const looks=annotation.lookup(PDFName.of('AP'));if(!(looks instanceof PDFDict))continue;
  for(const key of looks.keys()){
   const look=looks.lookup(key);
   if(look instanceof PDFStream)cleaner.cleanStream(look);
   else if(look instanceof PDFDict)for(const state of look.keys())cleaner.cleanStream(look.lookup(state));
  }
 }
}
function emptyPage(PDFLib,node){
 for(const annotation of annotationsOf(PDFLib,node))for(const key of annotation.keys())annotation.delete(key);
 for(const key of node.keys())if(!['/Type','/Parent','/MediaBox'].includes(key.toString()))node.delete(key);
}

/**
 * Pages in `pages` come back as pictures; the rest keep their text. The result is a new document, so nothing
 * from the original (bookmarks, attachments, properties, replaced pages) is left inside it.
 * `rasterize(index)` returns {bytes,width,height}: a JPEG with its boxes already painted, and its size in points.
 */
export async function redactPdf(PDFLib,bytes,{pages,rasterize}){
 if(!pages?.length)throw new Error('Drag a box over what you want to hide first.');
 const {PDFDocument}=PDFLib,source=await PDFDocument.load(bytes),count=source.getPageCount(),pictures=new Set(pages);
 if(pages.some(index=>!Number.isInteger(index)||index<0||index>=count))throw new Error('A redaction is on a page that does not exist.');
 const cleaner=resourceCleaner(PDFLib,source.context);
 // A page that can't be checked becomes a picture as well, rather than being trusted.
 for(const index of source.getPageIndices())if(!pictures.has(index)){try{cleanKeptPage(PDFLib,source.getPage(index).node,cleaner);}catch{pictures.add(index);}}
 for(const index of pictures)emptyPage(PDFLib,source.getPage(index).node);
 const output=await PDFDocument.create(),kept=source.getPageIndices().filter(index=>!pictures.has(index));
 const copies=new Map((await output.copyPages(source,kept)).map((page,at)=>[kept[at],page]));
 for(let index=0;index<count;index++){
  if(copies.has(index)){output.addPage(copies.get(index));continue;}
  const picture=await rasterize(index),page=output.addPage([picture.width,picture.height]);
  page.drawImage(await output.embedJpg(picture.bytes),{x:0,y:0,width:picture.width,height:picture.height});
 }
 return output.save({useObjectStreams:true});
}

// ---- Add text ----
// Line spacing, and where the first baseline sits below the top of the text, as multiples of the text size.
// The preview uses the same line height, which puts the browser's baseline in the same place.
export const TEXT_LINE=1.2,TEXT_BASELINE=.9465;
// items: [{page,x,y,text,size,color}], x and y as fractions of the visible page, origin top left.
export async function addTextPdf(PDFLib,bytes,{items}){
 const {PDFDocument,StandardFonts,degrees,rgb}=PDFLib,filled=(items||[]).filter(item=>item.text.trim());
 if(!filled.length)throw new Error('Click a page and type some text first.');
 const doc=await PDFDocument.load(bytes),font=await doc.embedFont(StandardFonts.Helvetica);
 for(const item of filled){
  const size=Number(item.size);
  if(!Number.isInteger(item.page)||item.page<0||item.page>=doc.getPageCount())throw new Error('Some text is on a page that does not exist.');
  if(!Number.isFinite(size)||size<6||size>120)throw new Error('Added text must be between 6 and 120 points.');
  if(!/^#[0-9a-f]{6}$/i.test(item.color))throw new Error('Choose a valid text color.');
  const page=doc.getPage(item.page),geometry=visibleSize(page),lines=item.text.replaceAll('\t','    ').split(/\r?\n/);
  try{lines.forEach(line=>font.encodeText(line));}catch{throw new Error('Added text supports Latin characters only. Remove the characters it can’t show.');}
  lines.forEach((line,at)=>{
   if(!line.trim())return;
   const down=item.y*geometry.height+(TEXT_BASELINE+at*TEXT_LINE)*size;
   page.drawText(line,{...toPdfPoint(geometry,item.x*geometry.width,geometry.height-down),size,font,color:hexColor(rgb,item.color),rotate:degrees(geometry.angle)});
  });
 }
 return doc.save({useObjectStreams:true});
}

// ---- Header & footer ----
export function headerOptions(options){
 const header=String(options.header??'').trim(),footer=String(options.footer??'').trim(),size=Number(options.size??10);
 if(!header&&!footer)throw new Error('Type a header or a footer.');
 if(header.length>120||footer.length>120)throw new Error('Headers and footers must be 120 characters or fewer.');
 if(!Number.isFinite(size)||size<6||size>36)throw new Error('Header size must be between 6 and 36 points.');
 const align=value=>{if(!['left','center','right'].includes(value))throw new Error('Choose left, center or right.');return value;};
 return {header,footer,size,headerAlign:align(options.headerAlign??'center'),footerAlign:align(options.footerAlign??'center'),skipFirst:!!options.skipFirst};
}
// What each page gets: a list of stamps, empty for a skipped cover.
export function headerStamps(count,settings,{file='',date=''}={}){
 return Array.from({length:count},(_,index)=>{
  if(settings.skipFirst&&index===0)return [];
  const values={page:index+1,total:count,file,date},fill=text=>text.replace(/\{(page|total|file|date)\}/g,(_,key)=>values[key]);
  return [['top',settings.header,settings.headerAlign],['bottom',settings.footer,settings.footerAlign]].filter(([,text])=>text)
   .map(([edge,text,align])=>({text:fill(text),size:settings.size,position:`${edge}-${align}`,color:'#333333',opacity:1})).filter(stamp=>stamp.text.trim());
 });
}
export async function headerPdf(PDFLib,bytes,options,values){
 const settings=headerOptions(options),{PDFDocument,StandardFonts,degrees,rgb}=PDFLib;
 const doc=await PDFDocument.load(bytes),font=await doc.embedFont(StandardFonts.Helvetica),stamps=headerStamps(doc.getPageCount(),settings,values);
 try{stamps.flat().forEach(stamp=>font.encodeText(stamp.text));}catch{throw new Error('Headers and footers support Latin characters only. Check the text and the file name.');}
 doc.getPages().forEach((page,index)=>{
  for(const stamp of stamps[index]){
   const {angle,...placement}=watermarkPlacement(page,font,stamp);
   page.drawText(stamp.text,{...placement,rotate:degrees(angle),font,color:hexColor(rgb,stamp.color)});
  }
 });
 return doc.save({useObjectStreams:true});
}

// ---- Resize pages ----
export const PAPERS={a4:['A4',595.28,841.89],letter:['Letter',612,792],legal:['Legal',612,1008],a3:['A3',841.89,1190.55],a5:['A5',419.53,595.28]};
export function resizeOptions(options){
 const paper=options.paper??'a4',orientation=options.orientation??'auto',margin=Number(options.margin||0);
 if(!Object.hasOwn(PAPERS,paper))throw new Error('Choose a paper size from the list.');
 if(!['auto','portrait','landscape'].includes(orientation))throw new Error('Choose Auto, Portrait or Landscape.');
 if(!Number.isFinite(margin)||margin<0||margin>50)throw new Error('The resize margin must be between 0 and 50 mm.');
 return {paper,orientation,margin:margin*MM};
}
// Auto keeps each page's own direction.
export function resizeTarget(width,height,{paper,orientation}){
 const [,short,long]=PAPERS[paper],landscape=orientation==='landscape'||(orientation==='auto'&&width>height);
 return landscape?{width:long,height:short}:{width:short,height:long};
}
export async function resizePdf(PDFLib,bytes,options){
 const settings=resizeOptions(options),{PDFDocument,PDFName,PDFOperator,PDFOperatorNames:Op,pushGraphicsState,popGraphicsState,concatTransformationMatrix,rectangle,clip}=PDFLib;
 const doc=await PDFDocument.load(bytes);
 for(const page of doc.getPages()){
  const {width,height,angle,crop}=visibleSize(page),target=resizeTarget(width,height,settings),{margin}=settings;
  const scale=Math.min((target.width-2*margin)/width,(target.height-2*margin)/height),turned=angle===90||angle===270;
  const W=turned?target.height:target.width,H=turned?target.width:target.height;
  if(page.node.Contents()){
   page.node.normalize();
   // Clip to the old visible area, so anything cropped away stays hidden in the new margins.
   const start=doc.context.contentStream([pushGraphicsState(),concatTransformationMatrix(scale,0,0,scale,0,0),rectangle(crop.x,crop.y,crop.width,crop.height),clip(),PDFOperator.of(Op.EndPath)]);
   page.node.wrapContentStreams(doc.context.register(start),doc.context.register(doc.context.contentStream([popGraphicsState()])));
  }
  page.scaleAnnotations(scale,scale);
  const x=crop.x*scale-(W-crop.width*scale)/2,y=crop.y*scale-(H-crop.height*scale)/2;
  page.setMediaBox(x,y,W,H);page.setCropBox(x,y,W,H);
  for(const key of ['BleedBox','TrimBox','ArtBox','UserUnit'])page.node.delete(PDFName.of(key));
 }
 return doc.save({useObjectStreams:true});
}

// ---- PDF to text ----
export const textFromItems=items=>items.map(item=>(item.str??'')+(item.hasEOL?'\n':'')).join('').replace(/[ \t]+\n/g,'\n').trim();
export function joinPages(pages,{labels=true}={}){
 return pages.map((text,index)=>labels?`--- Page ${index+1} ---\n${text||'[No text on this page]'}`:text).filter(Boolean).join('\n\n')+'\n';
}
