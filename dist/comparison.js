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
  controls.append(previous,counter,next,zoomLabel);
  const panes=node('div',null,'comparison-panes');
  const frames=['Original',result.unchanged?'Result · original kept':'Compressed result'].map(label=>{const pane=node('section',null,'comparison-pane'),title=node('h4',label),frame=node('div',null,'comparison-frame');frame.tabIndex=0;frame.setAttribute('aria-label',`${label} preview; scroll to inspect`);pane.append(title,frame);panes.append(pane);return frame;});
  let scrolling=false;
  frames.forEach((frame,index)=>frame.addEventListener('scroll',()=>{if(scrolling)return;scrolling=true;frames[1-index].scrollTop=frame.scrollTop;frames[1-index].scrollLeft=frame.scrollLeft;scrolling=false;}));
  root.append(header,filename,metrics,controls,status,panes);
  function disabled(value){previous.disabled=value||page<=1;next.disabled=value||!docs[0]||page>=docs[0].numPages;zoomSelect.disabled=value;}
  disabled(true);
  async function draw(){
   if(current!==generation)return;disabled(true);status.textContent='Rendering both pages…';
   try{
    const pages=await Promise.all(docs.map(doc=>doc.getPage(page)));
    if(current!==generation)return;
    renders=pages.map((pdfPage,index)=>{
     const view=pdfPage.getViewport({scale:1});
     const width=Math.max(200,Math.min(500,frames[index].clientWidth-20))*zoom;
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
