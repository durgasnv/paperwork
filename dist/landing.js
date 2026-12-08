import {createPalette,TOOL_INDEX,toolHref} from './palette.js';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const SHEETS=14;

/* ── Toolbox grid ─────────────────────────────── */
$('[data-tool-grid]').innerHTML=TOOL_INDEX.map(t=>`<a class="tool" data-tool href="${toolHref(t)}"><div class="tool-top"><span>${t.group}</span><span class="key">${t.key}</span></div><div class="tool-body"><strong>${t.name}</strong><span>${t.desc}</span></div></a>`).join('');

/* ── Command palette ──────────────────────────── */
const input=$('#ask'),ghost=$('[data-ghost]');
const demos=[
 {label:'merge invoices',q:'merge my invoices into one'},
 {label:'compress under 2 MB',q:'make this smaller than 2 MB'},
 {label:'rotate upside-down pages',q:'turn these pages the right way up'},
 {label:'photos to pdf',q:'put these photos in a pdf'},
 {label:'delete pages 3 and 5',q:'delete pages 3 and 5'}
];
const idle=['merge','compress','organize'].map(id=>({...TOOL_INDEX.find(t=>t.id===id),params:{},hint:''}));
const palette=createPalette({input,list:$('#ask-results'),limit:4,idle,extra:[{label:'Browse the full toolbox',meta:`${TOOL_INDEX.length} tools`,href:'#tools'}]});

// Idle demo: type example requests into a ghost layer until the visitor takes over.
let demo={i:0,n:0,on:!reduced},timer;
function showDemo(){
 const d=demos[demo.i];ghost.textContent=d.q.slice(0,demo.n);
 // Render through the real palette so the demo shows genuine matches.
 if(demo.n===d.q.length){input.value=d.q;palette.render();input.value='';}
 else if(demo.n===1)$('#ask-results').innerHTML='<div class="palette-empty">Finding the right tool…</div>';
}
function tick(){
 if(!demo.on)return;
 const full=demos[demo.i].q.length;
 if(demo.n<full+26)demo.n++;else{demo.i=(demo.i+1)%demos.length;demo.n=0;}
 showDemo();
}
function stopDemo(){if(!demo.on)return;demo.on=false;clearInterval(timer);ghost.textContent='';if(!input.value)palette.render();}
if(demo.on)timer=setInterval(tick,65);else input.placeholder='Try “make this smaller than 2 MB”';
input.addEventListener('focus',()=>{stopDemo();input.placeholder='Describe what you need…';});
input.addEventListener('pointerdown',stopDemo);

$('[data-chips]').innerHTML=demos.map((d,i)=>`<button type="button" data-chip="${i}">${d.label}</button>`).join('');
$('[data-chips]').addEventListener('click',e=>{
 const b=e.target.closest('[data-chip]');if(!b)return;
 stopDemo();palette.set(demos[+b.dataset.chip].q);input.focus();
});

