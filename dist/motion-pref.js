// One motion setting for the whole site. It starts from the system's "reduce motion" setting;
// the switch in the header overrides that and is remembered in this browser.
const KEY='paperwork-motion',system=matchMedia('(prefers-reduced-motion: reduce)');
let saved=null;
try{saved=localStorage.getItem(KEY);}catch{/* storage blocked: the system setting still applies */}

export const motionOn=()=>saved?saved==='on':!system.matches;

const listeners=new Set();
export function onMotionChange(listener){listeners.add(listener);}

function sync(){
 const on=motionOn();
 document.documentElement.dataset.motion=on?'on':'off';
 for(const button of document.querySelectorAll('[data-motion-toggle]')){button.hidden=false;button.textContent=`Motion: ${on?'on':'off'}`;}
}
function changed(){sync();for(const listener of listeners)listener(motionOn());}

document.addEventListener('click',event=>{
 if(!event.target.closest?.('[data-motion-toggle]'))return;
 saved=motionOn()?'off':'on';
 try{localStorage.setItem(KEY,saved);}catch{/* lasts for this visit only */}
 changed();
});
system.addEventListener('change',()=>{if(!saved)changed();});
sync();
