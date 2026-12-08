// Make a signature image three ways: draw it, type it, or upload a picture of it.
// Everything ends as PNG/JPG bytes plus an object URL for the on-page preview.
const SCRIPT='"Segoe Script","Brush Script MT","Snell Roundhand","URW Chancery L",cursive';
const INKS={black:'#111111',blue:'#1d3f9a'};

// Crop a canvas to the ink on it, with a little air around the strokes.
function trimmed(canvas){
 const ctx=canvas.getContext('2d'),{width,height}=canvas,data=ctx.getImageData(0,0,width,height).data;
 let top=height,left=width,right=-1,bottom=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>8){if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;}
 if(right<0)return null;
 const pad=Math.round(Math.max(right-left,bottom-top)*.04)+2,out=document.createElement('canvas');
 out.width=right-left+1+pad*2;out.height=bottom-top+1+pad*2;
 out.getContext('2d').drawImage(canvas,left-pad,top-pad,out.width,out.height,0,0,out.width,out.height);
 return out;
}
const pngBytes=canvas=>new Promise(done=>canvas.toBlob(async blob=>done(new Uint8Array(await blob.arrayBuffer())),'image/png'));

export function createSignPad({onChange}){
 const $=s=>document.querySelector(s);
 let signature=null,url=null,strokes=0,token=0;
 const pad=$('#signPad'),ctx=pad.getContext('2d');
 function setInk(){ctx.strokeStyle=ctx.fillStyle=INKS[$('#signInk').value]||INKS.black;}
 function fitPad(){
  const ratio=Math.min(devicePixelRatio||1,2),box=pad.getBoundingClientRect();if(!box.width)return;
  pad.width=Math.round(box.width*ratio);pad.height=Math.round(box.height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.lineWidth=2.4;ctx.lineCap=ctx.lineJoin='round';setInk();strokes=0;
 }
 async function publish(next){
  const mine=++token;
  if(url)URL.revokeObjectURL(url);url=null;signature=null;
  if(next){const value=await next;if(mine!==token)return;if(value){signature=value;url=URL.createObjectURL(new Blob([value.bytes],{type:value.type==='png'?'image/png':'image/jpeg'}));}}
  onChange(signature&&{url,aspect:signature.aspect});
 }
 async function fromCanvas(canvas){const cut=canvas&&trimmed(canvas);return cut?{bytes:await pngBytes(cut),type:'png',aspect:cut.width/cut.height}:null;}
 function typed(){
  const name=$('#signName').value.trim();if(!name)return null;
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');c.font=`96px ${SCRIPT}`;
  canvas.width=Math.ceil(c.measureText(name).width)+60;canvas.height=170;
  c.font=`96px ${SCRIPT}`;c.fillStyle=INKS[$('#signInk').value]||INKS.black;c.textBaseline='middle';c.fillText(name,30,88);
  return fromCanvas(canvas);
 }
 async function uploaded(){
  const file=$('#signImage').files[0];if(!file)return null;
  if(!/\.(png|jpe?g)$/i.test(file.name))throw new Error('Choose a PNG or JPG picture of your signature.');
  if(file.size>5*1024*1024)throw new Error('Signature images must be 5 MB or smaller.');
  const objectUrl=URL.createObjectURL(file),image=new Image();image.src=objectUrl;
  try{await image.decode();}finally{URL.revokeObjectURL(objectUrl);}
  return {bytes:new Uint8Array(await file.arrayBuffer()),type:/\.png$/i.test(file.name)?'png':'jpg',aspect:image.naturalWidth/image.naturalHeight};
 }
 function refresh(){
  const mode=$('#signMode').value;
  $('#signDraw').hidden=mode!=='draw';$('#signType').hidden=mode!=='type';$('#signUpload').hidden=mode!=='upload';
  if(mode==='draw'){fitPadOnce();publish(strokes?fromCanvas(pad):null);}
  else if(mode==='type')publish(typed());
  else publish(uploaded().catch(error=>{$('#error').textContent=error.message;return null;}));
 }
 let fitted=false;function fitPadOnce(){if(!fitted&&pad.getBoundingClientRect().width){fitPad();fitted=true;}}

 // Drawing: pointer events cover mouse, pen and touch.
 let drawing=false,last=null;
 const point=e=>{const box=pad.getBoundingClientRect();return {x:e.clientX-box.left,y:e.clientY-box.top};};
 pad.addEventListener('pointerdown',e=>{fitPadOnce();drawing=true;pad.setPointerCapture(e.pointerId);last=point(e);ctx.beginPath();ctx.arc(last.x,last.y,ctx.lineWidth/2,0,Math.PI*2);ctx.fill();e.preventDefault();});
 pad.addEventListener('pointermove',e=>{if(!drawing)return;const p=point(e);ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();last=p;});
 const end=()=>{if(!drawing)return;drawing=false;strokes++;publish(fromCanvas(pad));};
 pad.addEventListener('pointerup',end);pad.addEventListener('pointercancel',end);
 $('#signClear').addEventListener('click',()=>{ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,pad.width,pad.height);ctx.restore();strokes=0;publish(null);});
 $('#signInk').addEventListener('change',()=>{setInk();if($('#signMode').value==='draw'&&strokes){
  // Recolour existing strokes in place.
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-in';ctx.fillStyle=INKS[$('#signInk').value];ctx.fillRect(0,0,pad.width,pad.height);ctx.restore();setInk();}
  refresh();});
 $('#signMode').addEventListener('change',refresh);
 $('#signName').addEventListener('input',()=>publish(typed()));
 $('#signImage').addEventListener('change',refresh);
 requestAnimationFrame(fitPadOnce);
 return {
  get signature(){return signature;},
  dispose(){token++;if(url)URL.revokeObjectURL(url);url=null;}
 };
}