document.addEventListener('keydown',e=>{
 const typing=['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName);
 if(((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k')||(e.key==='/'&&!typing)){
  e.preventDefault();$('#command').scrollIntoView({behavior:reduced?'auto':'smooth',block:'center'});input.focus({preventScroll:true});
 }
});

/* ── Motion (GSAP, optional) ──────────────────── */
let progress=0;
const mergeLabel=$('[data-merge-label]'),mergeBar=$('[data-merge-bar]');
function onProgress(p){
 progress=p;mergeBar.style.transform=`scaleX(${p})`;
 mergeLabel.textContent=p>0.9?'1 tidy PDF ✓':`${Math.max(2,Math.round(SHEETS*(1-p)))} loose files`;
 const b=$('[data-head-b]');b.setAttribute('aria-hidden',p<0.6);b.querySelector('a').tabIndex=p<0.6?-1:0;
}
function initMotion(){
 const gsap=window.gsap,ST=window.ScrollTrigger;
 if(!gsap||!ST||reduced){$('[data-bytes]').textContent='0';return;}
 gsap.registerPlugin(ST);
 gsap.from('[data-line]',{yPercent:110,duration:1.2,ease:'expo.out',stagger:0.1,delay:0.1});
 gsap.from('[data-hero-sub]',{y:20,opacity:0,duration:1,ease:'power3.out',delay:0.5});
 ST.create({trigger:'[data-hero]',start:'top top',end:'bottom bottom',scrub:true,onUpdate:s=>onProgress(s.progress)});
 gsap.timeline({scrollTrigger:{trigger:'[data-hero]',start:'top top',end:'bottom bottom',scrub:true}})
  .to('[data-head-a]',{opacity:0,y:-40,duration:0.2},0.45)
  .fromTo('[data-head-b]',{opacity:0,y:40},{opacity:1,y:0,duration:0.2},0.62)
  .to({},{duration:0.18});
 gsap.from('[data-palette]',{y:80,scale:0.94,opacity:0,duration:1.2,ease:'expo.out',scrollTrigger:{trigger:'[data-palette]',start:'top 85%'}});
 gsap.utils.toArray('[data-reveal]').forEach(el=>gsap.from(el,{y:32,opacity:0,duration:1,ease:'power3.out',scrollTrigger:{trigger:el,start:'top 88%'}}));
 gsap.from('[data-tool]',{opacity:0,y:24,duration:0.7,ease:'power3.out',stagger:{each:0.04,grid:'auto'},scrollTrigger:{trigger:'#tools',start:'top 60%'}});
 gsap.from('[data-log]',{opacity:0,x:-12,duration:0.4,stagger:0.25,ease:'power2.out',scrollTrigger:{trigger:'#privacy',start:'top 55%'}});
 const bytes=$('[data-bytes]'),o={v:3284112};bytes.textContent=o.v.toLocaleString();
 gsap.to(o,{v:0,duration:2.2,delay:1.2,ease:'power4.inOut',onUpdate:()=>{bytes.textContent=Math.round(o.v).toLocaleString();},scrollTrigger:{trigger:'#privacy',start:'top 55%'}});
 gsap.from('[data-wordmark]',{yPercent:50,opacity:0,duration:1.4,ease:'expo.out',scrollTrigger:{trigger:'[data-wordmark]',start:'top 98%'}});
 if(matchMedia('(hover:hover)').matches)$$('[data-magnetic]').forEach(el=>{
  const xTo=gsap.quickTo(el,'x',{duration:0.5,ease:'power3'}),yTo=gsap.quickTo(el,'y',{duration:0.5,ease:'power3'});
  el.addEventListener('mousemove',e=>{const r=el.getBoundingClientRect();xTo((e.clientX-r.left-r.width/2)*0.25);yTo((e.clientY-r.top-r.height/2)*0.35);});
  el.addEventListener('mouseleave',()=>{xTo(0);yTo(0);});
 });
 setTimeout(()=>ST.refresh(),400);
}
if(document.readyState==='complete')initMotion();else addEventListener('load',initMotion,{once:true});
// Without GSAP (blocked CDN), keep the merge meter tied to scroll anyway.
addEventListener('scroll',()=>{if(window.ScrollTrigger&&!reduced)return;const h=$('[data-hero]'),r=h.getBoundingClientRect(),span=h.offsetHeight-innerHeight;if(span>0)onProgress(Math.min(1,Math.max(0,-r.top/span)));},{passive:true});

/* ── 3D desk (three.js, optional) ─────────────── */
async function initDesk(){
 const host=$('[data-canvas]');
 if(!host||reduced)return;
 const THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 host.appendChild(renderer.domElement);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,0.1,100);
 camera.position.set(0,0,14);
 scene.add(new THREE.AmbientLight(0xffffff,0.55));
 const lamp=new THREE.DirectionalLight(0xfff1dc,2.6);
 lamp.position.set(-4,6,10);lamp.castShadow=true;lamp.shadow.mapSize.set(2048,2048);lamp.shadow.radius=6;
 Object.assign(lamp.shadow.camera,{left:-12,right:12,top:9,bottom:-9,near:1,far:30});
 scene.add(lamp);
 const desk=new THREE.Mesh(new THREE.PlaneGeometry(60,40),new THREE.ShadowMaterial({opacity:0.55}));
 desk.position.z=-0.3;desk.receiveShadow=true;scene.add(desk);
 const group=new THREE.Group();scene.add(group);
 let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const names=['invoice_03.pdf','receipt.png','lease_final_v2.pdf','scan_0042.jpg','tax_2026.pdf','contract.pdf','notes.pdf','menu.png','invoice_04.pdf','boarding.pdf','cv_new.pdf','payslip.pdf','report_q3.pdf','form_b.pdf'];
 const tex=(i,kind)=>{
  const c=document.createElement('canvas');c.width=512;c.height=724;const g=c.getContext('2d');
  if(kind==='note'){
   g.fillStyle='#e8cf4a';g.fillRect(0,0,512,724);g.fillStyle='#1d1a14';g.font='600 46px Geist, sans-serif';
   ['To do:','☐ merge these','☐ shrink the scan','☐ sign up for','    nothing'].forEach((l,k)=>g.fillText(l,44,110+k*72));
  }else{
   g.fillStyle=kind==='final'?'#c6e45c':'#f3f1ea';g.fillRect(0,0,512,724);
   g.fillStyle='#16140f';g.fillRect(48,56,140+rnd()*160,24);
   g.fillStyle=kind==='final'?'rgba(14,15,13,.45)':'#d3cfc4';
   let y=116;
   if(kind!=='final'&&rnd()>0.55){g.fillStyle='#e2ded3';g.fillRect(48,y,416,180);y+=210;g.fillStyle='#d3cfc4';}
   while(y<620){g.fillRect(48,y,190+rnd()*226,9);y+=24;if(rnd()>0.85)y+=22;}
   g.fillStyle='#16140f';g.font='500 22px JetBrains Mono, monospace';
   g.fillText(kind==='final'?`merged.pdf  ·  ${SHEETS} pages`:names[i%names.length],48,682);
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;
 };
 const sheets=[];
 for(let i=0;i<SHEETS;i++){
  const kind=i===SHEETS-1?'final':i===2?'note':'page';
  const W=kind==='note'?1.5:1.7,H=kind==='note'?1.5*1.414*0.75:2.4;
  const geo=new THREE.PlaneGeometry(W,H,16,16),base=Float32Array.from(geo.attributes.position.array);
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:tex(i,kind),side:THREE.DoubleSide,roughness:0.92}));
  mesh.castShadow=true;mesh.userData.i=i;group.add(mesh);
  const fin=kind==='final';
  sheets.push({mesh,base,kind,phase:rnd()*6,lift:0,bend:(rnd()-0.5)*0.12,
   sPos:new THREE.Vector3(fin?9:1.3+rnd()*6,fin?-6:(rnd()-0.5)*6.4,0.05+i*0.03),
   sRot:new THREE.Euler((rnd()-0.5)*0.18,(rnd()-0.5)*0.18,(rnd()-0.5)*1.3),
   tPos:new THREE.Vector3(3.3,-0.1,0.05+i*0.022),
   tRot:new THREE.Euler(0,0,fin?-0.04:(rnd()-0.5)*0.08)});
 }
 const resize=()=>{
  const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  const layout=w/h>1.1?{x:0,y:0,s:1}:{x:-3.3,y:-1.4,s:0.62};
  group.position.set(layout.x*layout.s,layout.y,0);group.scale.setScalar(layout.s);
 };
 resize();new ResizeObserver(resize).observe(host);
 const ray=new THREE.Raycaster(),ndc=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),-1.2),hit=new THREE.Vector3();
 let drag=null;const mouse={x:0,y:0},sm={x:0,y:0};
 const setNdc=e=>{const r=host.getBoundingClientRect();ndc.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(ndc,camera);};
 const pick=()=>{const hits=ray.intersectObjects(sheets.map(s=>s.mesh));return hits.length?sheets[hits[0].object.userData.i]:null;};
 const canDrag=()=>progress<0.04;
 const toLocal=()=>{ray.ray.intersectPlane(plane,hit);return group.worldToLocal(hit.clone());};
 host.addEventListener('pointerdown',e=>{
  if(!canDrag())return;setNdc(e);const s=pick();if(!s||s.kind==='final')return;
  const l=toLocal();drag={s,ox:s.sPos.x-l.x,oy:s.sPos.y-l.y,vx:0,px:l.x};
  host.setPointerCapture(e.pointerId);host.style.cursor='grabbing';e.preventDefault();
 });
 addEventListener('pointermove',e=>{
  mouse.x=e.clientX/innerWidth-0.5;mouse.y=e.clientY/innerHeight-0.5;setNdc(e);
  if(drag){const l=toLocal();drag.vx=l.x-drag.px;drag.px=l.x;drag.s.sPos.x=l.x+drag.ox;drag.s.sPos.y=l.y+drag.oy;drag.s.sRot.z+=drag.vx*-0.08;return;}
  if(e.target===renderer.domElement){const s=canDrag()&&pick();host.style.cursor=s&&s.kind!=='final'?'grab':'';}
 });
 addEventListener('pointerup',()=>{
  if(!drag)return;
  drag.s.sPos.z=Math.max(...sheets.filter(s=>s.kind!=='final').map(s=>s.sPos.z))+0.03;drag=null;host.style.cursor='grab';
 });
 const ease=t=>t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
 const qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),clock=new THREE.Clock();
 let visible=true;new IntersectionObserver(([e])=>{visible=e.isIntersecting;}).observe(host);
 const frame=()=>{
  requestAnimationFrame(frame);
  if(!visible||document.hidden)return;
  const t=clock.getElapsedTime(),P=progress;
  sm.x+=(mouse.x-sm.x)*0.04;sm.y+=(mouse.y-sm.y)*0.04;
  camera.position.x=sm.x*0.8;camera.position.y=-sm.y*0.5;camera.lookAt(0,0,0);
  sheets.forEach((s,i)=>{
   const k=s.kind==='final'?ease(Math.min(1,Math.max(0,(P-0.55)/0.35))):ease(Math.min(1,Math.max(0,P*1.4-(i/SHEETS)*0.4)));
   const idle=1-k,dragging=drag&&drag.s===s,m=s.mesh;
   s.lift+=((dragging?1:0)-s.lift)*0.18;
   m.position.copy(s.sPos).lerp(s.tPos,k);
   m.position.z+=s.lift*0.9+Math.sin(t*0.9+s.phase)*0.015*idle+Math.sin(k*Math.PI)*1.2;
   qa.setFromEuler(s.sRot);qb.setFromEuler(s.tRot);m.quaternion.copy(qa).slerp(qb,k);
   const pos=m.geometry.attributes.position,b=s.base,bend=(s.bend+s.lift*0.18)*idle+Math.sin(k*Math.PI)*0.12;
   for(let j=0;j<pos.count;j++){const x=b[j*3];pos.array[j*3+2]=bend*x*x;}
   pos.needsUpdate=true;m.geometry.computeVertexNormals();
  });
  renderer.render(scene,camera);
 };
 frame();
}
initDesk().catch(e=>console.warn('3D desk unavailable',e));
