// Landing page movement, built on GSAP. Each piece shows something the product does:
// the pile acts out the tool you asked for, and scrolling straightens what is crooked.
// Without GSAP, or with motion off, every page and slip still sits in its end position.
import {motionOn,onMotionChange} from './motion-pref.js';

const gsap=window.gsap,{ScrollTrigger,SplitText,Draggable}=window;
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];

const pile=$('[data-pile]'),pages=$$('[data-pile] .page');
const row=list=>list.map(([x,y,r=0,s=1,o=1])=>({xPercent:x,yPercent:y,rotation:r,scale:s,opacity:o}));
const GRID=[[-90,-48],[0,-48],[90,-48],[-90,48],[0,48]];
const SPOTS={
 mess:row([[-8,6,4],[-72,-44,-13],[58,-46,9],[70,46,-17],[-66,52,12]]),
 stack:row([0,1,2,3,4].map(i=>[(i-2)*5,(i-2)*4,0,1.3])),
 shrink:row([0,1,2,3,4].map(i=>[(i-2)*5,(i-2)*4,0,.55])),
 grid:row(GRID.map(([x,y])=>[x,y,0,.86])),
 split:row([[-66,0,0,.9],[-58,7,0,.9],[56,0,0,.9],[64,7,0,.9],[72,14,0,.9]]),
 nup:row([[-40,-40,0,.78],[40,-40,0,.78],[-40,40,0,.78],[40,40,0,.78],[0,0,0,.5,0]]),
 fan:row([0,1,2,3,4].map(i=>[(i-2)*30,(i-2)**2*3,(i-2)*7]))
};
const BASE={turn:'grid',remove:'grid',extract:'grid'};

let current='mess',picked=new Set(),running;
function spots(name){
 const list=SPOTS[BASE[name]||name].map(spot=>({...spot,x:0,y:0}));
 if(name==='remove')for(const n of picked)Object.assign(list[n-1],{yPercent:list[n-1].yPercent+130,rotation:28,opacity:0});
 if(name==='extract'&&picked.size)list.forEach((spot,i)=>{if(!picked.has(i+1))spot.opacity=.2;});
 return list;
}

/** Lay the pile out for a tool. `set` is the page numbers the request named. */
export function act(name,set=new Set()){
 const key=[...set].join();
 if(name===current&&key===[...picked].join())return;
 current=name;picked=set;pile.dataset.act=name;
 if(!gsap)return;
 running?.kill();
 const end=spots(name);
 if(!motionOn()){pages.forEach((page,i)=>gsap.set(page,end[i]));return;}
 const t=running=gsap.timeline({defaults:{duration:.55,ease:'power3.out'}});
 if(name==='stack'){
  // Gathered loosely first, then knocked square on the desk.
  pages.forEach((page,i)=>t.to(page,{...end[i],rotation:[5,-7,4,-5,8][i],yPercent:end[i].yPercent-10},i*.04));
  t.to(pages,{rotation:0,duration:.22,ease:'power2.in'},.55).to(pages,{yPercent:i=>end[i].yPercent,duration:.16,ease:'power2.in'},.62);
 }else if(name==='remove'&&set.size){
  const home=SPOTS.grid;
  pages.forEach((page,i)=>t.to(page,{...home[i],x:0,y:0},i*.04));
  pages.forEach((page,i)=>{if(set.has(i+1))t.to(page,{...end[i],duration:.5,ease:'power2.in'},.75+i*.05);});
 }else if(name==='turn'){
  // They land upside down, then each one turns the right way up.
  pages.forEach((page,i)=>t.to(page,{...end[i],rotation:180},i*.04));
  t.to(pages,{rotation:360,duration:.5,ease:'power2.inOut',stagger:.07},.65).set(pages,{rotation:0});
 }else pages.forEach((page,i)=>t.to(page,end[i],i*.04));
}

let context;
function start(){
 context=gsap.context(()=>{
  // The headline starts knocked about and is put straight, once.
  const split=SplitText.create('[data-hero] h1',{type:'words,chars',aria:'auto'});
  gsap.from(split.chars,{y:i=>[10,-14,6,-8,12][i%5],rotation:i=>[-7,5,-4,8,-5][i%5],duration:.9,ease:'power3.out',stagger:.012,onComplete:()=>split.revert()});

  // Scrolling tidies: slips line up, tilted sheets come square. Nothing is pinned and nothing hides.
  const scrub=(trigger,start,end)=>({trigger,start,end,scrub:.4,invalidateOnRefresh:true});
  const slips=$$('.slips li'),wide=matchMedia('(min-width: 60.01rem)');
  gsap.to(slips,{rotation:0,x:(i,el)=>(wide.matches?slips[0].offsetLeft+el.parentElement.offsetWidth-el.offsetWidth-el.offsetLeft:slips[0].offsetLeft-el.offsetLeft),ease:'none',stagger:.05,scrollTrigger:scrub('.tidy-row','top 62%','top 18%')});
  gsap.fromTo('.shot',{rotation:-3},{rotation:0,ease:'none',scrollTrigger:scrub('.shot','top 90%','top 25%')});
  gsap.fromTo('.close-sheet',{rotation:-3.5},{rotation:0,ease:'none',scrollTrigger:scrub('.close-sheet','top 95%','top 45%')});
 });
}
function stop(){context?.revert();context=null;running?.progress(1);}

if(gsap){
 gsap.registerPlugin(ScrollTrigger,SplitText,Draggable);
 pile.classList.add('is-live');
 pages.forEach((page,i)=>gsap.set(page,spots('mess')[i]));
 // With a mouse the pages can be picked up and moved. Touch keeps scrolling the page instead.
 if(matchMedia('(hover: hover) and (pointer: fine)').matches)Draggable.create(pages,{type:'x,y',bounds:'[data-hero]',cursor:'grab',activeCursor:'grabbing'});
 if(motionOn())document.fonts.ready.then(()=>{if(motionOn()&&!context)start();});
 onMotionChange(on=>{if(on)start();else stop();});
}
