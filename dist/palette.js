// Command palette: type a request, get the matching tools. Used on the landing page and in the app.
import {matchTools,toolHref,TOOL_INDEX} from './intent.js';

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/**
 * @param {object} o
 * @param {HTMLInputElement} o.input
 * @param {HTMLElement} o.list   listbox container
 * @param {string} [o.base]      page that hosts the tools
 * @param {(result:object,event:Event)=>void} [o.onPick] intercept a pick (return false to fall through to the link)
 * @param {number} [o.limit]
 * @param {Array} [o.idle]       results shown when the input is empty
 * @param {Array} [o.extra]      trailing static rows: {label, meta, href}
 */
export function createPalette({input,list,base='app.html',onPick,limit=4,idle=[],extra=[]}){
 let results=[],index=0;
 const idPrefix=list.id||'palette';
 function rows(){
  if(!input.value.trim())return idle;
  return matchTools(input.value,{limit});
 }
 function render(){
  results=rows();index=Math.min(index,Math.max(0,results.length-1));
  const q=input.value.trim();
  let html=results.map((r,i)=>`<a class="result" role="option" id="${idPrefix}-${i}" data-index="${i}" href="${esc(toolHref(r,base))}" aria-selected="${i===index}"><span class="badge">${i===index?'↵':esc(r.key)}</span><span class="label">${esc(r.name)}${r.hint?` <span class="hint">· ${esc(r.hint)}</span>`:''}<small>${esc(r.desc)}</small></span><span class="meta">${esc(r.group)}</span></a>`).join('');
  if(q&&!results.length)html=`<div class="palette-empty" role="status">No tool for “${esc(q)}” yet. Try words like <em>merge</em>, <em>smaller</em>, <em>rotate</em> or <em>photos to pdf</em>.</div>`;
  html+=extra.map(x=>`<a class="result" role="option" aria-selected="false" href="${esc(x.href)}"><span class="badge"></span><span class="label">${esc(x.label)}</span><span class="meta">${esc(x.meta||'')}</span></a>`).join('');
  list.innerHTML=html;
  input.setAttribute('aria-activedescendant',results.length?`${idPrefix}-${index}`:'');
  list.dispatchEvent(new CustomEvent('palette:render',{detail:{results,query:q}}));
 }
 function highlight(){
  list.querySelectorAll('[data-index]').forEach(a=>{const on=+a.dataset.index===index;a.setAttribute('aria-selected',on);a.querySelector('.badge').textContent=on?'↵':results[+a.dataset.index].key;if(on)a.scrollIntoView({block:'nearest'});});
  input.setAttribute('aria-activedescendant',results.length?`${idPrefix}-${index}`:'');
 }
 function pick(i,event){
  const r=results[i];if(!r)return;
  if(onPick&&onPick(r,event)!==false){event?.preventDefault();return;}
  if(event?.type==='keydown')location.href=toolHref(r,base);
 }
 input.addEventListener('input',()=>{index=0;render();});
 input.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'&&results.length){e.preventDefault();index=(index+1)%results.length;highlight();}
  else if(e.key==='ArrowUp'&&results.length){e.preventDefault();index=(index-1+results.length)%results.length;highlight();}
  else if(e.key==='Enter'){e.preventDefault();pick(index,e);}
  else if(e.key==='Escape'&&input.value){e.preventDefault();e.stopPropagation();input.value='';index=0;render();}
 });
 list.addEventListener('click',e=>{const a=e.target.closest('[data-index]');if(a)pick(+a.dataset.index,e);});
 list.addEventListener('mousemove',e=>{const a=e.target.closest('[data-index]');if(a&&+a.dataset.index!==index){index=+a.dataset.index;highlight();}});
 render();
 return {render,get results(){return results;},set(value){input.value=value;index=0;render();}};
}

export {TOOL_INDEX,matchTools,toolHref};
