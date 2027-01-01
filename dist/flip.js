// Shows where things went. Measure before a list is rebuilt, then slide each item from its old place
// to its new one, using Motion (the plain-JavaScript build of Framer Motion).
import {motionOn} from './motion-pref.js';

export function flip(container,selector,key){
 const old=new Map();
 if(motionOn()&&window.Motion)for(const item of container.querySelectorAll(selector))old.set(key(item),item.getBoundingClientRect());
 return function play(){
  if(!old.size||old.size>80)return;
  const {animate}=window.Motion;
  for(const item of container.querySelectorAll(selector)){
   const from=old.get(key(item)),to=item.getBoundingClientRect();
   if(!from){animate(item,{opacity:[0,1],scale:[.92,1]},{duration:.22,ease:'easeOut'});continue;}
   const x=from.left-to.left,y=from.top-to.top;
   if(Math.abs(x)+Math.abs(y)>1)animate(item,{x:[x,0],y:[y,0]},{type:'spring',duration:.38,bounce:.12}).then(()=>{item.style.transform='';});
  }
 };
}
