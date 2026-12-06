// Load only the chosen pair, and release PDF workers whenever the pair changes.
export function createCompressionComparison(root) {
 let generation=0, tasks=[], docs=[], renders=[], page=1, zoom=1;
 const node=(tag,text,className)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
 function reset(){
  generation++;for(const render of renders)render.cancel();renders=[];
  for(const task of tasks)task.destroy().catch(()=>{});
  tasks=[];docs=[];root.replaceChildren();root.hidden=true;
 }
 async function show({file,result,pdfjs}){
  reset();const current=generation;page=1;zoom=1;root.hidden=false;
  const header=node('div',null,'comparison-header'),heading=node('h3','Compare compression');
  const close=node('button','Close comparison');close.type='button';close.onclick=reset;header.append(heading,close);
  const filename=node('p',result.name,'comparison-filename');
  const savings=result.unchanged?'Original kept — no file-size saving at this setting.':`${Math.round((1-result.outputSize/result.inputSize)*100)}% smaller · ${(result.inputSize/1024).toFixed(1)} KB → ${(result.outputSize/1024).toFixed(1)} KB`;
  const metrics=node('p',savings,'comparison-metrics');
  const status=node('p','Loading page comparison…');status.setAttribute('role','status');status.className='comparison-status';
  const controls=node('div',null,'comparison-controls'),previous=node('button','← Previous'),next=node('button','Next →'),counter=node('span','Page 1');
  previous.type=next.type='button';previous.setAttribute('aria-label','Previous comparison page');next.setAttribute('aria-label','Next comparison page');
  const zoomLabel=node('label','Zoom '),zoomSelect=node('select');zoomSelect.setAttribute('aria-label','Comparison zoom');
  for(const [value,text] of [['1','Fit width'],['1.5','150%'],['2','200%']]){const option=node('option',text);option.value=value;zoomSelect.append(option);}zoomLabel.append(zoomSelect);
  const viewLabel=node('label','View '),viewSelect=node('select');viewSelect.setAttribute('aria-label','Comparison view');
  for(const [value,text] of [['side','Side by side'],['swipe','Swipe']]){const option=node('option',text);option.value=value;viewSelect.append(option);}viewLabel.append(viewSelect);
  controls.append(previous,counter,next,zoomLabel,viewLabel);
  const panes=node('div',null,'comparison-panes');
  const frames=['Original',result.unchanged?'Result · original kept':'Compressed result'].map(label=>{const pane=node('section',null,'comparison-pane'),title=node('h4',label),frame=node('div',null,'comparison-frame');frame.tabIndex=0;frame.setAttribute('aria-label',`${label} preview; scroll to inspect`);pane.append(title,frame);panes.append(pane);return frame;});
  let scrolling=false;
  frames.forEach((frame,index)=>frame.addEventListener('scroll',()=>{if(scrolling)return;scrolling=true;frames[1-index].scrollTop=frame.scrollTop;frames[1-index].scrollLeft=frame.scrollLeft;scrolling=false;}));
  // Swipe: both renders stacked, the result revealed from the right edge of a draggable divider.
  const swipe=node('div',null,'comparison-swipe');swipe.hidden=true;
  const swipeFrame=node('div',null,'comparison-swipe-frame');swipeFrame.tabIndex=0;swipeFrame.setAttribute('aria-label','Original and result overlaid; move the slider to compare');
  const stack=node('div',null,'comparison-stack'),under=node('canvas'),over=node('canvas'),divider=node('span',null,'comparison-divider');
  under.setAttribute('role','img');under.setAttribute('aria-label','Original page');over.setAttribute('role','img');over.setAttribute('aria-label','Result page');
  stack.append(under,over,divider);swipeFrame.append(stack);
  const slider=node('input');slider.type='range';slider.min='0';slider.max='100';slider.value='50';slider.setAttribute('aria-label','Swipe position: original on the left, result on the right');
  const legend=node('p',null,'comparison-legend');legend.append(node('span','Original'),node('span','Result'));
  swipe.append(swipeFrame,slider,legend);
  function setSwipe(){const at=Number(slider.value);over.style.clipPath=`inset(0 0 0 ${at}%)`;divider.style.left=`${at}%`;}
  slider.oninput=setSwipe;
  function copyInto(target,source){target.width=source.width;target.height=source.height;target.style.width=source.style.width;target.style.height=source.style.height;target.getContext('2d').drawImage(source,0,0);}
  function syncSwipe(){const [a,b]=frames.map(frame=>frame.querySelector('canvas'));if(a&&b){copyInto(under,a);copyInto(over,b);setSwipe();
   // Keep the slider as wide as the page so the handle sits on the divider.
   const width=`min(100%, ${parseFloat(a.style.width)+18}px)`;slider.style.width=width;legend.style.width=width;}}
  // Re-render on switch: each view sizes the pages to its own frame width.
  viewSelect.onchange=()=>{const swiping=viewSelect.value==='swipe';swipe.hidden=!swiping;panes.hidden=swiping;if(docs.length)draw();};
  root.append(header,filename,metrics,controls,status,panes,swipe);
  function disabled(value){previous.disabled=value||page<=1;next.disabled=value||!docs[0]||page>=docs[0].numPages;zoomSelect.disabled=value;}
  disabled(true);
  async function draw(){
   if(current!==generation)return;disabled(true);status.textContent='Rendering both pages…';
   try{
    const pages=await Promise.all(docs.map(doc=>doc.getPage(page)));
    if(current!==generation)return;
    renders=pages.map((pdfPage,index)=>{
     const view=pdfPage.getViewport({scale:1});
     const width=Math.max(120,Math.min(500,(frames[index].clientWidth||swipeFrame.clientWidth)-20))*zoom;
     const ratio=Math.min(window.devicePixelRatio||1,2),viewport=pdfPage.getViewport({scale:width/view.width*ratio});
     const canvas=node('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
     canvas.style.width=`${width}px`;canvas.style.height=`${width*view.height/view.width}px`;
     canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${index===0?'Original':'Result'} page ${page}`);
     frames[index].replaceChildren(canvas);frames[index].scrollTop=frames[index].scrollLeft=0;
     return pdfPage.render({canvasContext:canvas.getContext('2d'),viewport,background:'white'});
    });
    await Promise.all(renders.map(render=>render.promise));
    if(current!==generation)return;
    counter.textContent=`Page ${page} of ${docs[0].numPages}`;status.textContent='Both previews ready. Zoom and scroll to inspect details.';
    if(!swipe.hidden)syncSwipe();
   }catch(error){if(current===generation)status.textContent='Preview unavailable for this page. Your download is still available.';}
   finally{if(current===generation){renders=[];disabled(false);}}
  }
  previous.onclick=()=>{page--;draw();};next.onclick=()=>{page++;draw();};zoomSelect.onchange=()=>{zoom=Number(zoomSelect.value);draw();};
  try{
   const original=new Uint8Array(await file.arrayBuffer());if(current!==generation)return;
   tasks=[pdfjs.getDocument({data:original}),pdfjs.getDocument({data:result.bytes.slice()})];
   for(const task of tasks)task.onPassword=()=>task.destroy().catch(()=>{});
   const loaded=await Promise.allSettled(tasks.map(task=>task.promise));
   if(current!==generation)return;
   if(loaded.some(item=>item.status==='rejected'))throw new Error('Preview could not load.');
   docs=loaded.map(item=>item.value);
   if(docs[0].numPages!==docs[1].numPages)throw new Error('Page counts differ.');
   await draw();
  }catch(error){if(current===generation){status.textContent='Could not load this comparison. Your download is still available.';disabled(true);for(const task of tasks)task.destroy().catch(()=>{});tasks=[];docs=[];}}
 }
 return {show,reset};
}
