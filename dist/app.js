import {flip} from './flip.js';
import {sheetControls,readSheetOptions} from './sheet-controls.js';
import {watermarkImage,readWatermarkImage} from './image-watermark.js';
import {createOutputPreview} from './output-preview.js';
import {parsePages,transform} from './engine.js';
import {arrangeSheets,sheetLayout} from './sheets.js';
import {processBatch} from './batch.js';
import {createCompressionComparison} from './comparison.js';
import {createPagePreview} from './page-preview.js';
import {createPalette,matchTools,TOOL_INDEX} from './palette.js';
import {createFilePreview} from './file-preview.js';
import {cropOptions,cropPdf,signPdf,readForm,fillForm,readMetadata,writeMetadata} from './pdf-edit.js';
import {createSignPad} from './sign-pad.js';
import {signDate,readHeaderSettings,readResizeSettings} from './page-preview.js';
import {redactPdf,paintBoxes,addTextPdf,headerPdf,resizePdf,textFromItems,joinPages} from './page-tools.js';
import {hangArt} from './art.js';
import {uprightJpeg} from './upright.js';
import {collectFiles} from './handoff.js';
import {renderFormFields,readFormValues,metadataControls,fillMetadata,readMetadataForm} from './edit-panels.js';
const tools=[
 ['merge','Merge PDF','Bring your PDFs together in the order you want.','Organize','⇉','#eaf0e2','#718a50','POPULAR'],
 ['split','Split PDF','A whole document. Just the pages you need.','Organize','✂','#f8e9df','#bd865d','POPULAR'],
 ['compress','Compress PDF','Less file size. More space for the good stuff.','Optimize','⇲','#e5eee8','#5b8b6f','POPULAR'],
 ['images','Image to PDF','Turn JPGs and PNGs into one tidy PDF.','Convert','▧','#f4eedc','#b29a51',''],
 ['jpg','PDF to JPG','Give every page a fresh image format.','Convert','▨','#eee9f4','#9475b3',''],
 ['rotate','Rotate PDF','Get your pages looking the right way up.','Edit','⟳','#e5edf2','#6b91a7',''],
 ['extract','Extract pages','Take the pages you need. Leave the rest.','Organize','↗','#f7e8e4','#b67f6e',''],
 ['remove','Remove pages','A little cleanup goes a long way.','Organize','⊟','#eeeade','#9c9169',''],
 ['watermark','Watermark PDF','Leave your mark on every page.','Edit','◈','#e5eee8','#698772',''],
 ['organize','Organize PDF','Reorder, rotate, and remove pages visually.','Organize','▤','#ffe2cb','#191919',''],
 ['sheets','Pages per sheet','Fit multiple PDF pages onto each sheet.','Organize','▦','#ffe2cb','#191919',''],
 ['numbers','Page numbers','Keep every page in its proper place.','Edit','№','#e9ebf6','#7984ac',''],
 ['sign','Sign PDF','Draw, type or upload your signature, then place it.','Edit','✍','#eaf0e2','#718a50','NEW'],
 ['forms','Fill PDF form','Fill in fields, tick boxes, then lock the answers.','Edit','☑','#e5edf2','#6b91a7','NEW'],
 ['crop','Crop PDF','Trim margins off one page or all of them.','Edit','⊡','#f8e9df','#bd865d',''],
 ['metadata','PDF properties','Edit the title and author, or strip it all before sharing.','Optimize','ℹ','#eeeade','#9c9169',''],
 ['redact','Redact PDF','Black out private details so they are really gone.','Edit','■','#e9ebf6','#191919','NEW'],
 ['addtext','Add text','Click anywhere on a page and type.','Edit','T','#eaf0e2','#718a50','NEW'],
 ['headers','Header & footer','Put a title, date or file name on every page.','Edit','▭','#e5edf2','#6b91a7','NEW'],
 ['totext','PDF to text','Copy the words out, or save them as a text file.','Convert','¶','#eee9f4','#9475b3','NEW'],
 ['grayscale','Grayscale PDF','Turn color pages gray before you print.','Convert','◐','#eeeade','#9c9169','NEW'],
 ['resize','Resize pages','Make every page A4, Letter or another size.','Organize','⤢','#f8e9df','#bd865d','NEW']
];
hangArt();
const $=s=>document.querySelector(s),dialog=$('#workspace');let category='All tools',active,files=[],busy=false,urls=[];
const outputRoot=document.createElement('section');outputRoot.id='output-preview';outputRoot.hidden=true;$('#document-stage').append(outputRoot);
const outputPreview=createOutputPreview(outputRoot,libs);
let outputFiles=[];
const comparisonRoot=document.createElement('section');comparisonRoot.id='compression-comparison';comparisonRoot.hidden=true;$('#document-stage').append(comparisonRoot);
const comparison=createCompressionComparison(comparisonRoot);
const batchRoot=document.createElement('section');batchRoot.id='batch-status';batchRoot.hidden=true;$('#document-stage').append(batchRoot);
const previewRoot=document.createElement('section');previewRoot.id='page-preview';previewRoot.hidden=true;
$('#document-stage').append(previewRoot);
const fileRoot=document.createElement('section');fileRoot.id='file-preview';fileRoot.hidden=true;$('#document-stage').append(fileRoot);
const filePreview=createFilePreview({root:fileRoot,getLibraries:libs,onRemove:index=>removeFiles(index),onMove:(index,offset)=>{if(busy)return;[files[index],files[index+offset]]=[files[index+offset],files[index]];clearResults();renderFiles();}});
const pagePreview=createPagePreview({root:previewRoot,getLibraries:libs,onChange:()=>{const error=$('#error').textContent,had=hasResult();clearResults();$('#error').textContent=error;noteDiscardedResult(had);updateRun();},onError:message=>{$('#error').textContent=message;}});

