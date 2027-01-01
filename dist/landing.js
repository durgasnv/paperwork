import {createPalette,TOOL_INDEX,toolHref} from './palette.js';
import {motionOn,onMotionChange} from './motion-pref.js';
import {act} from './landing-motion.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];

/* ── Tool index: the app's four families, each on its own colour of paper ── */
const FAMILIES=[
 ['Organize','blue',['merge','split','extract','remove','organize','sheets','resize']],
 ['Optimize','yellow',['compress','metadata']],
 ['Convert','pink',['images','jpg','totext','grayscale']],
 ['Edit','green',['watermark','numbers','rotate','sign','forms','crop','redact','addtext','headers']]
];
const toolLink=t=>`<a class="tool" data-tool href="${toolHref(t)}"><strong>${t.name}</strong><span class="desc">${t.desc}</span><span class="key" aria-hidden="true">${t.key}</span></a>`;
$('[data-tool-grid]').insertAdjacentHTML('beforeend',FAMILIES.map(([name,colour,ids])=>`<section class="family family--${colour}"><h3>${name}</h3>${ids.map(id=>toolLink(TOOL_INDEX.find(t=>t.id===id))).join('')}</section>`).join(''));

/* ── Command palette ──────────────────────────── */
const input=$('#ask'),ghost=$('[data-ghost]');
const demos=[
 {label:'merge invoices',q:'merge my invoices into one'},
 {label:'compress under 2 MB',q:'make this smaller than 2 MB'},
 {label:'rotate upside-down pages',q:'turn these pages the right way up'},
 {label:'photos to pdf',q:'put these photos in a pdf'},
 {label:'delete pages 3 and 5',q:'delete pages 3 and 5'}
];

/* The pile of pages beside the box acts out whichever tool comes top. */
const ACTS={merge:'stack',images:'stack',compress:'shrink',remove:'remove',extract:'extract',split:'split',rotate:'turn',organize:'grid',jpg:'grid',sheets:'nup'};
function pageSet(spec=''){
 const set=new Set();
 for(const part of String(spec).split(',')){
  const [from,to=from]=part.split('-').map(Number);
  for(let n=from;n<=Math.min(to,5);n++)set.add(n);
 }
 return set;
}
$('#ask-results').addEventListener('palette:render',e=>{
 const {results,query}=e.detail,top=query?results[0]:null;
 act(top?ACTS[top.id]||'fan':'mess',pageSet(top?.params?.pages));
});

const idle=['merge','compress','organize'].map(id=>({...TOOL_INDEX.find(t=>t.id===id),params:{},hint:''}));
const palette=createPalette({input,list:$('#ask-results'),limit:3,idle,extra:[{label:'Browse the full toolbox',meta:`${TOOL_INDEX.length} tools`,href:'#tools'}]});

// One demo, typed once into a ghost layer. The pile follows along, then the desk goes back to a mess.
const demo={q:demos[4].q,n:0,on:motionOn()};let timer;
function tick(){
 demo.n++;ghost.textContent=demo.q.slice(0,demo.n);
 if(demo.n<demo.q.length)return;
 clearInterval(timer);input.value=demo.q;palette.render();input.value='';timer=setTimeout(stopDemo,2600);
}
function stopDemo(){clearTimeout(timer);clearInterval(timer);const was=demo.on;demo.on=false;ghost.textContent='';input.placeholder='Describe what you need…';if(was&&!input.value)palette.render();}
if(demo.on)timer=setTimeout(()=>{timer=setInterval(tick,65);},600);else input.placeholder='Try “make this smaller than 2 MB”';
onMotionChange(on=>{if(!on)stopDemo();});
input.addEventListener('focus',stopDemo);
input.addEventListener('pointerdown',stopDemo);

$('[data-chips]').innerHTML=demos.map((d,i)=>`<button type="button" data-chip="${i}">${d.label}</button>`).join('');
$('[data-chips]').addEventListener('click',e=>{
 const b=e.target.closest('[data-chip]');if(!b)return;
 stopDemo();palette.set(demos[+b.dataset.chip].q);input.focus();
});

document.addEventListener('keydown',e=>{
 const typing=['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName);
 if(((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k')||(e.key==='/'&&!typing)){
  e.preventDefault();$('#command').scrollIntoView({behavior:motionOn()?'smooth':'auto',block:'center'});input.focus({preventScroll:true});
 }
});

$('[data-bytes]').textContent='0';
