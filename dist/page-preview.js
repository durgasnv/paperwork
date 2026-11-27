import {createHistory} from './history.js';
import {readSheetOptions} from './sheet-controls.js';
import {sheetLayout} from './sheets.js';
import {parsePages,numberOptions,pageLabels} from './engine.js';
// Page state is kept separate from rendered thumbnails and exported PDF bytes.
export function createPagePreview({root, getLibraries, onChange, onError}) {
  let sheetCells,plan;
  const history=createHistory();
  let version=0, documentTask, doc, observer, state=[], mode, source, loading=false, dragIndex, lastClickedIndex=null;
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
    history.reset([]);state=[];source=null;loading=false;queue=Promise.resolve();lastClickedIndex=null;
    const toolbar=document.querySelector('#stage-toolbar');
    if(toolbar)toolbar.hidden=true;
    root.replaceChildren();root.hidden=true;onChange();
  }

  const output=document.createElement('div');output.className='split-output';output.setAttribute('aria-live','polite');

  function selection(){
    const input=document.querySelector('#pages');
    if(!input||!doc)return {indices:[],error:''};
    try{return {indices:parsePages(input.value,doc.numPages),error:''};}
    catch(error){return {indices:[],error:error.message};}
  }

  function selected(){return new Set(selection().indices);}

  function syncSelection(){
    if(mode==='organize'||mode==='preview'||mode==='sheets'||!doc)return;
    const {indices,error}=selection(),set=new Set(indices);
    grid.querySelectorAll('.page-select').forEach(button=>{
      const checked=set.has(Number(button.dataset.index));
      button.setAttribute('aria-pressed',String(checked));
      const tile=button.closest('.page-tile');tile.classList.toggle('selected',checked);
      tile.querySelector('.selection-badge').textContent=checked?(mode==='remove'?'REMOVE':'SELECTED'):'';
    });
    if(mode!=='split')return;
    output.replaceChildren();
    const heading=document.createElement('h4');
    if(error){heading.textContent='Check your page selection';const message=document.createElement('p');message.textContent=error;output.append(heading,message);return;}
    const individual=document.querySelector('#splitMode')?.value==='individual';
    const sheetOptions=readSheetOptions();
    if(sheetOptions.perSheet>0){
      try{
        const plan=sheetLayout(sheetOptions.perSheet,sheetOptions.paper,sheetOptions),sheets=Math.ceil(indices.length/plan.count);
        heading.textContent=individual?`${sheets} separate sheet PDFs in a ZIP`:`1 PDF with ${sheets} ${plan.orientation.toLowerCase()} sheet${sheets===1?'':'s'}`;
        const description=document.createElement('p');description.textContent=`${indices.length} selected pages · ${plan.count} pages per sheet · ${plan.orientation} · ${sheetOptions.margin} pt margins / ${sheetOptions.gap} pt gaps`;
        const sequence=document.createElement('ol');sequence.className='split-sequence';sequence.setAttribute('aria-label','Output page order');
        for(let start=0;start<indices.length;start+=plan.count){const item=document.createElement('li');item.textContent=`Sheet ${Math.floor(start/plan.count)+1}: pages ${indices.slice(start,start+plan.count).map(n=>n+1).join(', ')}`;sequence.append(item);}
        output.append(heading,description,sequence);
      }catch(error){heading.textContent=error.message;output.append(heading);}
      return;
    }
    heading.textContent=individual?`${indices.length} separate PDF${indices.length===1?'':'s'} in a ZIP`:`1 PDF with ${indices.length} selected page${indices.length===1?'':'s'}`;
    const description=document.createElement('p');description.textContent=individual?'Each selected page becomes its own file.':'Pages will appear in this order. Unselected pages are excluded.';
    const sequence=document.createElement('ol');sequence.className='split-sequence';sequence.setAttribute('aria-label','Output page order');
    for(const [position,index] of indices.entries()){
      const item=document.createElement('li');item.textContent=individual?`PDF ${position+1}: page ${index+1}`:`${position+1} → page ${index+1}`;sequence.append(item);
    }
    output.append(heading,description,sequence);
  }

  // Page numbers sit on the page itself, so pin their overlay to the rendered canvas, not the letterboxed tile.
  function fitNumberOverlay(tile){
    const el=tile.querySelector('.watermark-overlay'),canvas=tile.querySelector('canvas');
    if(!el||el.dataset.kind!=='number'||!canvas||canvas.width<2){if(el)for(const prop of ['inset','top','left','width','height'])el.style.removeProperty(prop);return;}
    Object.assign(el.style,{inset:'auto',top:`${canvas.offsetTop}px`,left:`${canvas.offsetLeft}px`,width:`${canvas.offsetWidth}px`,height:`${canvas.offsetHeight}px`});
  }
  function updateWatermark(){
    const textInput=document.querySelector('#text');
    const isWatermark=mode==='preview'&&textInput!==null&&document.querySelector('#watermarkType')?.value!=='image';
    const overlays=grid.querySelectorAll('.watermark-overlay');
    if(mode==='preview'&&document.querySelector('#numberFormat')){
      let settings,labels=[];
      try{settings=numberOptions({position:document.querySelector('#numberPosition').value,format:document.querySelector('#numberFormat').value,start:document.querySelector('#numberStart').value,size:document.querySelector('#numberSize').value,skipFirst:document.querySelector('#numberSkipFirst').checked});labels=pageLabels(overlays.length,settings);}catch{}
      overlays.forEach((el,i)=>{
        el.hidden=!labels[i];el.textContent=labels[i]||'';el.dataset.position=settings?.position||'bottom-center';
        el.dataset.kind='number';fitNumberOverlay(el.closest('.page-tile'));el.style.fontSize=`${Math.max(8,Math.round((settings?.size||11)*0.6))}px`;el.style.color='#333';el.style.opacity='1';
      });
      return;
    }
    if(!isWatermark){
      overlays.forEach(el=>{el.textContent='';el.hidden=true;});
      return;
    }
    const posSelect=document.querySelector('#watermarkPosition');
    const sizeInput=document.querySelector('#watermarkSize');
    const colorInput=document.querySelector('#watermarkColor');
    const opacityInput=document.querySelector('#watermarkOpacity');

    const text=textInput?textInput.value:'';
    const pos=posSelect?posSelect.value:'center';
    const size=sizeInput?Number(sizeInput.value)||48:48;
    const color=colorInput?colorInput.value:'#191919';
    const opacity=opacityInput?Math.max(0.05,Math.min(1,(Number(opacityInput.value)||25)/100)):0.25;
    const previewFontSize=Math.max(8,Math.round(size*0.22));

    overlays.forEach(el=>{
      if(el.dataset.kind){delete el.dataset.kind;fitNumberOverlay(el.closest('.page-tile'));}
      el.hidden=!text;
      el.textContent=text;
      el.dataset.position=pos;
      el.style.fontSize=`${previewFontSize}px`;
      el.style.color=color;
      el.style.opacity=String(opacity);
    });
  }

  function updateHistoryButtons(){
    const undo=root.querySelector('#undo-organizer'),redo=root.querySelector('#redo-organizer');
    if(undo)undo.disabled=!history.canUndo;if(redo)redo.disabled=!history.canRedo;
  }
  function undo(){if(mode!=='organize'||!history.canUndo)return;state=history.undo();render();onChange();}
  function redo(){if(mode!=='organize'||!history.canRedo)return;state=history.redo();render();onChange();}
  function change(){if(mode==='organize'){history.push(state);updateHistoryButtons();}onChange();}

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
    root.dataset.mode=mode;
    if(mode==='sheets')plan=sheetLayout(readSheetOptions().perSheet,readSheetOptions().paper,readSheetOptions());
    observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);const tile=entry.target,p=state.find(p=>p.index===Number(tile.dataset.index));
        queue=queue.then(async()=>{
          if(current!==version||!doc||!p||!tile.isConnected)return;
          const canvas=tile.querySelector('canvas'),preview=tile.querySelector('.page-image');
          try{
            const page=await doc.getPage(p.index+1);
            if(current!==version||!tile.isConnected)return;
            const view=page.getViewport({scale:1,rotation:(page.rotate+p.rotation)%360});
            const sized=page.getViewport({scale:Math.min(1,180/Math.max(view.width,view.height)),rotation:(page.rotate+p.rotation)%360});
            canvas.width=Math.ceil(sized.width);canvas.height=Math.ceil(sized.height);
            await page.render({canvasContext:canvas.getContext('2d'),viewport:sized,background:'white'}).promise;
            preview.classList.remove('loading-shimmer');
            tile.querySelector('.thumbnail-note').hidden=true;
            fitNumberOverlay(tile);
          }catch(e){if(current===version&&tile.isConnected){preview.classList.remove('loading-shimmer');tile.querySelector('.thumbnail-note').textContent='Preview unavailable';}}
        });
      }
    },{rootMargin:'150px'});

    for(const [position,p] of state.entries()){
      const tile=document.createElement('article');tile.className='page-tile';tile.dataset.index=p.index;
      const preview=document.createElement('div');preview.className='page-image loading-shimmer';
      const canvas=document.createElement('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`Preview of original page ${p.index+1}`);canvas.width=1;canvas.height=1;
      const note=document.createElement('span');note.className='thumbnail-note';note.textContent='Loading preview…';
      preview.append(canvas,note);

      const watermarkOverlay=document.createElement('div');
      watermarkOverlay.className='watermark-overlay';
      watermarkOverlay.setAttribute('aria-hidden','true');
      preview.append(watermarkOverlay);

      if(!['organize','preview','sheets'].includes(mode)){
        const badge=document.createElement('span');badge.className='selection-badge';badge.setAttribute('aria-hidden','true');preview.append(badge);
      }
      tile.append(preview);

      if(mode==='organize'){
        const label=document.createElement('strong');label.textContent=`${position+1}. Page ${p.index+1}`;tile.append(label);
        const actions=document.createElement('div');actions.className='page-actions';
        const left=button('←',`Move page ${p.index+1} earlier`,()=>move(p.index,-1));left.disabled=position===0;
        const right=button('→',`Move page ${p.index+1} later`,()=>move(p.index,1));right.disabled=position===state.length-1;
        actions.append(left,right,button('↻',`Rotate page ${p.index+1}`,()=>{p.rotation=(p.rotation+90)%360;render();change();}),button('×',`Remove page ${p.index+1}`,()=>{state=state.filter(q=>q!==p);render();change();}));tile.append(actions);
        tile.draggable=true;
        tile.ondragstart=e=>{dragIndex=p.index;e.dataTransfer.setData('text/plain',String(p.index));e.dataTransfer.effectAllowed='move';tile.classList.add('dragging');};
        tile.ondragend=()=>{dragIndex=undefined;tile.classList.remove('dragging');tile.classList.remove('drop-left','drop-right');};
        tile.ondragover=e=>{
          e.preventDefault();
          e.dataTransfer.dropEffect='move';
          const rect=tile.getBoundingClientRect();
          const isLeft=e.clientX<rect.left+rect.width/2;
          tile.classList.toggle('drop-left',isLeft);
          tile.classList.toggle('drop-right',!isLeft);
        };
        tile.ondragleave=()=>{tile.classList.remove('drop-left','drop-right');};
        tile.ondrop=e=>{
          e.preventDefault();
          e.stopPropagation();
          tile.classList.remove('drop-left','drop-right');
          if(dragIndex===undefined||dragIndex===p.index)return;
          const from=state.findIndex(q=>q.index===dragIndex),to=state.indexOf(p);
          if(from<0)return;
          const [entry]=state.splice(from,1);state.splice(to,0,entry);dragIndex=undefined;render();change();
        };
      }else if(mode==='preview'||mode==='sheets'){
        const label=document.createElement('strong');label.textContent=`Page ${p.index+1}`;tile.append(label);
      }else{
        const select=button(`Page ${p.index+1}`,`${mode==='remove'?'Remove':'Select'} page ${p.index+1}`,event=>{
          const set=selected();
          if(event&&event.shiftKey&&lastClickedIndex!==null&&lastClickedIndex!==p.index){
            const start=Math.min(lastClickedIndex,p.index),end=Math.max(lastClickedIndex,p.index);
            const targetState=!set.has(p.index);
            for(let i=start;i<=end;i++){
              if(targetState)set.add(i);
              else set.delete(i);
            }
          }else{
            set.has(p.index)?set.delete(p.index):set.add(p.index);
          }
          lastClickedIndex=p.index;
          const input=document.querySelector('#pages');input.value=[...set].sort((a,b)=>a-b).map(n=>n+1).join(', ');syncSelection();change();
        });select.className='page-select';select.dataset.index=p.index;tile.append(select);
        preview.onclick=e=>select.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,shiftKey:e.shiftKey}));preview.style.cursor='pointer';
      }
      if(mode==='sheets'){
        if(position%plan.count===0){
          const figure=document.createElement('figure');figure.className='sheet-preview';
          const caption=document.createElement('figcaption');caption.textContent=`Sheet ${Math.floor(position/plan.count)+1} · ${plan.orientation}`;
          sheetCells=document.createElement('div');sheetCells.className='sheet-cells';sheetCells.style.gridTemplateColumns=`repeat(${plan.columns},minmax(0,1fr))`;sheetCells.style.gridTemplateRows=`repeat(${plan.rows},minmax(0,1fr))`;sheetCells.style.aspectRatio=`${plan.width}/${plan.height}`;sheetCells.style.padding=`${plan.margin/plan.width*100}%`;sheetCells.style.rowGap=`${plan.gap/plan.height*100}%`;sheetCells.style.columnGap=`${plan.gap/plan.width*100}%`;sheetCells.dataset.borders=String(plan.borders);
          figure.append(caption,sheetCells);grid.append(figure);
        }
        sheetCells.append(tile);
      }else grid.append(tile);
      observer.observe(tile);
    }
    status.textContent=mode==='sheets'?`${Math.ceil(doc.numPages/plan.count)} ${plan.orientation.toLowerCase()} sheet(s) · ${plan.count} pages per sheet · ${plan.columns} columns × ${plan.rows} rows. Last sheet keeps unused space blank.`:mode==='preview'?`${doc.numPages} pages. Original document preview; settings apply to the downloaded PDF.`:mode==='organize'?`${state.length} of ${doc.numPages} pages kept. Drag pages or use the arrow buttons. Remove and rotate individual pages below.`:`${doc.numPages} pages. Click thumbnails to ${mode==='remove'?'mark pages for removal':'select pages'} or enter ranges in settings.`;
    if(!state.length)status.textContent='No pages kept. Reset pages to start again.';
    syncSelection();
    updateWatermark();updateHistoryButtons();
  }

  function selectAllPages(){
    if(!doc)return;
    const input=document.querySelector('#pages');if(!input)return;
    input.value=`1-${doc.numPages}`;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }

  function clearAllPages(){
    const input=document.querySelector('#pages');if(!input)return;
    input.value='';
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }

  function invertPages(){
    if(!doc)return;
    const current=selected(),inverted=[];
    for(let i=0;i<doc.numPages;i++)if(!current.has(i))inverted.push(i+1);
    const input=document.querySelector('#pages');if(!input)return;
    input.value=inverted.join(', ');
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }

  async function load(file,tool){
    reset();if(!file||!['organize','split','extract','remove','watermark','rotate','numbers','jpg','sheets'].includes(tool))return;
    source=file;mode=['watermark','rotate','numbers','jpg'].includes(tool)?'preview':tool;loading=true;root.hidden=false;status.textContent='Reading PDF pages…';root.append(status);onChange();const current=version;
    try{
      const {pdfjs}=await getLibraries();const data=new Uint8Array(await file.arrayBuffer());if(current!==version)return;
      const task=pdfjs.getDocument({data});documentTask=task;
      // Avoid leaving password-protected PDFs waiting for an interactive password prompt.
      task.onPassword=()=>{task.destroy().catch(()=>{});};
      const loaded=await task.promise;if(current!==version){loaded.destroy().catch(()=>{});return;}doc=loaded;
      state=Array.from({length:doc.numPages},(_,index)=>({index,rotation:0}));
      const heading=document.createElement('h3');heading.textContent=mode==='sheets'?'Sheet layout preview':mode==='preview'?'Original document':mode==='organize'?'Arrange your pages':'Choose pages visually';
      root.replaceChildren(heading,status);
      history.reset(state);
      if(mode==='organize'){
        const actions=document.createElement('div');actions.className='history-controls';
        const undoButton=button('↶ Undo','Undo organizer edit',undo),redoButton=button('↷ Redo','Redo organizer edit',redo);
        undoButton.id='undo-organizer';redoButton.id='redo-organizer';actions.append(undoButton,redoButton);root.append(actions);
      }
      if(mode==='organize')root.append(button('Reset pages','Restore original page order and rotation',()=>{state=Array.from({length:doc.numPages},(_,index)=>({index,rotation:0}));render();change();}));
      if(mode==='split')root.append(output);root.append(grid);

      const toolbar=document.querySelector('#stage-toolbar');
      const batchGroup=document.querySelector('#batch-select-actions');
      if(toolbar)toolbar.hidden=false;
      if(batchGroup)batchGroup.hidden=!['split','extract','remove'].includes(mode);

      render();
    }catch(e){if(current===version){status.textContent='Could not load this PDF. Try a valid, unlocked PDF.';onError(status.textContent);}}
    finally{if(current===version){loading=false;onChange();}}
  }

  return {
    load,reset,syncSelection,undo,redo,syncLayout(){if(mode==='sheets'&&doc)render();},updateWatermark,selectAllPages,clearAllPages,invertPages,
    get layout(){return state.map(p=>({...p}));},
    get validSelection(){return !['split','extract','remove'].includes(mode)||!doc||!selection().error;},
    get loading(){return loading;},
    get ready(){return !!doc&&state.length>0;},
    get source(){return source;}
  };
}