function readNumberOptions(){return {position:$('#numberPosition').value,format:$('#numberFormat').value,start:$('#numberStart').value,size:$('#numberSize').value,skipFirst:$('#numberSkipFirst').checked};}
function sheetSettingsError(){
 if(!['sheets','split'].includes(active?.[0]))return '';
 const options=readSheetOptions();if(active[0]==='split'&&options.perSheet===0)return '';
 try{sheetLayout(options.perSheet,options.paper,options);return '';}catch(error){return error.message;}
}
// Merge needs a second file; say so on the button instead of failing after the click.
const needsAnotherFile=()=>active?.[0]==='merge'&&files.length===1;
// Sign needs a signature and at least one place for it.
const signMissing=()=>active?.[0]!=='sign'||!files.length?'':!signPad?.signature?'Make your signature first':!pagePreview.placements.length?'Click a page to place it':'';
const markMissing=()=>!files.length?'':active?.[0]==='watermark'&&$('#watermarkTypeImage').checked&&!watermarkPicture?'Choose an image first':active?.[0]==='redact'&&!pagePreview.boxes.length?'Drag a box on a page first':active?.[0]==='addtext'&&!pagePreview.texts.length?'Click a page and type':active?.[0]==='crop'&&['Top','Right','Bottom','Left'].every(side=>Number($('#crop'+side).value)===0)?'Drag an edge to crop':'';
function updateRun(){
 if(['redact','addtext','crop','watermark'].includes(active?.[0]))$('#run').textContent=markMissing()||`${active[1]}`;
 if(active?.[0]==='compress')$('#run').textContent=files.length>1?`Compress all (${files.length})`:'Compress PDF';
 if(active?.[0]==='merge')$('#run').textContent=needsAnotherFile()?'Add one more PDF to merge':files.length>1?`Merge ${files.length} PDFs`:'Merge PDF';
 if(active?.[0]==='sign')$('#run').textContent=signMissing()||'Sign PDF';
 $('#run').disabled=!files.length||needsAnotherFile()||!!signMissing()||!!markMissing()||busy||pagePreview.loading||!pagePreview.validSelection||!!sheetSettingsError()||(active?.[0]==='organize'&&!pagePreview.ready);
}
// Changing anything after a run drops the old download; tell the user rather than letting it vanish.
const hasResult=()=>!$('#result').hidden;
function noteDiscardedResult(had){if(had)$('#notice').textContent='Settings changed, so the previous result was cleared. Run again for an updated file.';}
function clearFieldErrors(){document.querySelectorAll('#settings [aria-invalid="true"]').forEach(el=>{el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');});document.querySelectorAll('#settings .field-error').forEach(el=>el.remove());}
// Errors from the engine name a setting; point at that field as well as the footer.
const FIELD_ERRORS=[[/Added text must/,'#addTextSize'],[/Added text supports/,'#addText'],[/Header size/,'#headerSize'],[/header or a footer|Headers and footers/,'#headerText'],[/resize margin/,'#resizeMargin'],[/crop margins? .*check (top|right|bottom|left)/i,m=>'#crop'+m[1][0].toUpperCase()+m[1].slice(1)],[/crop leaves|at least one crop margin/i,'#cropTop'],[/Pages to crop|cropPages/,'#cropPages'],[/signature first|signature image|picture of your signature/i,'#signMode'],[/Text size/,'#watermarkSize'],[/Opacity/,'#watermarkOpacity'],[/watermark text|Latin text\. Remove unsupported characters from the watermark/i,'#text'],[/Image width/,'#watermarkWidth'],[/number format/i,'#numberFormat'],[/Start numbering/,'#numberStart'],[/Number size/,'#numberSize'],[/margins from/,'#sheetMargin'],[/target size/i,'#targetSize']];
function markField(message){
 const match=FIELD_ERRORS.find(([pattern])=>pattern.test(message));const field=match&&$(typeof match[1]==='function'?match[1](message.match(match[0])):match[1]);if(!field)return;
 if(field.closest('details'))field.closest('details').open=true;
 const note=document.createElement('small');note.className='field-error';note.id=`${field.id}-error`;note.textContent=message;
 field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby',note.id);(field.closest('label')||field).after(note);
}

function settingsChanged(event){
 const had=hasResult();clearFieldErrors();pagePreview.syncMarks();
 clearResults();noteDiscardedResult(had);
 if($('#targetSize')&&$('#quality'))$('#quality').disabled=!!$('#targetSize').value.trim();
 if($('#metaStrip'))document.querySelectorAll('[id^="meta-"]').forEach(el=>{el.disabled=$('#metaStrip').checked;});
 if(event?.target?.id==='pageSize')filePreview.update(files,active[0],{pageSize:$('#pageSize').value});
 const image=!!$('#watermarkTypeImage')?.checked;
 if($('#imageWatermarkFields'))$('#imageWatermarkFields').hidden=!image;
 if($('#watermarkTextLabel'))$('#watermarkTextLabel').hidden=image;
 for(const id of ['watermarkSize','watermarkColor'])if($('#'+id))$('#'+id).closest('label').hidden=image;
 const settingsError=sheetSettingsError();pagePreview.markStale(!!settingsError);if(settingsError){$('#error').textContent=settingsError;markField(settingsError);updateRun();return;}pagePreview.syncSelection();pagePreview.syncLayout();pagePreview.updateWatermark();updateRun();
}
$('#settings').addEventListener('input',settingsChanged);
$('#settings').addEventListener('change',settingsChanged);

const toolMeta=id=>TOOL_INDEX.find(t=>t.id===id)||{key:'',group:''};
function render(){
 const query=$('#search').value.trim();
 const matches=query?matchTools(query):null,rank=matches&&new Map(matches.map((m,i)=>[m.id,i]));
 let list=tools.filter(t=>(category==='All tools'||t[3]===category)&&(!rank||rank.has(t[0])));
 if(rank)list.sort((a,b)=>rank.get(a[0])-rank.get(b[0]));
 const play=flip($('#grid'),'.card',card=>card.dataset.tool);
 $('#grid').innerHTML=list.map((t,i)=>{const m=toolMeta(t[0]);return `<button class="card${rank&&i===0?' is-match':''}" data-tool="${t[0]}"><kbd>${m.key}</kbd><span><h3>${t[1]}</h3><p>${t[2]}</p></span></button>`;}).join('');
 $('#empty').hidden=!!list.length;
 play();
}
render();
$('#search').addEventListener('input',render);
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{category=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b);});render();});

// Plain-language command box: matching tools pop up under the search as you type.
const paletteEl=$('#palette');
function setPaletteOpen(on){paletteEl.classList.toggle('is-open',on);$('#search').setAttribute('aria-expanded',on);}
const palette=createPalette({input:$('#search'),list:$('#search-results'),limit:5,onPick:(result)=>{
 setPaletteOpen(false);$('#search').blur();openWithParams(result.id,result.params);return true;
}});
$('#search').addEventListener('input',()=>setPaletteOpen(!!$('#search').value.trim()));
$('#search').addEventListener('focus',()=>setPaletteOpen(!!$('#search').value.trim()));
document.addEventListener('pointerdown',e=>{if(!paletteEl.contains(e.target))setPaletteOpen(false);});
$('#search').addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#search').value){setPaletteOpen(false);$('#search').blur();render();}if(e.key==='Enter')render();});
$('#chips')?.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;palette.set(b.textContent);render();$('#search').focus();setPaletteOpen(true);});
$('#grid').onclick=e=>{const b=e.target.closest('[data-tool]');if(b)open(b.dataset.tool)};

const shortcutsModal=$('#shortcuts-modal');
function toggleShortcuts(){
 if(!shortcutsModal)return;
 if(shortcutsModal.open)shortcutsModal.close();
 else shortcutsModal.showModal();
}
$('#close-shortcuts')?.addEventListener('click',()=>shortcutsModal?.close());
$('#btn-shortcuts')?.addEventListener('click',toggleShortcuts);
shortcutsModal?.addEventListener('click',e=>{if(e.target===shortcutsModal)shortcutsModal.close();});
$('#clear-search')?.addEventListener('click',()=>{
 const searchInput=$('#search');
 if(searchInput){
  searchInput.value='';
  render();
  searchInput.focus();
 }
});

document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!busy){
  e.preventDefault();
  if(dialog.open&&(files.length||hasResult())&&!confirm('Leave this tool? Your added files and any finished result will be cleared.'))return;
  if(dialog.open)dialog.close();shortcutsModal?.close();privacyModal?.close();
  $('#search').focus();$('#search').select();$('#palette').scrollIntoView({block:'center',behavior:'smooth'});return;
 }
 if(e.key==='/'&&!dialog.open&&!shortcutsModal?.open&&e.target.tagName!=='INPUT'&&e.target.tagName!=='TEXTAREA'){
  e.preventDefault();$('#search').focus();
 }
 if(e.key==='?'&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)){
  e.preventDefault();toggleShortcuts();return;
 }
 // The letter on each tool card opens that tool, as the cards promise.
 if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&!dialog.open&&!shortcutsModal?.open&&!privacyModal?.open&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)&&!e.target.isContentEditable){
  const tool=TOOL_INDEX.find(t=>t.key.toLowerCase()===e.key.toLowerCase());
  if(tool&&e.key.length===1){e.preventDefault();open(tool.id);return;}
 }
 if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){
  if(dialog.open&&!$('#run').disabled&&!busy){
   e.preventDefault();$('#run').click();
  }
 }
});

