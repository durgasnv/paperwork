import {createPalette,TOOL_INDEX} from './palette.js';
import {motionOn} from './motion-pref.js';
import {hangArt} from './art.js';
import {flapTiles,flapTo} from './flap.js';
import {leaveFiles,clearFiles,toolFor} from './handoff.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
hangArt();

/* ── Job board: every tool, by its ten-letter board name ── */
const JOBS=[
 ['merge','Merge','Several PDFs','One PDF'],
 ['split','Split','One PDF','The pages you pick'],
 ['compress','Compress','A heavy PDF','A lighter one'],
 ['sign','Sign','PDF and a signature','A signed PDF'],
 ['crop','Crop','A roomy PDF','A trimmed one'],
 ['redact','Redact','A PDF with secrets','One without'],
 ['images','From JPG','JPGs and PNGs','One PDF'],
 ['totext','To text','One PDF','A text file'],
 ['organize','Organize','Pages out of order','Pages in order'],
 ['extract','Extract','One PDF','A few of its pages'],
 ['remove','Remove','One PDF','The same, minus pages'],
 ['rotate','Rotate','Sideways pages','Upright pages'],
 ['forms','Fill form','A blank form','A filled one'],
 ['addtext','Add text','One PDF','One with your words'],
 ['numbers','Numbers','Unnumbered pages','Numbered pages'],
 ['headers','Headers','Bare pages','Titled pages'],
 ['watermark','Watermark','One PDF','One with your mark'],
 ['sheets','N per page','Many pages','Fewer sheets'],
 ['resize','Resize','Mixed page sizes','One page size'],
 ['jpg','To JPG','One PDF','A picture per page'],
 ['grayscale','Grayscale','Color pages','Gray pages'],
 ['metadata','Properties','PDF with old details','PDF with yours']
];
const FIRST=8,toolInfo=id=>TOOL_INDEX.find(t=>t.id===id);
$('#job-rows').innerHTML=JOBS.map(([id,name,goesIn,comesOut],i)=>`<tr${i>=FIRST?' hidden':''}><td><button class="flap" type="button" data-job="${id}" aria-pressed="false" aria-label="${toolInfo(id).name}">${flapTiles(name)}</button></td><td class="feed">${goesIn}</td><td>${comesOut}</td></tr>`).join('');

const ticketPick=$('[data-ticket-pick]');
function pick(id){
 const [,name,goesIn,comesOut]=JOBS.find(job=>job[0]===id),info=toolInfo(id);
 for(const button of $$('[data-job]'))button.setAttribute('aria-pressed',button.dataset.job===id);
 flapTo($('[data-ticket-name]'),name);
 $('[data-ticket-title]').textContent=info.name;$('[data-ticket-desc]').textContent=info.desc;
 $('[data-ticket-in]').textContent=goesIn;$('[data-ticket-out]').textContent=comesOut;
 ticketPick.dataset.tool=id;
 ticketPick.accept=id==='images'?'image/png,image/jpeg':'application/pdf';
 ticketPick.multiple=['merge','images','compress'].includes(id);
}
$('#job-rows').addEventListener('click',event=>{
 const button=event.target.closest('[data-job]');if(!button)return;
 pick(button.dataset.job);
 // On small screens the ticket sits under the board, so bring it into view.
 const ticket=$('#ticket'),box=ticket.getBoundingClientRect();
 if(box.top>innerHeight*.8||box.bottom<0)ticket.scrollIntoView({block:'center',behavior:motionOn()?'smooth':'auto'});
});
pick('merge');

$('[data-all-jobs]').addEventListener('click',event=>{
 const open=event.target.getAttribute('aria-expanded')!=='true';
 $$('#job-rows tr').forEach((row,i)=>{row.hidden=!open&&i>=FIRST;});
 event.target.setAttribute('aria-expanded',open);event.target.textContent=open?'Show fewer jobs':`See all ${JOBS.length} jobs`;
});

/* ── Files chosen or dropped here go straight into the app ── */
const LIMIT=50*1024*1024;
async function send(files,tool,errorBox){
 errorBox.textContent='';
 const list=[...files];if(!list.length)return;
 if(!list.every(f=>/\.(pdf|png|jpe?g)$/i.test(f.name))){errorBox.textContent='Paperwork takes PDF, JPG and PNG files.';return;}
 if(list.some(f=>f.size>LIMIT)){errorBox.textContent='That one is too big. Files can be up to 50 MB each.';return;}
 const id=tool||toolFor(list);let waiting=true;
 // If this browser blocks storage, the tool still opens and asks for the file there.
 try{await leaveFiles(list);}catch{waiting=false;}
 location.href=`app.html?tool=${id}${waiting?'&files=waiting':''}`;
}
for(const input of $$('[data-pick]'))input.addEventListener('change',async()=>{
 await send(input.files,input.dataset.tool,input.closest('section').querySelector('[data-pick-error]'));input.value='';
});
clearFiles().catch(()=>{});

const drop=$('[data-drop]');let depth=0;
const hasFiles=event=>[...(event.dataTransfer?.types||[])].includes('Files');
addEventListener('dragenter',event=>{if(hasFiles(event)){depth++;drop.hidden=false;}});
addEventListener('dragleave',()=>{if(--depth<=0){depth=0;drop.hidden=true;}});
addEventListener('dragover',event=>event.preventDefault());
addEventListener('drop',event=>{
 event.preventDefault();depth=0;drop.hidden=true;
 const errorBox=$('.hero [data-pick-error]');
 send(event.dataTransfer?.files||[],null,errorBox).then(()=>{if(errorBox.textContent)errorBox.scrollIntoView({block:'center'});});
});

/* ── Plain-language search ── */
const ask=$('#ask'),answers=$('#ask-results');
const showAnswers=on=>{answers.hidden=!on;ask.setAttribute('aria-expanded',on);};
createPalette({input:ask,list:answers,limit:3});
ask.addEventListener('input',()=>showAnswers(!!ask.value.trim()));
ask.addEventListener('focus',()=>showAnswers(!!ask.value.trim()));
ask.addEventListener('keydown',event=>{if(event.key==='Escape')showAnswers(false);});
document.addEventListener('pointerdown',event=>{if(!$('#command').contains(event.target))showAnswers(false);});
$('#command').addEventListener('focusout',event=>{if(event.relatedTarget&&!$('#command').contains(event.relatedTarget))showAnswers(false);});
document.addEventListener('keydown',event=>{
 const typing=['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName);
 if(((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k')||(event.key==='/'&&!typing)){
  event.preventDefault();$('#command').scrollIntoView({behavior:motionOn()?'smooth':'auto',block:'center'});ask.focus({preventScroll:true});
 }
});

/* ── The press: a demonstration run ── */
$('[data-lever]').addEventListener('click',()=>{
 const floor=$('.press-floor');floor.classList.remove('is-printing');floor.getBoundingClientRect();floor.classList.add('is-printing');
});
