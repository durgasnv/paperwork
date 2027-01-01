// Things people place on a page by hand: text (Add text) and black boxes (Redact).
// Positions are fractions of the visible page, origin top left, so they survive zooming.
import {TEXT_LINE} from './page-tools.js';

const $=s=>document.querySelector(s),clamp=(value,low,high)=>Math.min(high,Math.max(low,value));
const MIN_BOX=.004;

export function createMarks({onChange}){
 let mode=null,marks=[],selected=null,nextId=0;
 const tiles=new Map();
 const isText=()=>mode==='addtext';
 const find=id=>marks.find(mark=>mark.id===id);
 const fields=()=>({text:$('#addText')?.value??'',size:$('#addTextSize')?.value??'14',color:$('#addTextColor')?.value??'#191919'});
 const layoutAll=()=>tiles.forEach(tile=>layout(tile));

 function reset(next=null){mode=next;marks=[];selected=null;tiles.clear();}
 function select(id){
  selected=id;const mark=find(id);
  if(mark&&isText()&&$('#addText')){$('#addText').value=mark.text;$('#addTextSize').value=mark.size;$('#addTextColor').value=mark.color;}
  layoutAll();
 }
 function remove(id){
  const page=find(id)?.page;marks=marks.filter(mark=>mark.id!==id);
  if(selected===id){selected=null;if(isText()&&$('#addText'))$('#addText').value='';}
  layoutAll();onChange();tiles.get(page)?.querySelector('.mark-add')?.focus();
 }
 function addText(page,x,y){
  // Text typed before the first click is used; after that each click starts a fresh piece.
  const start=fields();if(selected!==null)start.text='';
  marks=marks.filter(mark=>mark.text.trim());
  const mark={id:++nextId,page,x,y,...start};marks.push(mark);select(mark.id);onChange();
  $('#addText')?.focus({preventScroll:true});
 }
 function addBox(page,box){const mark={id:++nextId,page,...box};marks.push(mark);selected=mark.id;layoutAll();return mark;}
 /** Settings changed: the selected text follows them. */
 function sync(){const mark=isText()&&find(selected);if(!mark)return;Object.assign(mark,fields());layoutAll();}

 // Keep a mark on its page. Text is as big as it looks, so it is measured.
 function keepInside(mark,element,canvas){
  const width=mark.width??element.offsetWidth/canvas.offsetWidth,height=mark.height??element.offsetHeight/canvas.offsetHeight;
  mark.x=clamp(mark.x,0,Math.max(0,1-width));mark.y=clamp(mark.y,0,Math.max(0,1-height));
 }
 function track(element,event,move){
  event.preventDefault();event.stopPropagation();element.setPointerCapture(event.pointerId);let moved=false;
  element.onpointermove=e=>{moved=true;move(e);};
  element.onpointerup=element.onpointercancel=()=>{element.onpointermove=element.onpointerup=element.onpointercancel=null;if(moved)onChange();};
 }
 function create(mark,tile){
  const canvas=tile.querySelector('canvas'),element=document.createElement('div');element.className=`mark mark--${isText()?'text':'box'}`;element.dataset.mark=mark.id;
  element.tabIndex=0;element.setAttribute('role','group');
  const body=document.createElement('span');body.className='mark-body';element.append(body);
  const close=document.createElement('button');close.type='button';close.className='mark-remove';close.textContent='×';close.title='Remove';
  close.setAttribute('aria-label',`Remove ${isText()?'text':'box'} from page ${mark.page+1}`);
  close.onpointerdown=e=>e.stopPropagation();close.onclick=e=>{e.stopPropagation();remove(mark.id);};element.append(close);
  element.onclick=element.ondblclick=e=>e.stopPropagation();
  element.onfocus=()=>{if(selected!==mark.id)select(mark.id);};
  element.onpointerdown=e=>{
   if(e.button!==0)return;element.focus({preventScroll:true});
   const page=canvas.getBoundingClientRect(),from={x:mark.x,y:mark.y,px:e.clientX,py:e.clientY};
   track(element,e,m=>{mark.x=from.x+(m.clientX-from.px)/page.width;mark.y=from.y+(m.clientY-from.py)/page.height;layout(tile);});
  };
  if(!isText()){
   const handle=document.createElement('span');handle.className='mark-resize';handle.setAttribute('aria-hidden','true');element.append(handle);
   handle.onpointerdown=e=>{if(e.button!==0)return;const page=canvas.getBoundingClientRect();
    track(handle,e,m=>{mark.width=clamp((m.clientX-page.left)/page.width-mark.x,MIN_BOX,1-mark.x);mark.height=clamp((m.clientY-page.top)/page.height-mark.y,MIN_BOX,1-mark.y);layout(tile);});};
  }
  element.onkeydown=e=>{
   if(e.target!==element)return;
   if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove(mark.id);return;}
   const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!step)return;
   e.preventDefault();const [dx,dy]=step.map(n=>n*.005);
   if(e.shiftKey&&!isText()){mark.width=clamp(mark.width+dx,MIN_BOX,1-mark.x);mark.height=clamp(mark.height+dy,MIN_BOX,1-mark.y);}else{mark.x+=dx;mark.y+=dy;}
   layout(tile);onChange();
  };
  tile.querySelector('.page-image').append(element);return element;
 }
 function layout(tile){
  const canvas=tile.querySelector('canvas'),page=Number(tile.dataset.index),pageWidth=Number(canvas?.dataset.w);
  const here=pageWidth&&canvas.offsetWidth>1?marks.filter(mark=>mark.page===page):[];
  for(const element of tile.querySelectorAll('.mark'))if(!here.some(mark=>String(mark.id)===element.dataset.mark))element.remove();
  for(const mark of here){
   const element=tile.querySelector(`[data-mark="${mark.id}"]`)||create(mark,tile),body=element.firstChild,scale=canvas.offsetWidth/pageWidth;
   element.classList.toggle('is-selected',mark.id===selected);
   if(isText()){
    const empty=!mark.text.trim();element.classList.toggle('is-empty',empty);body.textContent=empty?'Type your text':mark.text.replaceAll('\t','    ');
    Object.assign(body.style,{fontSize:`${clamp(Number(mark.size)||14,6,120)*scale}px`,lineHeight:String(TEXT_LINE),color:mark.color});
    element.setAttribute('aria-label',`Text on page ${page+1}: ${empty?'empty':mark.text}. Arrow keys move it, Delete removes it.`);
   }else{
    Object.assign(element.style,{width:`${mark.width*canvas.offsetWidth}px`,height:`${mark.height*canvas.offsetHeight}px`});
    element.setAttribute('aria-label',`Box on page ${page+1}. Arrow keys move it, Shift and arrow keys resize it, Delete removes it.`);
   }
   keepInside(mark,element,canvas);
   element.style.left=`${canvas.offsetLeft+mark.x*canvas.offsetWidth}px`;element.style.top=`${canvas.offsetTop+mark.y*canvas.offsetHeight}px`;
  }
 }
 /** Make a rendered page editable. */
 function attach(tile){
  const page=Number(tile.dataset.index),preview=tile.querySelector('.page-image'),canvas=tile.querySelector('canvas');tiles.set(page,tile);
  const at=e=>{const box=canvas.getBoundingClientRect();return {x:(e.clientX-box.left)/box.width,y:(e.clientY-box.top)/box.height};};
  const inside=({x,y})=>Number(canvas.dataset.w)>0&&x>=0&&x<=1&&y>=0&&y<=1;
  const add=document.createElement('button');add.type='button';add.className='mark-add';add.textContent=isText()?'Add text here':'Add a box here';
  add.setAttribute('aria-label',`${isText()?'Add text':'Add a box'} to page ${page+1}`);
  add.onclick=()=>{if(!Number(canvas.dataset.w))return;if(isText())addText(page,.1,.1);else{const mark=addBox(page,{x:.3,y:.45,width:.4,height:.05});onChange();tile.querySelector(`[data-mark="${mark.id}"]`)?.focus();}};
  tile.append(add);preview.style.cursor=isText()?'text':'crosshair';
  if(isText()){preview.onclick=e=>{const point=at(e);if(inside(point))addText(page,point.x,point.y-Number(fields().size||14)*TEXT_LINE/2/Number(canvas.dataset.h));};return;}
  preview.onpointerdown=e=>{
   const from=at(e);if(e.button!==0||!inside(from))return;
   e.preventDefault();preview.setPointerCapture(e.pointerId);let mark=null;
   preview.onpointermove=m=>{
    const to=at(m),x=clamp(to.x,0,1),y=clamp(to.y,0,1),box={x:Math.min(from.x,x),y:Math.min(from.y,y),width:Math.abs(x-from.x),height:Math.abs(y-from.y)};
    if(!mark){if(box.width<MIN_BOX&&box.height<MIN_BOX)return;mark=addBox(page,box);}else{Object.assign(mark,box);layout(tile);}
   };
   preview.onpointerup=preview.onpointercancel=()=>{
    preview.onpointermove=preview.onpointerup=preview.onpointercancel=null;if(!mark)return;
    if(mark.width<MIN_BOX||mark.height<MIN_BOX){marks=marks.filter(other=>other!==mark);layout(tile);return;}
    onChange();
   };
  };
 }
 return {
  reset,attach,layout,sync,
  get texts(){return marks.filter(mark=>mark.text?.trim()).map(({page,x,y,text,size,color})=>({page,x,y,text,size,color}));},
  get boxes(){return isText()?[]:marks.map(({page,x,y,width,height})=>({page,x,y,width,height}));}
 };
}