const privacyModal=$('#privacy-modal');
function togglePrivacy(){
 if(!privacyModal)return;
 if(privacyModal.open)privacyModal.close();
 else privacyModal.showModal();
}
$('#privacy')?.addEventListener('click',togglePrivacy);
$('#close-privacy')?.addEventListener('click',()=>privacyModal?.close());
privacyModal?.addEventListener('click',e=>{if(e.target===privacyModal)privacyModal.close();});

let zoomLevel=1;
const zoomLevelEl=$('#zoom-level');
function applyZoom(delta){
 if(delta===0)zoomLevel=1;
 else zoomLevel=Math.max(0.65,Math.min(1.6,zoomLevel+delta));
 const stage=$('#document-stage');
 if(stage)stage.style.setProperty('--page-zoom',zoomLevel.toFixed(2));
 if(zoomLevelEl)zoomLevelEl.textContent=`${Math.round(zoomLevel*100)}%`;
 pagePreview.updateWatermark();
 clearTimeout(zoomTimer);zoomTimer=setTimeout(()=>pagePreview.refresh(),250);
}
let zoomTimer;
// Grid columns reflow on resize; keep stamps pinned to the resized page images.
let stampTimer;new ResizeObserver(()=>{clearTimeout(stampTimer);stampTimer=setTimeout(()=>pagePreview.updateWatermark(),60);}).observe($('#document-stage'));
$('#zoom-in')?.addEventListener('click',()=>applyZoom(0.15));
$('#zoom-out')?.addEventListener('click',()=>applyZoom(-0.15));
$('#btn-select-all')?.addEventListener('click',()=>pagePreview.selectAllPages());
$('#btn-select-invert')?.addEventListener('click',()=>pagePreview.invertPages());
$('#btn-select-clear')?.addEventListener('click',()=>pagePreview.clearAllPages());

window.addEventListener('paste',e=>{
 if(['INPUT','TEXTAREA'].includes(e.target.tagName))return;
 const items=e.clipboardData?.items;
 if(!items)return;
 const pasted=[];
 for(let i=0;i<items.length;i++){
  if(items[i].kind==='file'){
   const file=items[i].getAsFile();
   if(file)pasted.push(file);
  }
 }
 if(!pasted.length)return;
 if(!dialog.open){
  const isImages=pasted.every(f=>/\.(png|jpe?g)$/i.test(f.name));
  open(isImages?'images':'organize');
 }
 add(pasted);
});

const globalDragOverlay=$('#global-drag-overlay');
let dragCounter=0;
window.addEventListener('dragenter',e=>{
 if(e.dataTransfer&&Array.from(e.dataTransfer.types).includes('Files')){
  dragCounter++;
  if(globalDragOverlay)globalDragOverlay.hidden=false;
 }
});
window.addEventListener('dragleave',e=>{
 dragCounter--;
 if(dragCounter<=0){
  dragCounter=0;
  if(globalDragOverlay)globalDragOverlay.hidden=true;
 }
});
window.addEventListener('dragover',e=>{e.preventDefault();});
window.addEventListener('drop',e=>{
 e.preventDefault();
 dragCounter=0;
 if(globalDragOverlay)globalDragOverlay.hidden=true;
 if(e.target.closest?.('#imageWatermarkFields'))return;
 const incoming=Array.from(e.dataTransfer?.files||[]);
 if(!incoming.length)return;
 if(!dialog.open){
  const isImages=incoming.every(f=>/\.(png|jpe?g)$/i.test(f.name));
  open(isImages?'images':'organize');
 }
 add(incoming);
});

