import {createHistory} from './history.js';
import {readSheetOptions} from './sheet-controls.js';
import {sheetLayout} from './sheets.js';
import {parsePages,numberOptions,pageLabels,watermarkOptions} from './engine.js';

// Helvetica as measured by pdf-lib: heightAtSize(1) is .925, of which .718 sits above the baseline.
const HELVETICA={ascent:.718,height:.925},STACK='Helvetica, Arial, "Liberation Sans", sans-serif';
let measurer;
function textWidthAt1pt(text){measurer??=document.createElement('canvas').getContext('2d');measurer.font=`1000px ${STACK}`;return measurer.measureText(text).width/1000;}
// Same geometry as engine.watermarkPlacement, in visible-page points (origin bottom left).
export function stampBox(text,size,position,w,h){
 const margin=Math.min(24,w/10,h/10),fitted=Math.min(size,(w-2*margin)/Math.max(textWidthAt1pt(text),1e-6),(h-2*margin)/HELVETICA.height);
 const width=textWidthAt1pt(text)*fitted,ascent=HELVETICA.ascent*fitted,height=HELVETICA.height*fitted,descent=height-ascent;
 const x=position.endsWith('left')?margin:position.endsWith('right')?w-margin-width:(w-width)/2;
 const y=position.startsWith('top')?h-margin-ascent:position.startsWith('bottom')?margin+descent:(h-height)/2+descent;
 return {x,y,size:fitted,ascent,height};
}
// Pin a text stamp onto a rendered page canvas, scaled from points to CSS pixels.
export function placeStamp(el,canvas,stamp){
 const w=Number(canvas.dataset.w),h=Number(canvas.dataset.h);
 if(!stamp||!w||!h||canvas.offsetWidth<2){el.hidden=true;return;}
 const k=canvas.offsetWidth/w,box=stampBox(stamp.text,stamp.size,stamp.position,w,h);
 el.hidden=false;el.textContent=stamp.text;
 Object.assign(el.style,{left:`${canvas.offsetLeft+box.x*k}px`,top:`${canvas.offsetTop+(h-box.y-box.ascent)*k}px`,fontSize:`${box.size*k}px`,lineHeight:`${box.height*k}px`,height:`${box.height*k}px`,color:stamp.color,opacity:String(stamp.opacity)});
}
// What the current settings would stamp on each page, or null where nothing is drawn.
export function readStamps(count){
 const $=s=>document.querySelector(s);
 if($('#numberFormat')){
  try{const settings=numberOptions({position:$('#numberPosition').value,format:$('#numberFormat').value,start:$('#numberStart').value,size:$('#numberSize').value,skipFirst:$('#numberSkipFirst').checked});
   return pageLabels(count,settings).map(text=>text&&{text,size:settings.size,position:settings.position,color:'#333333',opacity:1});}
  catch{return Array(count).fill(null);}
 }
 if($('#text')&&$('#watermarkType')?.value!=='image'){
  try{const s=watermarkOptions({text:$('#text').value,size:$('#watermarkSize').value,opacity:Number($('#watermarkOpacity').value)/100,color:$('#watermarkColor').value,position:$('#watermarkPosition').value});
   return Array(count).fill({text:s.text,size:s.size,position:s.position,color:s.color,opacity:s.opacity});}
  catch{return Array(count).fill(null);}
 }
 return Array(count).fill(null);
}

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
    if(lightbox?.open)lightbox.dialog.close();
    root.classList.remove('is-stale');root.replaceChildren();root.hidden=true;onChange();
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

  // Stamps (watermark text, page numbers) are drawn with the export's own geometry, pinned to each page canvas.
  function updateWatermark(){
    const tiles=[...grid.querySelectorAll('.page-tile')],stamps=mode==='preview'?readStamps(doc?.numPages||0):[];
    for(const tile of tiles){
      const el=tile.querySelector('.watermark-overlay'),canvas=tile.querySelector('canvas');if(!el)continue;
      placeStamp(el,canvas,stamps[Number(tile.dataset.index)]);
    }
    if(lightbox?.open)lightbox.refreshStamp();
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

  // Long documents draw thumbnails as they scroll into view; say how far that has got.
  let drawn=0;const progress=document.createElement('span');progress.className='render-progress';progress.setAttribute('aria-hidden','true');
  function showProgress(){const total=state.length;progress.textContent=mode!=='sheets'&&total>24&&drawn<total?`${drawn} of ${total} page previews drawn. More appear as you scroll.`:'';if(progress.textContent&&!progress.isConnected)status.append(progress);}
  function render(){
    observer?.disconnect();grid.replaceChildren();drawn=0;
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
            // Sharp at any zoom: size the backing store for the displayed size times the screen's pixel ratio.
            const rotation=(page.rotate+p.rotation)%360,view=page.getViewport({scale:1,rotation});
            const ratio=Math.min(devicePixelRatio||1,2),cssLong=190*zoom(),scale=Math.min(4,cssLong*ratio/Math.max(view.width,view.height));
            const sized=page.getViewport({scale,rotation});
            const drawn=document.createElement('canvas');drawn.width=Math.ceil(sized.width);drawn.height=Math.ceil(sized.height);
            await page.render({canvasContext:drawn.getContext('2d'),viewport:sized,background:'white'}).promise;
            if(current!==version||!tile.isConnected)return;
            canvas.width=drawn.width;canvas.height=drawn.height;canvas.getContext('2d').drawImage(drawn,0,0);drawn.width=drawn.height=0;
            canvas.style.width=`${sized.width/ratio}px`;canvas.style.height=`${sized.height/ratio}px`;
            canvas.dataset.w=String(view.width);canvas.dataset.h=String(view.height);
            preview.classList.remove('loading-shimmer');
            tile.querySelector('.thumbnail-note').hidden=true;
            placeTile(tile);
            drawn++;showProgress();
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
      if(mode!=='sheets'){
        const enlarge=document.createElement('button');enlarge.type='button';enlarge.className='page-enlarge';enlarge.setAttribute('aria-label',`View page ${p.index+1} larger`);enlarge.title='View larger';
        enlarge.innerHTML='<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        enlarge.onclick=e=>{e.stopPropagation();openLightbox(state.indexOf(p));};preview.append(enlarge);
        preview.ondblclick=e=>{e.preventDefault();openLightbox(state.indexOf(p));};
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
    // Empty slots on the last sheet print blank; show them as outlines, not as missing space.
    if(mode==='sheets'&&state.length%plan.count){for(let i=state.length%plan.count;i<plan.count;i++){const slot=document.createElement('div');slot.className='sheet-slot';slot.setAttribute('aria-hidden','true');sheetCells.append(slot);}}
    grid.classList.toggle('is-compact',mode!=='sheets'&&state.length>50);
    status.textContent=mode==='sheets'?`${Math.ceil(doc.numPages/plan.count)} ${plan.orientation.toLowerCase()} sheet(s) · ${plan.count} pages per sheet · ${plan.columns} columns × ${plan.rows} rows. Last sheet keeps unused space blank.`:mode==='preview'?`${doc.numPages} pages. Original document preview; settings apply to the downloaded PDF.`:mode==='organize'?`${state.length} of ${doc.numPages} pages kept. Drag pages or use the arrow buttons. Remove and rotate individual pages below.`:`${doc.numPages} pages. Click thumbnails to ${mode==='remove'?'mark pages for removal':'select pages'} or enter ranges in settings.`;
    if(!state.length)status.textContent='No pages kept. Reset pages to start again.';
    showProgress();
    syncSelection();
    updateWatermark();updateHistoryButtons();
  }
  // Larger view of one page, with the same stamp preview, stepping through pages in their current order.
  let lightbox;
  function openLightbox(position){
    if(!doc||position<0)return;
    if(!lightbox){
      const dialog=document.createElement('dialog');dialog.className='page-lightbox';dialog.setAttribute('aria-label','Page preview');
      const bar=document.createElement('div');bar.className='lightbox-bar';
      const title=document.createElement('h3');title.className='lightbox-title';
      const prev=button('← Previous','Previous page',()=>show(lightbox.position-1)),next=button('Next →','Next page',()=>show(lightbox.position+1)),close=button('Close','Close page preview',()=>dialog.close());
      bar.append(title,prev,next,close);
      const stage=document.createElement('div');stage.className='lightbox-stage';
      const canvas=document.createElement('canvas');canvas.setAttribute('role','img');
      const stamp=document.createElement('div');stamp.className='watermark-overlay';stamp.setAttribute('aria-hidden','true');stamp.hidden=true;
      stage.append(canvas,stamp);dialog.append(bar,stage);document.body.append(dialog);
      dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
      document.addEventListener('keydown',e=>{if(!dialog.open)return;if(e.key==='ArrowLeft'){e.preventDefault();show(lightbox.position-1);}if(e.key==='ArrowRight'){e.preventDefault();show(lightbox.position+1);}});
      let task=null,token=0;
      async function show(at){
        if(!doc||at<0||at>=state.length)return;
        lightbox.position=at;const p=state[at],mine=++token;
        prev.disabled=at===0;next.disabled=at===state.length-1;
        title.textContent=mode==='organize'?`${at+1} of ${state.length} · original page ${p.index+1}`:`Page ${p.index+1} of ${doc.numPages}`;
        canvas.setAttribute('aria-label',`Page ${p.index+1}, enlarged`);
        try{
          task?.cancel();const page=await doc.getPage(p.index+1);if(mine!==token)return;
          const rotation=(page.rotate+p.rotation)%360,view=page.getViewport({scale:1,rotation}),ratio=Math.min(devicePixelRatio||1,2);
          const fit=Math.min((Math.min(innerWidth,1200)-64)/view.width,(innerHeight-150)/view.height),viewport=page.getViewport({scale:fit*ratio,rotation});
          const drawn=document.createElement('canvas');drawn.width=Math.ceil(viewport.width);drawn.height=Math.ceil(viewport.height);
          task=page.render({canvasContext:drawn.getContext('2d'),viewport,background:'white'});await task.promise;if(mine!==token)return;
          canvas.width=drawn.width;canvas.height=drawn.height;canvas.getContext('2d').drawImage(drawn,0,0);
          canvas.style.width=`${viewport.width/ratio}px`;canvas.style.height=`${viewport.height/ratio}px`;canvas.dataset.w=String(view.width);canvas.dataset.h=String(view.height);
          lightbox.refreshStamp();
        }catch(error){if(mine===token&&error?.name!=='RenderingCancelledException')title.textContent='This page could not be shown.';}
      }
      lightbox={dialog,show,position:0,get open(){return dialog.open;},refreshStamp(){const p=state[lightbox.position];placeStamp(stamp,canvas,mode==='preview'&&p?readStamps(doc?.numPages||0)[p.index]:null);}};
    }
    lightbox.dialog.showModal();lightbox.dialog.querySelector('[aria-label="Close page preview"]').focus();lightbox.show(position);
  }

  function zoom(){return Number(getComputedStyle(document.querySelector('#document-stage')||document.body).getPropertyValue('--page-zoom'))||1;}
  function placeTile(tile){
    const el=tile.querySelector('.watermark-overlay');if(!el)return;
    placeStamp(el,tile.querySelector('canvas'),mode==='preview'?readStamps(doc?.numPages||0)[Number(tile.dataset.index)]:null);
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
    source=file;mode=['watermark','rotate','numbers','jpg'].includes(tool)?'preview':tool;loading=true;root.hidden=false;status.textContent='Reading PDF pages…';root.append(status);onChange();const current=version;let locked=false;
    try{
      const {pdfjs}=await getLibraries();const data=new Uint8Array(await file.arrayBuffer());if(current!==version)return;
      const task=pdfjs.getDocument({data});documentTask=task;
      // Avoid leaving password-protected PDFs waiting for an interactive password prompt.
      task.onPassword=()=>{locked=true;task.destroy().catch(()=>{});};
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
    }catch(e){if(current===version){status.textContent=locked||/password/i.test(e?.name||e?.message||'')?'This PDF is password protected. Open it in a PDF reader, remove the password, then add the unlocked copy.':'This file could not be read as a PDF. It may be damaged, or not really a PDF. Try exporting it again from the app that made it.';onError(status.textContent);}}
    finally{if(current===version){loading=false;onChange();}}
  }

  return {
    load,reset,syncSelection,undo,redo,syncLayout(){if(mode==='sheets'&&doc){root.classList.remove('is-stale');render();}},updateWatermark,
    // Thumbnails re-render at the new zoom so they stay sharp; stamps follow the canvas size.
    refresh(){if(doc&&state.length)render();},
    markStale(on){if(doc)root.classList.toggle('is-stale',on);},selectAllPages,clearAllPages,invertPages,
    get layout(){return state.map(p=>({...p}));},
    get validSelection(){return !['split','extract','remove'].includes(mode)||!doc||!selection().error;},
    get loading(){return loading;},
    get ready(){return !!doc&&state.length>0;},
    get source(){return source;}
  };
}
