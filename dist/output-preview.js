// Render the exact bytes offered for download, including PDFs inside a ZIP.
export function createOutputPreview(root,getLibraries){
 let files=[],generation=0,task,renderTask,doc,page=1,zoom='page',resizeObserver,resizeTimer,stripObserver;
 const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 function dispose(){generation++;resizeObserver?.disconnect();stripObserver?.disconnect();clearTimeout(resizeTimer);renderTask?.cancel();renderTask=null;task?.destroy().catch(()=>{});task=doc=null;}
 function reset(){dispose();files=[];root.replaceChildren();root.hidden=true;}
 function set(entries){reset();files=entries;}
 async function open(){
  dispose();if(!files.length)return;root.hidden=false;
  const header=make('div'),title=make('h3','Finished PDF preview'),close=make('button','Close preview');header.className='output-controls';close.type='button';close.onclick=()=>{dispose();root.hidden=true;};header.append(title,close);
  const select=make('select');select.setAttribute('aria-label','Output file');for(const [i,file] of files.entries()){const option=make('option',file.name);option.value=i;select.append(option);}
  const controls=make('div');controls.className='output-controls';const previous=make('button','← Previous'),next=make('button','Next →'),counter=make('span'),zoomSelect=make('select');
  previous.type=next.type='button';previous.setAttribute('aria-label','Previous output page');next.setAttribute('aria-label','Next output page');zoomSelect.setAttribute('aria-label','Output zoom');
  for(const [value,label] of [['page','Fit page'],[1,'Fit width'],[1.5,'150%'],[2,'200%']]){const option=make('option',label);option.value=value;zoomSelect.append(option);}
  controls.append(previous,counter,next,zoomSelect);const status=make('p');status.setAttribute('role','status');status.className='output-status';const frame=make('div');frame.className='output-frame';frame.tabIndex=0;frame.setAttribute('aria-label','Finished PDF page');
  const strip=make('ol');strip.className='output-strip';strip.setAttribute('aria-label','Pages of the finished PDF');
  root.replaceChildren(header,select,controls,status,strip,frame);
  function markStrip(){for(const b of strip.querySelectorAll('button')){if(Number(b.dataset.page)===page){b.setAttribute('aria-current','page');const box=b.getBoundingClientRect(),view=strip.getBoundingClientRect();if(box.left<view.left||box.right>view.right)strip.scrollLeft+=box.left-view.left-(view.width-box.width)/2;}else b.removeAttribute('aria-current');}}
  function buildStrip(token){
   strip.replaceChildren();strip.hidden=doc.numPages<2;if(strip.hidden)return;
   let queue=Promise.resolve();
   stripObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){stripObserver.unobserve(entry.target);const holder=entry.target,n=Number(holder.dataset.page);
    queue=queue.then(async()=>{if(token!==generation)return;try{const p=await doc.getPage(n),base=p.getViewport({scale:1}),ratio=Math.min(devicePixelRatio||1,2),view=p.getViewport({scale:Math.min(52/base.width,72/base.height)*ratio}),c=make('canvas');c.width=Math.ceil(view.width);c.height=Math.ceil(view.height);c.style.width=`${view.width/ratio}px`;c.style.height=`${view.height/ratio}px`;await p.render({canvasContext:c.getContext('2d'),viewport:view,background:'white'}).promise;if(token===generation)holder.replaceChildren(c);}catch{}});}},{root:strip,rootMargin:'0px 200px'});
   for(let n=1;n<=doc.numPages;n++){const li=make('li'),b=make('button'),holder=make('span'),label=make('span',String(n));b.type='button';b.dataset.page=n;b.setAttribute('aria-label',`Go to page ${n}`);holder.className='strip-page';holder.dataset.page=n;b.append(holder,label);b.onclick=()=>{if(page===n)return;page=n;draw(generation);};li.append(b);strip.append(li);stripObserver.observe(holder);}
  }
  function disable(value){previous.disabled=value||page<=1;next.disabled=value||!doc||page>=doc.numPages;zoomSelect.disabled=value;}
  async function draw(token){
   disable(true);status.textContent='Rendering finished page…';
   try{const pdfPage=await doc.getPage(page);if(token!==generation)return;const base=pdfPage.getViewport({scale:1}),fitWidth=Math.max(80,frame.clientWidth-22),fitPage=Math.min(fitWidth,Math.max(80,(frame.clientHeight-22)*base.width/base.height)),width=zoom==='page'?fitPage:fitWidth*zoom,ratio=Math.min(devicePixelRatio||1,2),view=pdfPage.getViewport({scale:width/base.width*ratio});const canvas=make('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);canvas.style.width=`${width}px`;canvas.style.height=`${width*base.height/base.width}px`;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Finished output page ${page}`);frame.replaceChildren(canvas);renderTask=pdfPage.render({canvasContext:canvas.getContext('2d'),viewport:view,background:'white'});await renderTask.promise;if(token!==generation)return;counter.textContent=`Page ${page} of ${doc.numPages}`;status.textContent='Exact downloaded PDF · preview ready.';markStrip();}
   catch(error){if(token===generation)status.textContent='Could not preview this page. The download remains available.';}
   finally{if(token===generation){renderTask=null;disable(false);}}
  }
  async function load(){dispose();const token=generation;page=1;zoom='page';zoomSelect.value='page';frame.replaceChildren();strip.replaceChildren();counter.textContent='';disable(true);status.textContent='Loading finished PDF…';
   try{const {pdfjs}=await getLibraries();if(token!==generation)return;task=pdfjs.getDocument({data:files[Number(select.value)].bytes.slice()});const loaded=await task.promise;if(token!==generation)return;doc=loaded;buildStrip(token);await draw(token);
    if(token===generation){let lastWidth=frame.clientWidth;resizeObserver=new ResizeObserver(()=>{const width=frame.clientWidth;if(width<=0||Math.abs(width-lastWidth)<1)return;lastWidth=width;clearTimeout(resizeTimer);const redraw=()=>{if(token!==generation)return;if(renderTask){resizeTimer=setTimeout(redraw,50);return;}draw(token);};resizeTimer=setTimeout(redraw,80);});resizeObserver.observe(frame);}}catch(error){if(token===generation){status.textContent='Preview could not load. The download remains available.';disable(true);}}
  }
  select.onchange=load;previous.onclick=()=>{page--;draw(generation);};next.onclick=()=>{page++;draw(generation);};zoomSelect.onchange=()=>{zoom=zoomSelect.value==='page'?'page':Number(zoomSelect.value);draw(generation);};await load();
 }
 return {set,reset,open};
}
