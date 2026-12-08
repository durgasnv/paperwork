// Sign, fill forms, crop, metadata and page-order helpers. Pure pdf-lib work, no DOM.

export const MM=72/25.4;

// The visible page is the crop box turned by /Rotate. Map a point measured on the visible page
// (points, origin bottom left) into PDF user space. Same geometry as engine.watermarkPlacement.
export function visibleSize(page){
 const crop=page.getCropBox(),angle=((page.getRotation().angle%360)+360)%360;
 return angle===90||angle===270?{width:crop.height,height:crop.width,angle,crop}:{width:crop.width,height:crop.height,angle,crop};
}
export function toPdfPoint({angle,crop},x,y){
 return angle===90?{x:crop.x+crop.width-y,y:crop.y+x}:angle===180?{x:crop.x+crop.width-x,y:crop.y+crop.height-y}:angle===270?{x:crop.x+y,y:crop.y+crop.height-x}:{x:crop.x+x,y:crop.y+y};
}

// ---- Page order (scan helpers) ----
export const reverseOrder=list=>[...list].reverse();
// A sheet-feeder scan of a two-sided stack gives every front, then every back.
// Backs usually come out last-first; backsReversed undoes that.
export function interleaveHalves(list,{backsReversed=true}={}){
 const fronts=list.slice(0,Math.ceil(list.length/2)),backs=list.slice(fronts.length);
 if(backsReversed)backs.reverse();
 const out=[];for(let i=0;i<fronts.length;i++){out.push(fronts[i]);if(i<backs.length)out.push(backs[i]);}
 return out;
}

// ---- Crop ----
export function cropOptions(options){
 const margins={};
 for(const side of ['top','right','bottom','left']){
  const raw=options[side],value=raw===undefined||raw===''?0:Number(raw);
  if(!Number.isFinite(value)||value<0||value>500)throw new Error(`Crop margins must be between 0 and 500 mm (check ${side}).`);
  margins[side]=value*MM;
 }
 if(Object.values(margins).every(v=>v===0))throw new Error('Set at least one crop margin, or drag a box on a page.');
 return margins;
}
export async function cropPdf(PDFLib,bytes,{margins,pages}){
 const doc=await PDFLib.PDFDocument.load(bytes);
 const targets=pages??doc.getPageIndices();
 for(const index of targets){
  const page=doc.getPage(index),geometry=visibleSize(page);
  const left=margins.left,right=geometry.width-margins.right,bottom=margins.bottom,top=geometry.height-margins.top;
  if(right-left<36||top-bottom<36)throw new Error(`The crop leaves less than half an inch of page ${index+1}. Use smaller margins.`);
  const a=toPdfPoint(geometry,left,bottom),b=toPdfPoint(geometry,right,top);
  const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
  page.setCropBox(x,y,Math.abs(a.x-b.x),Math.abs(a.y-b.y));
 }
 return doc.save({useObjectStreams:true});
}

// ---- Sign ----
// placements: [{page, x, y, width, height?}] as fractions of the visible page, origin top left.
export async function signPdf(PDFLib,bytes,{image,imageType='png',placements,date}){
 const {PDFDocument,degrees,rgb,StandardFonts}=PDFLib;
 if(!image)throw new Error('Draw, type or upload a signature first.');
 if(!placements?.length)throw new Error('Click a page in the preview to place your signature.');
 const doc=await PDFDocument.load(bytes),embedded=imageType==='png'?await doc.embedPng(image):await doc.embedJpg(image);
 const font=date?await doc.embedFont(StandardFonts.Helvetica):null;
 for(const place of placements){
  if(!Number.isInteger(place.page)||place.page<0||place.page>=doc.getPageCount())throw new Error('A signature is placed on a page that does not exist.');
  const page=doc.getPage(place.page),geometry=visibleSize(page),{width:W,height:H,angle}=geometry;
  // Height follows the image's own proportions unless the caller fixes it.
  const w=place.width*W,h=place.height!=null?place.height*H:w*embedded.height/embedded.width,left=Math.max(0,Math.min(place.x*W,W-w)),bottom=H-Math.max(0,Math.min(place.y*H,H-h))-h;
  page.drawImage(embedded,{...toPdfPoint(geometry,left,bottom),width:w,height:h,rotate:degrees(angle)});
  if(date){
   const size=Math.max(7,Math.min(14,h*.22));
   page.drawText(date,{...toPdfPoint(geometry,left,bottom-size*1.25),size,font,color:rgb(.15,.15,.15),rotate:degrees(angle)});
  }
 }
 return doc.save({useObjectStreams:true});
}

