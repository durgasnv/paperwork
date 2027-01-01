/** Where the image sits on a visible page, in points from the bottom left. The preview and the export both use this. */
export function imageBox(w,h,image,percent,position){
 const margin=Math.min(24,w/10,h/10),scale=Math.min(w*percent/100/image.width,(w-2*margin)/image.width,(h-2*margin)/image.height);
 const width=image.width*scale,height=image.height*scale;
 return {width,height,
  x:position.endsWith('left')?margin:position.endsWith('right')?w-margin-width:(w-width)/2,
  y:position.startsWith('top')?h-margin-height:position.startsWith('bottom')?margin:(h-height)/2};
}

const MAX_FILE=20*1024*1024,MAX_SIDE=2000;
/**
 * Get a chosen picture ready to stamp. JPGs are redrawn because phones store them sideways with a "turn me" note
 * that PDFs ignore; anything over 2000 px is scaled down so every page does not carry a full-size photo.
 */
export async function readWatermarkImage(file){
 if(!/\.(png|jpe?g)$/i.test(file.name))throw new Error('Choose a PNG or JPG watermark image.');
 if(file.size>MAX_FILE)throw new Error('Watermark images must be 20 MB or smaller.');
 const original=URL.createObjectURL(file),picture=new Image();picture.src=original;
 try{await picture.decode();}catch{URL.revokeObjectURL(original);throw new Error('Could not read this image. Choose a valid PNG or JPG.');}
 const type=/\.png$/i.test(file.name)?'png':'jpg',shrink=Math.min(1,MAX_SIDE/Math.max(picture.naturalWidth,picture.naturalHeight));
 let blob=file,width=picture.naturalWidth,height=picture.naturalHeight;
 if(type==='jpg'||shrink<1){
  width=Math.max(1,Math.round(width*shrink));height=Math.max(1,Math.round(height*shrink));
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').drawImage(picture,0,0,width,height);
  blob=await new Promise(done=>canvas.toBlob(done,type==='png'?'image/png':'image/jpeg',.92));canvas.width=canvas.height=0;
  if(!blob){URL.revokeObjectURL(original);throw new Error('Could not read this image. Choose a valid PNG or JPG.');}
 }
 URL.revokeObjectURL(original);
 return {name:file.name,type,width,height,bytes:new Uint8Array(await blob.arrayBuffer()),url:URL.createObjectURL(blob)};
}

export async function watermarkImage(PDFLib,bytes,options){
 const {PDFDocument,degrees}=PDFLib,doc=await PDFDocument.load(bytes);
 if(!options.imageBytes?.length)throw new Error('Choose a PNG or JPG watermark image.');
 if(options.imageBytes.length>MAX_FILE)throw new Error('Watermark images must be 20 MB or smaller.');
 const opacity=Number(options.opacity),percent=Number(options.widthPercent);
 if(!Number.isFinite(opacity)||opacity<.05||opacity>1)throw new Error('Opacity must be between 5% and 100%.');
 if(!Number.isFinite(percent)||percent<5||percent>80)throw new Error('Image width must be between 5% and 80%.');
 const positions=['top-left','top-center','top-right','middle-left','center','middle-right','bottom-left','bottom-center','bottom-right'];
 if(!positions.includes(options.position))throw new Error('Choose a valid watermark position.');
 let image;try{image=options.imageType==='png'?await doc.embedPng(options.imageBytes):await doc.embedJpg(options.imageBytes);}catch{throw new Error('Could not read this image. Choose a valid PNG or JPG.');}
 for(const page of doc.getPages()){
  const box=page.getCropBox(),angle=((page.getRotation().angle%360)+360)%360,turned=angle===90||angle===270;
  const w=turned?box.height:box.width,h=turned?box.width:box.height;
  const {width,height,x:u,y:v}=imageBox(w,h,image,percent,options.position);
  const point=angle===90?{x:box.x+box.width-v,y:box.y+u}:angle===180?{x:box.x+box.width-u,y:box.y+box.height-v}:angle===270?{x:box.x+v,y:box.y+box.height-u}:{x:box.x+u,y:box.y+v};
  page.drawImage(image,{...point,width,height,rotate:degrees(angle),opacity});
 }
 return doc.save();
}