function clearResults(){outputPreview.reset();outputFiles=[];$('#sticky-download').hidden=true;$('#sticky-download').removeAttribute('href');comparison.reset();batchRoot.replaceChildren();batchRoot.hidden=true;urls.forEach(URL.revokeObjectURL);urls=[];$('#result').hidden=true;$('#result').replaceChildren();$('#error').textContent='';$('#notice').textContent='';}
function open(id){if(busy)return;active=tools.find(t=>t[0]===id);files=[];pagePreview.reset();clearResults();$('#toolTitle').textContent=active[1];$('#toolDesc').textContent=active[2];$('#files').value='';$('#files').accept=id==='images'?'image/jpeg,image/png':'application/pdf';$('#files').multiple=['merge','images','compress'].includes(id);$('#settings').innerHTML=settings(id);setupTool(id);extrasToken++;$('#run').textContent=active[1]+'';renderFiles();document.body.classList.add('workspace-open');document.querySelectorAll('[data-workspace-tool]').forEach(button=>{const selected=button.dataset.workspaceTool===id;button.classList.toggle('active',selected);if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});if(!dialog.open)dialog.showModal();$('#workspace-tools .active')?.scrollIntoView({block:'nearest',inline:'center'});}
function settings(id){if(id==='sheets')return sheetControls();if(['split','extract','remove'].includes(id))return `<label>${id==='remove'?'Pages to remove':'Pages to include'}<input id="pages" placeholder="e.g. 1, 3-5" value="1"><small>Page numbers start at 1. Separate ranges with commas.</small></label>`+(id==='split'?'<label>Output<select id="splitMode"><option value="range">One PDF with selected pages</option><option value="individual">Separate PDF for each selected page (ZIP)</option></select></label>'+sheetControls(true):'');if(id==='rotate')return '<label>Rotate all pages<select id="angle"><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">90° counterclockwise</option></select></label>';if(id==='watermark')return `<fieldset class="choice"><legend class="visually-hidden">Watermark with</legend><label><input type="radio" name="watermarkType" value="text" checked><span>Text</span></label><label><input id="watermarkTypeImage" type="radio" name="watermarkType" value="image"><span>Image</span></label></fieldset><div id="imageWatermarkFields" hidden><label class="dropzone image-drop" id="imageDrop"><img id="watermarkThumb" alt="" hidden><strong id="watermarkImageName">Choose an image</strong><span id="watermarkImageHelp">Your logo, stamp or photo. PNG or JPG, up to 20 MB.</span><input id="watermarkImage" class="visually-hidden" type="file" accept="image/png,image/jpeg"></label><label>Image width (% of page)<input id="watermarkWidth" type="number" min="5" max="80" value="30"></label></div><label id="watermarkTextLabel">Watermark text<input id="text" maxlength="80" placeholder="e.g. CONFIDENTIAL" value="CONFIDENTIAL"><small>Latin text supported. Applied to every page; long text scales down to fit.</small></label><div class="watermark-controls"><label>Position<select id="watermarkPosition" aria-label="Position"><option value="center">Center</option><option value="top-left">Top left</option><option value="top-center">Top center</option><option value="top-right">Top right</option><option value="middle-left">Middle left</option><option value="middle-right">Middle right</option><option value="bottom-left">Bottom left</option><option value="bottom-center">Bottom center</option><option value="bottom-right">Bottom right</option></select></label><label>Text size (pt)<input id="watermarkSize" type="number" min="8" max="120" value="48"></label><label>Color<input id="watermarkColor" type="color" value="#191919"></label><label>Opacity (%)<input id="watermarkOpacity" type="number" min="5" max="100" value="25"></label></div><p class="watermark-help">Position follows the visible page, including rotated pages. Changing settings clears the previous download.</p>`;if(id==='compress')return '<p class="batch-help">Select multiple PDFs to compress them separately with the same settings. Download results together as a ZIP. Up to 50 files / 200 MB total.</p><label>Compression level<select id="quality"><option value="lossless">Lossless — preserve text and vectors</option><option value="balanced">Balanced — convert pages to JPEG images</option><option value="strong">Strong — lower-resolution JPEG images</option></select><small>Lossless savings depend on the original file. Image modes remove selectable text, forms, and links. Already optimized PDFs may not shrink.</small></label><label>Target size in MB (optional)<input id="targetSize" type="number" min="0.05" step="0.1" inputmode="decimal" placeholder="No target"><small>With a target, Paperwork tries lossless first, then turns pages into lower-quality images until the file fits. The level above is ignored.</small></label>';if(id==='numbers')return '<div class="watermark-controls"><label>Position<select id="numberPosition"><option value="bottom-center">Bottom center</option><option value="bottom-right">Bottom right</option><option value="bottom-left">Bottom left</option><option value="top-center">Top center</option><option value="top-right">Top right</option><option value="top-left">Top left</option></select></label><label>Format<select id="numberFormat"><option value="{n} / {total}">1 / 12</option><option value="{n}">1</option><option value="Page {n}">Page 1</option><option value="Page {n} of {total}">Page 1 of 12</option><option value="- {n} -">- 1 -</option></select></label><label>Start at<input id="numberStart" type="number" min="1" max="99999" value="1"></label><label>Size (pt)<input id="numberSize" type="number" min="6" max="36" value="11"></label></div><label class="check-label"><input id="numberSkipFirst" type="checkbox"> Leave the first page (cover) unnumbered</label>';if(id==='sign')return '<label>Signature<select id="signMode"><option value="draw">Draw it</option><option value="type">Type it</option><option value="upload">Upload a picture</option></select></label><div id="signDraw"><canvas id="signPad" class="sign-pad" aria-label="Signature pad: draw with a mouse, pen or finger"></canvas><div class="sign-pad-actions"><button type="button" id="signClear">Clear</button></div></div><div id="signType" hidden><label>Your name<input id="signName" autocomplete="name" placeholder="e.g. Asha Rao"></label></div><div id="signUpload" hidden><label>Signature picture<input id="signImage" type="file" accept="image/png,image/jpeg"><small>A PNG with a transparent background looks best.</small></label></div><div class="watermark-controls"><label>Ink<select id="signInk"><option value="black">Black</option><option value="blue">Blue</option></select></label><label>Width (% of page)<input id="signWidth" type="number" min="5" max="80" value="30"></label></div><label class="check-label"><input id="signDate" type="checkbox"> Add today’s date below the signature</label><p class="watermark-help">Click a page in the preview to place the signature. Drag it to move it. Place it on as many pages as you need.</p>';
 if(id==='forms')return '<div id="formFields" class="form-fields"><p class="watermark-help">Add a PDF to see its fields.</p></div><label class="check-label"><input id="formFlatten" type="checkbox"> Lock the answers so they can’t be changed</label>';
 if(id==='crop'){const margin=side=>`<label>${side} (mm)<input id="crop${side}" type="number" min="0" max="500" step="0.5" value="0"></label>`;return `<p class="watermark-help">Drag the edges or corners of the box on the page. Everything outside it is trimmed. The same trim applies to every page unless you choose pages below.</p><button type="button" id="cropReset" class="crop-reset">Reset to full page</button><label>Pages to crop<input id="cropPages" placeholder="All pages"><small>Leave empty for every page, or enter e.g. 1, 3-5.</small></label><details id="cropExact" class="crop-exact"><summary>Type exact margins instead</summary><div class="watermark-controls">${['Top','Bottom','Left','Right'].map(margin).join('')}</div></details><p class="watermark-help">Cropping hides the trimmed area; it is not erased from the file. To remove private details, use Redact PDF.</p>`;}
 if(id==='redact')return '<p class="watermark-help">Drag a box over names, numbers or anything else private. Boxes look see-through here so you can check them; they are solid black in the finished PDF.</p><p class="watermark-help">Pages with a box are saved as pictures, so the covered text is gone for good and nothing on those pages can be selected. Other pages keep their text. Bookmarks, attachments and document properties are left out, and form fields can no longer be filled in.</p>';
 if(id==='addtext')return '<label>Text<textarea id="addText" rows="3" placeholder="Type here"></textarea><small>Latin characters only. Click a page to place it, or click text you already placed to change it.</small></label><div class="watermark-controls"><label>Text size (pt)<input id="addTextSize" type="number" min="6" max="120" value="14"></label><label>Color<input id="addTextColor" type="color" value="#191919"></label></div>';
 if(id==='headers'){const align=name=>`<label>${name} position<select id="${name.toLowerCase()}Align"><option value="left">Left</option><option value="center" selected>Center</option><option value="right">Right</option></select></label>`;return `<label>Header<input id="headerText" maxlength="120" value="{file}"></label><label>Footer<input id="footerText" maxlength="120" placeholder="e.g. Page {page} of {total}"><small>Use {file} for the file name, {date} for today’s date, {page} for the page number and {total} for the page count. Latin characters only.</small></label><div class="watermark-controls">${align('Header')}${align('Footer')}<label>Size (pt)<input id="headerSize" type="number" min="6" max="36" value="10"></label></div><label class="check-label"><input id="headerSkipFirst" type="checkbox"> Leave the first page (cover) as it is</label>`;}
 if(id==='grayscale')return '<label>Quality<select id="grayQuality"><option value="standard">Standard: smaller file</option><option value="high">High: sharper print</option></select><small>Pages become pictures, so text can no longer be selected and links and forms stop working.</small></label>';
 if(id==='totext')return '<label class="check-label"><input id="textLabels" type="checkbox" checked> Mark where each page starts</label><p class="watermark-help">Reads the text already in the PDF. Scanned pages are pictures and have none, so they are listed after you run it.</p>';
 if(id==='resize')return '<label>Paper size<select id="resizePaper"><option value="a4">A4</option><option value="letter">Letter</option><option value="legal">Legal</option><option value="a3">A3</option><option value="a5">A5</option></select></label><label>Orientation<select id="resizeOrientation"><option value="auto">Auto: keep each page’s direction</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label><label>Margin (mm)<input id="resizeMargin" type="number" min="0" max="50" value="0"><small>Pages are scaled to fit and centered, never stretched.</small></label>';
 if(id==='metadata')return metadataControls();
 if(id==='images')return '<label>Page size<select id="pageSize"><option value="a4">A4 · fit image to page</option><option value="original">Match image dimensions</option></select></label>';return '';}