// ---- Forms ----
function fieldKind(field,PDFLib){
 const {PDFTextField,PDFCheckBox,PDFDropdown,PDFRadioGroup,PDFOptionList}=PDFLib;
 return field instanceof PDFTextField?'text':field instanceof PDFCheckBox?'checkbox':field instanceof PDFDropdown?'dropdown':field instanceof PDFRadioGroup?'radio':field instanceof PDFOptionList?'list':null;
}
export async function readForm(PDFLib,bytes){
 const doc=await PDFLib.PDFDocument.load(bytes),fields=[];
 for(const field of doc.getForm().getFields()){
  const kind=fieldKind(field,PDFLib);if(!kind)continue;
  const entry={name:field.getName(),kind,readOnly:field.isReadOnly()};
  if(kind==='text'){entry.value=field.getText()??'';entry.multiline=field.isMultiline();entry.maxLength=field.getMaxLength();}
  if(kind==='checkbox')entry.value=field.isChecked();
  if(kind==='dropdown'||kind==='list'){entry.options=field.getOptions();entry.value=field.getSelected()[0]??'';}
  if(kind==='radio'){entry.options=field.getOptions();entry.value=field.getSelected()??'';}
  fields.push(entry);
 }
 return fields;
}
export async function fillForm(PDFLib,bytes,{values,flatten}){
 const doc=await PDFLib.PDFDocument.load(bytes),form=doc.getForm();
 if(!form.getFields().length)throw new Error('This PDF has no fillable fields.');
 for(const [name,value] of Object.entries(values)){
  const field=form.getFieldMaybe(name),kind=field&&fieldKind(field,PDFLib);
  if(!kind||field.isReadOnly())continue;
  try{
   if(kind==='text')field.setText(String(value));
   else if(kind==='checkbox')value?field.check():field.uncheck();
   else if(kind==='dropdown'||kind==='list'){if(value)field.select(String(value));else field.clear();}
   else if(kind==='radio'){if(value)field.select(String(value));else field.clear();}
  }catch(error){throw new Error(/WinAnsi|cannot encode/i.test(error.message)?`“${name}” contains characters the form’s font cannot show. Use Latin characters.`:`Could not fill “${name}”: ${error.message}`);}
 }
 if(flatten)form.flatten();
 return doc.save({useObjectStreams:true});
}

// ---- Metadata ----
export const META_FIELDS=[['title','Title'],['author','Author'],['subject','Subject'],['keywords','Keywords'],['creator','Created with'],['producer','PDF producer']];
export async function readMetadata(PDFLib,bytes){
 const doc=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false});
 const info={title:doc.getTitle(),author:doc.getAuthor(),subject:doc.getSubject(),keywords:doc.getKeywords(),creator:doc.getCreator(),producer:doc.getProducer()};
 for(const key of Object.keys(info))info[key]=info[key]??'';
 return {...info,created:doc.getCreationDate()?.toISOString()??'',modified:doc.getModificationDate()?.toISOString()??'',xmp:doc.catalog.has(PDFLib.PDFName.of('Metadata'))};
}
const INFO_KEYS={title:'Title',author:'Author',subject:'Subject',keywords:'Keywords',creator:'Creator',producer:'Producer'};
export async function writeMetadata(PDFLib,bytes,{values={},strip=false}){
 const {PDFDocument,PDFName,PDFHexString}=PDFLib;
 const doc=await PDFDocument.load(bytes,{updateMetadata:false}),info=doc.getInfoDict();
 if(strip){
  for(const key of [...Object.values(INFO_KEYS),'CreationDate','ModDate','Trapped'])info.delete(PDFName.of(key));
  // XMP carries its own copy of title, author and tool names.
  doc.catalog.delete(PDFName.of('Metadata'));
 }else{
  for(const [key,name] of Object.entries(INFO_KEYS)){
   if(!(key in values))continue;
   const value=String(values[key]).trim();
   if(value)info.set(PDFName.of(name),PDFHexString.fromText(value));else info.delete(PDFName.of(name));
  }
  doc.setModificationDate(new Date());
  // Readers prefer the XMP copy over the info dictionary; drop it so the new values are the ones shown.
  doc.catalog.delete(PDFName.of('Metadata'));
 }
 return doc.save({useObjectStreams:true});
}
