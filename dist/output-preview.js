// Render the exact bytes offered for download, including PDFs inside a ZIP.
export function createOutputPreview(root,getLibraries){
 let files=[],generation=0,task,renderTask,doc,page=1,zoom='page',resizeObserver,resizeTimer;
 const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 function dispose(){generation++;resizeObserver?.disconnect();clearTimeout(resizeTimer);renderTask?.cancel();renderTask=null;task?.destroy().catch(()=>{});task=doc=null;}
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
  root.replaceChildren(header,select,controls,status,frame);
  function disable(value){previous.disabled=value||page<=1;next.disabled=value||!doc||page>=doc.numPages;zoomSelect.disabled=value;}
  async function draw(token){
   disable(true);status.textContent='Rendering finished page…';
   try{const pdfPage=await doc.getPage(page);if(token!==generation)return;const base=pdfPage.getViewport({scale:1}),fitWidth=Math.max(80,frame.clientWidth-22),fitPage=Math.min(fitWidth,Math.max(80,(frame.clientHeight-22)*base.width/base.height)),width=zoom==='page'?fitPage:fitWidth*zoom,ratio=Math.min(devicePixelRatio||1,2),view=pdfPage.getViewport({scale:width/base.width*ratio});const canvas=make('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);canvas.style.width=`${width}px`;canvas.style.height=`${width*base.height/base.width}px`;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Finished output page ${page}`);frame.replaceChildren(canvas);renderTask=pdfPage.render({canvasContext:canvas.getContext('2d'),viewport:view,background:'white'});await renderTask.promise;if(token!==generation)return;counter.textContent=`Page ${page} of ${doc.numPages}`;status.textContent='Exact downloaded PDF · preview ready.';}
   catch(error){if(token===generation)status.textContent='Could not preview this page. The download remains available.';}
   finally{if(token===generation){renderTask=null;disable(false);}}
  }
  async function load(){dispose();const token=generation;page=1;zoom='page';zoomSelect.value='page';frame.replaceChildren();counter.textContent='';disable(true);status.textContent='Loading finished PDF…';
   try{const {pdfjs}=await getLibraries();if(token!==generation)return;task=pdfjs.getDocument({data:files[Number(select.value)].bytes.slice()});const loaded=await task.promise;if(token!==generation)return;doc=loaded;await draw(token);
    if(token===generation){let lastWidth=frame.clientWidth;resizeObserver=new ResizeObserver(()=>{const width=frame.clientWidth;if(width<=0||Math.abs(width-lastWidth)<1)return;lastWidth=width;clearTimeout(resizeTimer);const redraw=()=>{if(token!==generation)return;if(renderTask){resizeTimer=setTimeout(redraw,50);return;}draw(token);};resizeTimer=setTimeout(redraw,80);});resizeObserver.observe(frame);}}catch(error){if(token===generation){status.textContent='Preview could not load. The download remains available.';disable(true);}}
  }
  select.onchange=load;previous.onclick=()=>{page--;draw(generation);};next.onclick=()=>{page++;draw(generation);};zoomSelect.onchange=()=>{zoom=zoomSelect.value==='page'?'page':Number(zoomSelect.value);draw(generation);};await load();
 }
 return {set,reset,open};
}