let signPad,extrasToken=0,watermarkPicture=null,pictureToken=0;
function forgetPicture(){pictureToken++;if(watermarkPicture)URL.revokeObjectURL(watermarkPicture.url);watermarkPicture=null;}
async function choosePicture(file){
 if(!file||busy)return;
 forgetPicture();const mine=pictureToken,fields=$('#imageWatermarkFields');delete fields.dataset.url;$('#watermarkThumb').hidden=true;
 let problem='';
 try{
  const picture=await readWatermarkImage(file);
  if(mine!==pictureToken){URL.revokeObjectURL(picture.url);return;}
  watermarkPicture=picture;Object.assign(fields.dataset,{url:picture.url,width:picture.width,height:picture.height});
  $('#watermarkThumb').src=picture.url;$('#watermarkThumb').hidden=false;
  $('#watermarkImageName').textContent=picture.name;$('#watermarkImageHelp').textContent='Click to use a different image.';
 }catch(error){
  if(mine!==pictureToken)return;
  problem=error.message;$('#watermarkImageName').textContent='Choose an image';$('#watermarkImageHelp').textContent='Your logo, stamp or photo. PNG or JPG, up to 20 MB.';
 }
 settingsChanged();if(problem)$('#error').textContent=problem;
}
function setupTool(id){
 signPad?.dispose();signPad=null;forgetPicture();
 if(id==='watermark'){
  const input=$('#watermarkImage'),drop=$('#imageDrop');
  input.onchange=event=>{event.stopPropagation();choosePicture(input.files[0]);input.value='';};
  drop.ondragover=event=>{event.preventDefault();drop.classList.add('drag');};drop.ondragleave=()=>drop.classList.remove('drag');
  drop.ondrop=event=>{event.preventDefault();drop.classList.remove('drag');choosePicture(event.dataTransfer.files[0]);};
 }
 if(id==='crop')$('#cropReset').onclick=()=>{for(const side of ['Top','Right','Bottom','Left'])$('#crop'+side).value='0';settingsChanged();};
 if(id==='sign')signPad=createSignPad({onChange:value=>{const had=hasResult();clearResults();noteDiscardedResult(had);pagePreview.setSignature(value);updateRun();}});
}
// Read what the settings panel needs from the chosen PDF: its form fields or its properties.
async function loadExtras(file){
 const id=active?.[0],mine=++extrasToken;if(!file||!['forms','metadata'].includes(id))return;
 try{
  const {pdf}=await libs(),bytes=new Uint8Array(await file.arrayBuffer());if(mine!==extrasToken)return;
  if(id==='forms'){const fields=await readForm(pdf,bytes);if(mine===extrasToken)renderFormFields($('#formFields'),fields);}
  else{const info=await readMetadata(pdf,bytes);if(mine===extrasToken)fillMetadata(info);}
 }catch(e){if(mine===extrasToken&&!/encrypt|password/i.test(e.message))$('#error').textContent='Could not read this PDF’s '+(id==='forms'?'form fields.':'properties.');}
 updateRun();
}
// Take one file out, or all of them when no position is given.
function removeFiles(index){
 if(busy||!files.length)return;
 const gone=index===undefined?files.splice(0):files.splice(index,1);
 pagePreview.reset();clearResults();$('#files').value='';
 // These two panels show what was inside the file, so they start over with it.
 if(!files.length&&['forms','metadata'].includes(active[0])){extrasToken++;$('#settings').innerHTML=settings(active[0]);}
 renderFiles();
 $('#notice').textContent=gone.length===1?`Removed ${gone[0].name}.`:`Removed ${gone.length} files.`;
 ($('#clear-files').hidden?$('#files'):$('#clear-files')).focus();
}
$('#clear-files').onclick=()=>removeFiles();
function renderFiles(){$('#clear-files').hidden=!files.length;$('#clear-files').disabled=busy;$('#clear-files').textContent=files.length>1?'Remove all files':'Remove file';$('#workspace-empty').hidden=files.length>0;$('#workspace-file-count').textContent=files.length?`${files.length} file${files.length===1?'':'s'} selected`:'No files yet';$('#filelist').replaceChildren();files.forEach((f,i)=>{const row=document.createElement('div');row.className='file';const name=document.createElement('span');name.className='file-name';name.textContent=f.name;name.title=f.name;row.append(name);const size=document.createElement('small');size.textContent=format(f.size);row.append(size);if(['merge','images'].includes(active[0])){row.draggable=true;const grip=document.createElement('span');grip.className='file-grip';grip.textContent='⋮⋮';grip.setAttribute('aria-hidden','true');row.prepend(grip);row.ondragstart=e=>{e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move';row.classList.add('dragging-file');};row.ondragend=()=>{row.classList.remove('dragging-file','drop-above','drop-below');};row.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';const rect=row.getBoundingClientRect();const isAbove=e.clientY<rect.top+rect.height/2;row.classList.toggle('drop-above',isAbove);row.classList.toggle('drop-below',!isAbove);};row.ondragleave=()=>{row.classList.remove('drop-above','drop-below');};row.ondrop=e=>{e.preventDefault();e.stopPropagation();row.classList.remove('drop-above','drop-below');const fromIndex=Number(e.dataTransfer.getData('text/plain'));if(isNaN(fromIndex)||fromIndex===i)return;const [moved]=files.splice(fromIndex,1);files.splice(i,0,moved);renderFiles();};for(const [label,offset] of [['↑',-1],['↓',1]]){const b=document.createElement('button');b.textContent=label;b.setAttribute('aria-label',`Move ${f.name} ${offset<0?'up':'down'}`);b.disabled=i+offset<0||i+offset>=files.length;b.onclick=()=>{[files[i],files[i+offset]]=[files[i+offset],files[i]];renderFiles();};row.append(b);}}const remove=document.createElement('button');remove.className='file-remove';remove.type='button';remove.textContent='Remove';remove.setAttribute('aria-label',`Remove ${f.name}`);remove.onclick=()=>removeFiles(i);row.append(remove);$('#filelist').append(row);});filePreview.update(files,active[0],{pageSize:$('#pageSize')?.value});updateRun();}
function format(n){return n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(1)} MB`;}
function add(incoming){if(busy)return;clearResults();const valid=[];for(const f of incoming){if(f.size>50*1024*1024){$('#error').textContent='Files must be no larger than 50 MB each.';continue;}if(!(active[0]==='images'?/\.(png|jpe?g)$/i:/\.pdf$/i).test(f.name)){$('#error').textContent=active[0]==='images'?'Choose PNG or JPG images.':'Choose PDF files.';continue;}valid.push(f);}if(!valid.length)return;if(active[0]==='compress'){
 const accepted=[...files];let total=accepted.reduce((sum,f)=>sum+f.size,0);
 for(const file of valid){if(total+file.size>200*1024*1024||accepted.length>=50){$('#error').textContent='A compression batch can contain up to 50 files and 200 MB total. Remove files or process a smaller batch.';continue;}accepted.push(file);total+=file.size;}
 files=accepted;
}else files=['merge','images'].includes(active[0])?[...files,...valid]:valid.slice(0,1);renderFiles();pagePreview.load(files[0],active[0]);loadExtras(files[0]);}
$('#files').onchange=e=>{add([...e.target.files]);e.target.value='';};const zone=$('#dropzone');zone.ondragover=e=>{e.preventDefault();zone.classList.add('drag');};zone.ondragleave=()=>zone.classList.remove('drag');zone.ondrop=e=>{e.preventDefault();e.stopPropagation();dragCounter=0;if(globalDragOverlay)globalDragOverlay.hidden=true;zone.classList.remove('drag');add(e.dataTransfer.files);};$('#close').onclick=()=>{if(!busy)dialog.close();};dialog.oncancel=e=>{if(busy)e.preventDefault();};dialog.addEventListener('close',()=>{document.body.classList.remove('workspace-open');pagePreview.reset();outputPreview.reset();});
let dependencies;async function libs(){if(!dependencies)dependencies=Promise.all([import('./vendor/pdf-lib.js'),import('./vendor/pdf.mjs'),import('./vendor/fflate.js')]).then(([_,pdfjs,zip])=>{pdfjs.GlobalWorkerOptions.workerSrc='./vendor/pdf.worker.mjs';return {pdf:window.PDFLib,pdfjs,zip};}).catch(e=>{dependencies=null;throw new Error('PDF libraries could not load. Run npm install and npm run build first.');});return dependencies;}
async function drawPage(doc,n,scale){const page=await doc.getPage(n),view=page.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);await page.render({canvasContext:canvas.getContext('2d'),viewport:view,background:'white'}).promise;return {canvas,view};}
async function raster(bytes,pdfjs,scale,onPage){const doc=await pdfjs.getDocument({data:bytes.slice()}).promise;try{for(let n=1;n<=doc.numPages;n++){const {canvas,view}=await drawPage(doc,n,scale);await onPage(canvas,n,view);canvas.width=0;canvas.height=0;}}finally{await doc.destroy();}}
function jpeg(canvas,quality){return new Promise((resolve,reject)=>canvas.toBlob(async b=>b?resolve(new Uint8Array(await b.arrayBuffer())):reject(new Error('Could not render this page.')),'image/jpeg',quality));}
function offerOutputPreview(entries){
 outputFiles=entries;outputPreview.set(entries);
 if(!entries.length)return;
 if(!$('#preview-result')){const button=document.createElement('button');button.type='button';button.id='preview-result';button.textContent='Preview finished PDF';button.onclick=()=>{outputPreview.open();outputRoot.scrollIntoView({block:'nearest'});};$('#result').append(button);}
 // Show the finished file straight away; the button reopens it after Close.
 outputPreview.open();
}
// Hand a finished PDF straight to the next tool, without a download/upload round trip.
const CHAIN_PRIMARY=['compress','watermark','numbers','organize','merge'],CHAIN_MORE=['redact','addtext','headers','resize','grayscale','totext','sign','forms','crop','metadata','rotate','extract','remove','split','sheets','jpg'];
function offerChain(bytes,name){
 $('#chain')?.remove();
 const current=active[0],box=document.createElement('div');box.id='chain';box.className='chain';
 const label=document.createElement('span');label.className='chain-label';label.textContent='Continue with';box.append(label);
 const go=id=>{if(busy)return;const file=new File([bytes],name,{type:'application/pdf'});open(id);add([file]);};
 for(const id of CHAIN_PRIMARY.filter(id=>id!==current)){const b=document.createElement('button');b.type='button';b.dataset.chain=id;b.textContent=tools.find(t=>t[0]===id)[1].replace(/ PDF$/,'');b.onclick=()=>go(id);box.append(b);}
 const more=document.createElement('select');more.setAttribute('aria-label','Continue with another tool');
 more.innerHTML='<option value="">More…</option>'+CHAIN_MORE.filter(id=>id!==current).map(id=>`<option value="${id}">${tools.find(t=>t[0]===id)[1]}</option>`).join('');
 more.onchange=()=>{if(more.value)go(more.value);};box.append(more);
 $('#result').append(box);
}
function download(bytes,name,type='application/pdf',{unchanged=false}={}){if(type==='application/pdf')offerOutputPreview([{name,bytes}]);const link=document.createElement('a');const url=URL.createObjectURL(new Blob([bytes],{type}));urls.push(url);link.href=url;link.download=name;link.textContent=`Download ${name} · ${format(bytes.length)}`;if(!$('#result .result-success-badge')){const badge=document.createElement('div');badge.className='result-success-badge'+(unchanged?' is-neutral':'');badge.setAttribute('role','status');if(unchanged)badge.textContent='No saving at this setting. Your original is unchanged.';else badge.innerHTML='<span class="badge-icon" aria-hidden="true">✓</span> Hot off the press';$('#result').prepend(badge);}$('#result').append(link);const sticky=$('#sticky-download');sticky.href=url;sticky.download=name;sticky.textContent=type==='application/zip'?'Download ZIP':type==='text/plain'?'Download text':'Download PDF';sticky.hidden=false;if(type==='application/pdf')offerChain(bytes,name);}

// The boxes are painted before the page becomes a JPEG, so the covered pixels never reach the file.
async function redact(bytes,{pdf,pdfjs},boxes){
 const doc=await pdfjs.getDocument({data:bytes.slice()}).promise;
 try{
  return await redactPdf(pdf,bytes,{pages:[...new Set(boxes.map(box=>box.page))],rasterize:async index=>{
   $('#progress span').textContent=`Working on page ${index+1}…`;
   const base=(await doc.getPage(index+1)).getViewport({scale:1}),scale=Math.min(2,5000/Math.max(base.width,base.height)),{canvas}=await drawPage(doc,index+1,scale);
   paintBoxes(canvas.getContext('2d'),boxes.filter(box=>box.page===index),base.width*scale,base.height*scale);
   const image=await jpeg(canvas,.85);canvas.width=canvas.height=0;return {bytes:image,width:base.width,height:base.height};
  }});
 }finally{await doc.destroy();}
}
function toGray(canvas){
 const context=canvas.getContext('2d'),image=context.getImageData(0,0,canvas.width,canvas.height),{data}=image;
 for(let i=0;i<data.length;i+=4)data[i]=data[i+1]=data[i+2]=.299*data[i]+.587*data[i+1]+.114*data[i+2];
 context.putImageData(image,0,0);
}
async function exportText(bytes,pdfjs,base){
 const doc=await pdfjs.getDocument({data:bytes.slice()}).promise,pages=[];
 try{for(let n=1;n<=doc.numPages;n++)pages.push(textFromItems((await (await doc.getPage(n)).getTextContent()).items));}finally{await doc.destroy();}
 const empty=pages.flatMap((text,index)=>text?[]:[index+1]);
 if(empty.length===pages.length)throw new Error('There is no text in this PDF. Its pages are probably scans, which are pictures of text. Reading those needs OCR, which Paperwork doesn’t have yet.');
 const text=joinPages(pages,{labels:$('#textLabels').checked});
 download(new TextEncoder().encode(text),`${base}.txt`,'text/plain');
 if(empty.length){const note=document.createElement('p');note.className='text-note';note.textContent=`No text on page${empty.length===1?'':'s'} ${empty.join(', ')}. ${empty.length===1?'It is':'They are'} blank or scanned.`;$('#result').append(note);}
 const copy=document.createElement('button');copy.type='button';copy.id='copy-text';copy.textContent='Copy text';
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(text);copy.textContent='Copied';}catch{view.focus();view.select();copy.textContent='Selected: press Ctrl+C';}};
 const view=document.createElement('textarea');view.id='text-output';view.readOnly=true;view.value=text;view.setAttribute('aria-label','Text from the PDF');
 $('#result').append(copy,view);
}
async function rasterCompress(bytes,{pdf,pdfjs},scale,quality,onPage,edit){
 const doc=await pdf.PDFDocument.create();
 await raster(bytes,pdfjs,scale,async(canvas,n,view)=>{
  onPage(n);edit?.(canvas);
  const image=await doc.embedJpg(await jpeg(canvas,quality));
  const page=doc.addPage([view.width/scale,view.height/scale]);
  page.drawImage(image,{x:0,y:0,width:page.getWidth(),height:page.getHeight()});
 });
 return doc.save();
}
async function compressOne(bytes,libraries,quality,onPage){
 if(quality==='lossless')return transform(libraries.pdf,'compress',[bytes]);
 await libraries.pdf.PDFDocument.load(bytes);
 const strong=quality==='strong';
 return rasterCompress(bytes,libraries,strong?1:1.5,strong?.48:.72,onPage);
}
// Target size: lossless first, then step image resolution and JPEG quality down until the file fits.
const TARGET_STEPS=[[1.5,.72],[1.25,.6],[1,.48],[.8,.4],[.65,.32],[.5,.25]];
async function compressToTarget(bytes,libraries,target,onPage,onStep){
 let best=await transform(libraries.pdf,'compress',[bytes]),how='lossless';
 if(best.length<=target||bytes.length<=target)return {bytes:best,reached:true,how};
 await libraries.pdf.PDFDocument.load(bytes);
 for(const [index,[scale,quality]] of TARGET_STEPS.entries()){
  onStep(index+1,TARGET_STEPS.length);
  const attempt=await rasterCompress(bytes,libraries,scale,quality,onPage);
  if(attempt.length<best.length){best=attempt;how=`pages as images, ${Math.round(quality*100)}% quality`;}
  if(attempt.length<=target)return {bytes:attempt,reached:true,how};
 }
 return {bytes:best,reached:false,how};
}
function readTarget(){
 const raw=$('#targetSize')?.value.trim();if(!raw)return null;
 const mb=Number(raw);if(!Number.isFinite(mb)||mb<=0)throw new Error('Enter a target size above 0 MB, or leave it empty.');
 return Math.floor(mb*1048576);
}
async function runCompression(libraries){
 const quality=$('#quality').value,target=readTarget(),progress=$('#progress progress'),status=$('#progress span');
 const rows=files.map(file=>{const row=document.createElement('p');row.className='batch-row';row.textContent=`${file.name} — Queued`;batchRoot.append(row);return row;});
 batchRoot.hidden=false;progress.max=files.length;progress.value=0;
 const notes=new Map();
 const results=await processBatch(files,{
  process:async(bytes,file,index)=>{
   const onPage=page=>{status.textContent=`File ${index+1} of ${files.length} · ${file.name} · page ${page}`;};
   if(!target)return compressOne(bytes,libraries,quality,onPage);
   const outcome=await compressToTarget(bytes,libraries,target,onPage,(step,steps)=>{rows[index].textContent=`${file.name} — Trying a smaller setting (${step} of ${steps})…`;});
   notes.set(index,outcome);return outcome.bytes;
  },
  onProgress:({index,total,file,status:state,result})=>{
   if(state==='processing'){rows[index].textContent=`${file.name} — Compressing…`;status.textContent=`Compressing file ${index+1} of ${total} · ${file.name}`;}
   else{
    progress.value=index+1;rows[index].dataset.status=state;
    const note=notes.get(index),goal=target&&note?(note.reached?` · fits ${format(target)} (${note.how})`:` · could not reach ${format(target)}; this is the smallest Paperwork could make it`):'';
    rows[index].textContent=state==='error'?`${file.name} — Failed: ${result.message}`:result.unchanged?`${file.name} — Already optimized; original kept (${format(result.outputSize)})${goal}`:`${file.name} — ${Math.round((1-result.outputSize/result.inputSize)*100)}% smaller · ${format(result.inputSize)} → ${format(result.outputSize)}${goal}`;
    if(state==='success'&&target&&note&&!note.reached)rows[index].dataset.status='warning';
   }
  }
 });
 const successes=results.filter(r=>r.status==='success'),failed=results.length-successes.length;
 const summary=document.createElement('p');summary.className='batch-summary';summary.textContent=`${successes.length} of ${files.length} files ready${failed?` · ${failed} failed (see details above)`:''}.`;
 $('#result').append(summary);$('#result').hidden=false;
 if(!successes.length){$('#error').textContent='No files could be compressed. Check the per-file errors and try valid, unlocked PDFs.';return;}
 const compareActions=document.createElement('div');compareActions.className='compare-actions';
 results.forEach((result,index)=>{
  if(result.status!=='success')return;
  const button=document.createElement('button');button.type='button';button.textContent=`Compare ${result.name}`;
  button.setAttribute('aria-label',`Compare result ${index+1}: ${result.name}`);
  button.onclick=()=>{if(busy)return;comparison.show({file:files[index],result,pdfjs:libraries.pdfjs});comparisonRoot.scrollIntoView({block:'nearest'});};
  compareActions.append(button);
 });
 $('#result').append(compareActions);
 offerOutputPreview(successes.map(result=>({name:result.name,bytes:result.bytes})));
 const unchanged=successes.every(result=>result.unchanged);
 if(files.length===1)download(successes[0].bytes,successes[0].name,'application/pdf',{unchanged});
 else{
  status.textContent='Preparing ZIP download…';
  await new Promise(resolve=>setTimeout(resolve,0));
  const entries=Object.create(null);
  for(const result of successes)entries[result.name]=result.bytes;
  const report={compression:target?`target ${format(target)}`:quality,completed:successes.length,failed,files:results.map(({bytes,...details},index)=>({...details,...(notes.has(index)?{targetReached:notes.get(index).reached,method:notes.get(index).how}:{})}))};
  entries['batch-report.json']=libraries.zip.strToU8(JSON.stringify(report,null,2));
  download(libraries.zip.zipSync(entries,{level:0}),'paperwork-compressed.zip','application/zip',{unchanged});
 }
}
$('#run').onclick=async()=>{
 if(busy||!files.length||pagePreview.loading||!pagePreview.validSelection||!!sheetSettingsError()||(active[0]==='organize'&&!pagePreview.ready))return;
 busy=true;clearResults();renderFiles();$('#close').disabled=true;$('#files').disabled=true;
 $('#progress').hidden=false;$('#press-run').hidden=false;$('#progress progress').removeAttribute('value');$('#progress span').textContent='Working on your document…';$('#progress span').setAttribute('role','status');
 $('#filelist').inert=true;$('#settings').inert=true;$('#workspace-tools').inert=true;previewRoot.inert=true;
 try{
  const libraries=await libs(),{pdf,pdfjs,zip}=libraries,id=active[0];
  if(id==='compress'){await runCompression(libraries);return;}
  const bytes=await Promise.all(files.map(f=>f.arrayBuffer().then(b=>new Uint8Array(b))));
  let out;const base=files[0].name.replace(/\.[^.]+$/,'');
  if(id==='sheets'){out=await arrangeSheets(pdf,bytes[0],readSheetOptions());}else if(id==='images'){
   const doc=await pdf.PDFDocument.create();
   for(let i=0;i<bytes.length;i++){
    const img=/\.png$/i.test(files[i].name)?await doc.embedPng(bytes[i]):await doc.embedJpg(await uprightJpeg(files[i],bytes[i]));
    const original=$('#pageSize').value==='original',w=original?img.width:595.28,h=original?img.height:841.89;
    const page=doc.addPage([w,h]),fit=img.scale(Math.min((w-(original?0:40))/img.width,(h-(original?0:40))/img.height));
    page.drawImage(img,{x:(w-fit.width)/2,y:(h-fit.height)/2,width:fit.width,height:fit.height});
   }
   out=await doc.save();
  }else if(id==='jpg'){
   const images={};await raster(bytes[0],pdfjs,1.5,async(c,n)=>{images[`page-${String(n).padStart(3,'0')}.jpg`]=await jpeg(c,.9);});
   download(zip.zipSync(images),`${base}-images.zip`,'application/zip');
  }else if(id==='split'){
   const selected=await transform(pdf,'extract',bytes,{pages:$('#pages').value}),options=readSheetOptions();
   const arranged=options.perSheet>0?await arrangeSheets(pdf,selected,options):selected;
   if($('#splitMode').value==='individual'){
    const doc=await pdf.PDFDocument.load(arranged),entries={},previewEntries=[];
    const originalIndices=parsePages($('#pages').value,(await pdf.PDFDocument.load(bytes[0])).getPageCount());
    for(let index=0;index<doc.getPageCount();index++){
     const name=options.perSheet>0?`sheet-${index+1}.pdf`:`page-${originalIndices[index]+1}.pdf`;
     const value=await transform(pdf,'extract',[arranged],{pages:String(index+1)});entries[name]=value;previewEntries.push({name,bytes:value});
    }
    offerOutputPreview(previewEntries);download(zip.zipSync(entries),`${base}-split.zip`,'application/zip');
   }else out=arranged;
  }else if(id==='sign'){
   const signature=signPad?.signature;if(!signature)throw new Error('Draw, type or upload a signature first.');
   out=await signPdf(pdf,bytes[0],{image:signature.bytes,imageType:signature.type,placements:pagePreview.placements,date:$('#signDate').checked?signDate():null});
  }else if(id==='forms'){
   out=await fillForm(pdf,bytes[0],{values:readFormValues($('#formFields')),flatten:$('#formFlatten').checked});
  }else if(id==='crop'){
   const margins=cropOptions({top:$('#cropTop').value,right:$('#cropRight').value,bottom:$('#cropBottom').value,left:$('#cropLeft').value});
   const range=$('#cropPages').value.trim(),count=(await pdf.PDFDocument.load(bytes[0])).getPageCount();
   let pages;if(range){try{pages=parsePages(range,count);}catch(error){throw new Error(`Pages to crop: ${error.message}`);}}
   out=await cropPdf(pdf,bytes[0],{margins,pages});
  }else if(id==='redact'){
   out=await redact(bytes[0],libraries,pagePreview.boxes);
  }else if(id==='addtext'){
   out=await addTextPdf(pdf,bytes[0],{items:pagePreview.texts});
  }else if(id==='headers'){
   out=await headerPdf(pdf,bytes[0],readHeaderSettings(),{file:base,date:signDate()});
  }else if(id==='resize'){
   out=await resizePdf(pdf,bytes[0],readResizeSettings());
  }else if(id==='grayscale'){
   const high=$('#grayQuality').value==='high';await pdf.PDFDocument.load(bytes[0]);
   out=await rasterCompress(bytes[0],libraries,high?2.5:1.5,high?.88:.75,page=>{$('#progress span').textContent=`Working on page ${page}…`;},toGray);
  }else if(id==='totext'){
   await exportText(bytes[0],pdfjs,base);
  }else if(id==='metadata'){
   out=await writeMetadata(pdf,bytes[0],readMetadataForm());
  }else if(id==='watermark'&&$('#watermarkTypeImage').checked){
   if(!watermarkPicture)throw new Error('Choose a PNG or JPG watermark image.');
   out=await watermarkImage(pdf,bytes[0],{imageBytes:watermarkPicture.bytes,imageType:watermarkPicture.type,widthPercent:$('#watermarkWidth').value,position:$('#watermarkPosition').value,opacity:Number($('#watermarkOpacity').value)/100});
  }else out=await transform(pdf,id,bytes,{pages:$('#pages')?.value,angle:$('#angle')?.value,text:$('#text')?.value,position:$('#watermarkPosition')?.value,size:$('#watermarkSize')?.value,opacity:$('#watermarkOpacity')?Number($('#watermarkOpacity').value)/100:undefined,color:$('#watermarkColor')?.value,layout:pagePreview.layout,...(id==='numbers'?readNumberOptions():{})});
  if(out)download(out,`${base}-${{sign:'signed',forms:'filled',crop:'cropped',metadata:'properties',redact:'redacted',addtext:'with-text',headers:'with-header',resize:'resized'}[id]||id}.pdf`);
  $('#result').hidden=false;
 }catch(e){
  $('#error').textContent=/encrypt|password/i.test(e.message)?'This PDF is password protected. Open it in a PDF reader, remove the password, then add the unlocked copy.':e.message||'Could not process this document. Try another PDF.';
  clearFieldErrors();markField($('#error').textContent);
 }finally{
  busy=false;$('#progress').hidden=true;$('#press-run').hidden=true;$('#close').disabled=false;$('#files').disabled=false;
  $('#filelist').inert=false;$('#settings').inert=false;$('#workspace-tools').inert=false;previewRoot.inert=false;renderFiles();
 }
};

const groups=['Organize','Optimize','Convert','Edit'];
for(const [index,tool] of [...tools].sort((a,b)=>groups.indexOf(a[3])-groups.indexOf(b[3])).entries()){
 const button=document.createElement('button');button.type='button';button.dataset.workspaceTool=tool[0];button.textContent=tool[1];
 button.onclick=()=>{if(busy||active?.[0]===tool[0])return;const had=hasResult(),retained=files.filter(file=>tool[0]==='images'?/\.(png|jpe?g)$/i.test(file.name):/\.pdf$/i.test(file.name));open(tool[0]);if(retained.length)add(retained);if(had)$('#notice').textContent='Switched tools, so the previous result was cleared. Use “Continue with” on a result to carry it into the next tool.';};
 if(index&&$('#workspace-tools').lastElementChild.dataset.group!==tool[3])button.classList.add('starts-group');
 button.dataset.group=tool[3];$('#workspace-tools').append(button);
}

$('#launchpad').onclick=e=>{const button=e.target.closest('[data-launch]');if(button)open(button.dataset.launch);};

// Open a tool and pre-fill anything the request already told us (pages, angle, size target, pages per sheet).
function setField(selector,value){const field=$(selector);if(!field)return;field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}));}
function openWithParams(id,params={}){
 if(!tools.some(tool=>tool[0]===id))return;
 open(id);
 if(params.pages&&$('#pages')){$('#pages').value=params.pages;$('#pages').dispatchEvent(new Event('input',{bubbles:true}));}
 if(params.angle&&$('#angle')&&[...$('#angle').options].some(o=>o.value===params.angle))setField('#angle',params.angle);
 const size=String(params.size||'').match(/^(\d+(?:\.\d+)?)\s*(MB|KB)$/i);
 if(size&&$('#targetSize'))setField('#targetSize',String(+(Number(size[1])/(size[2].toUpperCase()==='KB'?1024:1)).toFixed(3)));
 if(params.perSheet&&$('#perSheet')&&[...$('#perSheet').options].some(o=>o.value===params.perSheet))setField('#perSheet',params.perSheet);
}
const query=new URLSearchParams(location.search),requestedTool=query.get('tool');
if(tools.some(tool=>tool[0]===requestedTool))openWithParams(requestedTool,{pages:query.get('pages')&&/^[\d,\-\s]+$/.test(query.get('pages'))?query.get('pages'):undefined,angle:query.get('angle')||undefined,size:query.get('size')||undefined,perSheet:query.get('perSheet')||undefined});

// Files chosen on the welcome page are waiting in this browser's storage. Take them out either way, use them if this visit asked for them.
collectFiles().catch(()=>[]).then(waiting=>{
 if(query.get('files')!=='waiting')return;
 query.delete('files');history.replaceState(null,'',`${location.pathname}?${query}`);
 if(waiting.length&&active?.[0]===requestedTool&&dialog.open&&!files.length)add(waiting);
 else if(!waiting.length&&dialog.open&&!files.length)$('#notice').textContent='Add your file here to begin.';
});

document.addEventListener('keydown',event=>{
 if(!dialog.open||busy||active?.[0]!=='organize'||!(event.ctrlKey||event.metaKey)||['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))return;
 if(event.key.toLowerCase()==='z'){event.preventDefault();event.shiftKey?pagePreview.redo():pagePreview.undo();}
 if(event.key.toLowerCase()==='y'){event.preventDefault();pagePreview.redo();}
});
