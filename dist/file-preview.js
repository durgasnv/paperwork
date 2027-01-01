// File cards for tools that work on whole files (Merge, Image to PDF, Compress):
// first-page thumbnail, page count and size, in the order the files will be used.
const A4=[595.28,841.89];
const cache=new WeakMap();

function size(n){return n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(1)} MB`;}
const isImage=file=>/\.(png|jpe?g)$/i.test(file.name);

// One file at a time, so a batch of large PDFs does not open every document at once.
let queue=Promise.resolve();
function inspect(file,getLibraries){
 if(!cache.has(file))cache.set(file,new Promise((resolve,reject)=>{queue=queue.then(()=>read(file,getLibraries).then(resolve,reject));}));
 return cache.get(file);
}
async function read(file,getLibraries){
 if(isImage(file)){
  const url=URL.createObjectURL(file),image=new Image();image.src=url;await image.decode();
  return {url,pages:1,width:image.naturalWidth,height:image.naturalHeight};
 }
 const {pdfjs}=await getLibraries();
 let locked=false;const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())});task.onPassword=()=>{locked=true;task.destroy().catch(()=>{});};
 try{
  const doc=await task.promise,page=await doc.getPage(1),view=page.getViewport({scale:1});
  const ratio=Math.min(devicePixelRatio||1,2),scale=Math.min(3,150*ratio/Math.max(view.width,view.height)),viewport=page.getViewport({scale});
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  await page.render({canvasContext:canvas.getContext('2d'),viewport,background:'white'}).promise;
  const blob=await new Promise(done=>canvas.toBlob(done,'image/png'));canvas.width=canvas.height=0;
  return {url:URL.createObjectURL(blob),pages:doc.numPages,width:view.width,height:view.height};
 }catch(error){
  throw new Error(locked?'Password protected. Remove the password, then add the unlocked copy.':'Could not read this PDF. It may be damaged.');
 }finally{task.destroy().catch(()=>{});}
}

export function createFilePreview({root,getLibraries,onMove,onRemove}){
 let generation=0;
 const make=(tag,className,text)=>{const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;};
 function reset(){generation++;root.replaceChildren();root.hidden=true;}
 function update(files,tool,{pageSize='a4'}={}){
  if(!['merge','images','compress'].includes(tool)||!files.length){reset();return;}
  const mine=++generation;root.hidden=false;root.dataset.for=tool;
  const ordered=tool!=='compress';
  const heading=make('h3',null,tool==='merge'?'Merge order':tool==='images'?'Pages, in order':files.length>1?'Files to compress':'File to compress');
  const summary=make('p','file-preview-summary',tool==='compress'?`${files.length} file${files.length===1?'':'s'} · ${size(files.reduce((sum,f)=>sum+f.size,0))} in total`:'Counting pages…');
  const list=make(ordered?'ol':'ul','file-cards');
  const cards=files.map((file,index)=>{
   const card=make('li','file-card');
   const frame=make('div','file-thumb loading-shimmer');
   if(tool==='images'&&pageSize==='a4')frame.classList.add('on-a4');
   const body=make('div','file-card-body');
   if(ordered)body.append(make('span','file-order',String(index+1)));
   const name=make('strong',null,file.name);name.title=file.name;
   const meta=make('span','file-meta',size(file.size));
   body.append(name,meta);
   card.append(frame,body);
   if(ordered&&files.length>1){
    const moves=make('div','file-card-moves');
    for(const [label,offset,text] of [['earlier',-1,'Move up'],['later',1,'Move down']]){
     const b=make('button',null,text);b.type='button';b.setAttribute('aria-label',`Move ${file.name} ${label}`);b.disabled=index+offset<0||index+offset>=files.length;b.onclick=()=>onMove(index,offset);moves.append(b);
    }
    card.append(moves);
   }
   const remove=make('button','file-card-remove','Remove');remove.type='button';remove.setAttribute('aria-label',`Remove ${file.name} from the list`);remove.onclick=()=>onRemove(index);card.append(remove);
   list.append(card);return {card,frame,meta,file};
  });
  root.replaceChildren(heading,summary,list);
  let pages=0,known=0;
  for(const {card,frame,meta,file} of cards){
   inspect(file,getLibraries).then(info=>{
    if(mine!==generation)return;
    const img=make('img');img.alt='';img.src=info.url;
    if(frame.classList.contains('on-a4')){const sheet=make('div','a4-sheet');sheet.style.aspectRatio=`${A4[0]}/${A4[1]}`;sheet.append(img);frame.replaceChildren(sheet);}
    else frame.replaceChildren(img);
    frame.classList.remove('loading-shimmer');
    meta.textContent=isImage(file)?`${info.width} × ${info.height} px · ${size(file.size)}`:`${info.pages} page${info.pages===1?'':'s'} · ${size(file.size)}`;
    pages+=info.pages;
   },error=>{
    if(mine!==generation)return;
    frame.classList.remove('loading-shimmer');frame.replaceChildren(make('span','no-preview','No preview'));card.classList.add('is-unreadable');meta.textContent=error.message;
   }).finally(()=>{
    if(mine!==generation)return;
    if(++known===cards.length&&tool!=='compress')summary.textContent=tool==='merge'?`${files.length} files · ${pages} pages in total → 1 PDF`:`${files.length} image${files.length===1?'':'s'} → ${files.length} page${files.length===1?'':'s'}${pageSize==='a4'?', each fitted to A4':', each sized to the image'}`;
   });
  }
 }
 return {update,reset};
}
