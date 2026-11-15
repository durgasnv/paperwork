// Page state is kept separate from rendered thumbnails and exported PDF bytes.
export function createPagePreview({root, getLibraries, onChange, onError}) {
  let version=0, documentTask, doc, observer, state=[], mode, source, loading=false, dragIndex;
  let queue=Promise.resolve();
  const grid=document.createElement('div');
  const status=document.createElement('p');
  status.setAttribute('role','status');
  grid.className='page-grid';
  function reset(){
    version++;
    observer?.disconnect();
    documentTask?.destroy().catch(()=>{});
    documentTask=doc=null;
    state=[];source=null;loading=false;queue=Promise.resolve();
    root.replaceChildren();root.hidden=true;onChange();
  }
  function selected(){
    const input=document.querySelector('#pages');
    if(!input)return new Set();
    try {
      const values=[];
      for(const part of input.value.split(',')){
        const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
        if(!m)return new Set();
        const a=Number(m[1]),b=Number(m[2]||a);
        if(a<1||b>state.length||a>b)return new Set();
        for(let n=a;n<=b;n++)values.push(n-1);
      }
      return new Set(values);
    }catch{return new Set();}
  }
  function syncSelection(){
    if(mode==='organize'||mode==='preview')return;
    const set=selected();
    grid.querySelectorAll('.page-select').forEach(b=>{
      const checked=set.has(Number(b.dataset.index));
      b.setAttribute('aria-pressed',String(checked));
      b.closest('.page-tile').classList.toggle('selected',checked);
    });
  }
  function change(){onChange();}
  function move(index,offset){
    const position=state.findIndex(p=>p.index===index),next=position+offset;
    if(next<0||next>=state.length)return;
    [state[position],state[next]]=[state[next],state[position]];
    render();change();
    grid.querySelector(`[data-index="${index}"] button`)?.focus();
  }
  function button(text,label,action){const b=document.createElement('button');b.type='button';b.textContent=text;b.setAttribute('aria-label',label);b.onclick=action;return b;}
  function render(){
    observer?.disconnect();grid.replaceChildren();
    const current=version;
    observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);const tile=entry.target,p=state.find(p=>p.index===Number(tile.dataset.index));
        queue=queue.then(async()=>{
          if(current!==version||!doc||!p||!tile.isConnected)return;
          const canvas=tile.querySelector('canvas');
          try{
            const page=await doc.getPage(p.index+1);
            if(current!==version||!tile.isConnected)return;
            const view=page.getViewport({scale:1,rotation:(page.rotate+p.rotation)%360});
            const sized=page.getViewport({scale:Math.min(1,180/Math.max(view.width,view.height)),rotation:(page.rotate+p.rotation)%360});
            canvas.width=Math.ceil(sized.width);canvas.height=Math.ceil(sized.height);
            await page.render({canvasContext:canvas.getContext('2d'),viewport:sized,background:'white'}).promise;
            tile.querySelector('.thumbnail-note').hidden=true;
          }catch(e){if(current===version&&tile.isConnected)tile.querySelector('.thumbnail-note').textContent='Preview unavailable';}
        });
      }
    },{rootMargin:'150px'});
    for(const [position,p] of state.entries()){
      const tile=document.createElement('article');tile.className='page-tile';tile.dataset.index=p.index;
      const preview=document.createElement('div');preview.className='page-image';
      const canvas=document.createElement('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Preview of original page ${p.index+1}`);canvas.width=1;canvas.height=1;
      const note=document.createElement('span');note.className='thumbnail-note';note.textContent='Loading preview…';preview.append(canvas,note);tile.append(preview);
      if(mode==='organize'){
        const label=document.createElement('strong');label.textContent=`${position+1}. Page ${p.index+1}`;tile.append(label);
        const actions=document.createElement('div');actions.className='page-actions';
        const left=button('←',`Move page ${p.index+1} earlier`,()=>move(p.index,-1));left.disabled=position===0;
        const right=button('→',`Move page ${p.index+1} later`,()=>move(p.index,1));right.disabled=position===state.length-1;
        actions.append(left,right,button('↻',`Rotate page ${p.index+1}`,()=>{p.rotation=(p.rotation+90)%360;render();change();}),button('×',`Remove page ${p.index+1}`,()=>{state=state.filter(q=>q!==p);render();change();}));tile.append(actions);
        tile.draggable=true;
        tile.ondragstart=e=>{dragIndex=p.index;e.dataTransfer.setData('text/plain',String(p.index));e.dataTransfer.effectAllowed='move';tile.classList.add('dragging');};
        tile.ondragend=()=>{dragIndex=undefined;tile.classList.remove('dragging');};
        tile.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';};
        tile.ondrop=e=>{e.preventDefault();e.stopPropagation();if(dragIndex===undefined||dragIndex===p.index)return;const from=state.findIndex(q=>q.index===dragIndex),to=state.indexOf(p);if(from<0)return;const [entry]=state.splice(from,1);state.splice(to,0,entry);dragIndex=undefined;render();change();};
      }else if(mode==='preview'){
        const label=document.createElement('strong');label.textContent=`Page ${p.index+1}`;tile.append(label);
      }else{
        const select=button(`Page ${p.index+1}`,`${mode==='remove'?'Remove':'Select'} page ${p.index+1}`,()=>{
          const set=selected();set.has(p.index)?set.delete(p.index):set.add(p.index);
          const input=document.querySelector('#pages');input.value=[...set].sort((a,b)=>a-b).map(n=>n+1).join(', ');syncSelection();change();
        });select.className='page-select';select.dataset.index=p.index;tile.append(select);preview.onclick=()=>select.click();preview.style.cursor='pointer';
      }
      grid.append(tile);observer.observe(tile);
    }
    status.textContent=mode==='preview'?`${doc.numPages} pages. Original document preview; settings apply to the downloaded PDF.`:mode==='organize'?`${state.length} of ${doc.numPages} pages kept. Drag pages or use the arrow buttons. Remove and rotate individual pages below.`:`${doc.numPages} pages. Click thumbnails to ${mode==='remove'?'mark pages for removal':'select pages'} or enter ranges above.`;
    if(!state.length)status.textContent='No pages kept. Reset pages to start again.';
    syncSelection();
  }
  async function load(file,tool){
    reset();if(!file||!['organize','split','extract','remove','watermark','rotate','numbers','jpg'].includes(tool))return;
    source=file;mode=['watermark','rotate','numbers','jpg'].includes(tool)?'preview':tool;loading=true;root.hidden=false;status.textContent='Reading PDF pages…';root.append(status);onChange();const current=version;
    try{
      const {pdfjs}=await getLibraries();const data=new Uint8Array(await file.arrayBuffer());if(current!==version)return;
      const task=pdfjs.getDocument({data});documentTask=task;
      // Avoid leaving password-protected PDFs waiting for an interactive password prompt.
      task.onPassword=()=>{task.destroy().catch(()=>{});};
      const loaded=await task.promise;if(current!==version){loaded.destroy().catch(()=>{});return;}doc=loaded;
      state=Array.from({length:doc.numPages},(_,index)=>({index,rotation:0}));
      const heading=document.createElement('h3');heading.textContent=mode==='preview'?'Original document':mode==='organize'?'Arrange your pages':'Choose pages visually';
      root.replaceChildren(heading,status);
      if(mode==='organize')root.append(button('Reset pages','Restore original page order and rotation',()=>{state=Array.from({length:doc.numPages},(_,index)=>({index,rotation:0}));render();change();}));
      root.append(grid);render();
    }catch(e){if(current===version){status.textContent='Could not load this PDF. Try a valid, unlocked PDF.';onError(status.textContent);}}
    finally{if(current===version){loading=false;onChange();}}
  }
  return {load,reset,syncSelection,get layout(){return state.map(p=>({...p}));},get loading(){return loading;},get ready(){return !!doc&&state.length>0;},get source(){return source;}};
}
