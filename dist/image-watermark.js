export async function watermarkImage(PDFLib,bytes,options){
 const {PDFDocument,degrees}=PDFLib,doc=await PDFDocument.load(bytes);
 if(!options.imageBytes?.length)throw new Error('Choose a PNG or JPG watermark image.');
 if(options.imageBytes.length>5*1024*1024)throw new Error('Watermark images must be 5 MB or smaller.');
 const opacity=Number(options.opacity),percent=Number(options.widthPercent);
 if(!Number.isFinite(opacity)||opacity<.05||opacity>1)throw new Error('Opacity must be between 5% and 100%.');
 if(!Number.isFinite(percent)||percent<5||percent>80)throw new Error('Image width must be between 5% and 80%.');
 const positions=['top-left','top-center','top-right','middle-left','center','middle-right','bottom-left','bottom-center','bottom-right'];
 if(!positions.includes(options.position))throw new Error('Choose a valid watermark position.');
 let image;try{image=options.imageType==='png'?await doc.embedPng(options.imageBytes):await doc.embedJpg(options.imageBytes);}catch{throw new Error('Could not read this image. Choose a valid PNG or JPG.');}
 for(const page of doc.getPages()){
  const box=page.getCropBox(),angle=((page.getRotation().angle%360)+360)%360,turned=angle===90||angle===270;
  const w=turned?box.height:box.width,h=turned?box.width:box.height,margin=Math.min(24,w/10,h/10);
  const scale=Math.min(w*percent/100/image.width,(w-2*margin)/image.width,(h-2*margin)/image.height);
  const width=image.width*scale,height=image.height*scale,position=options.position;
  const u=position.endsWith('left')?margin:position.endsWith('right')?w-margin-width:(w-width)/2;
  const v=position.startsWith('top')?h-margin-height:position.startsWith('bottom')?margin:(h-height)/2;
  const point=angle===90?{x:box.x+box.width-v,y:box.y+u}:angle===180?{x:box.x+box.width-u,y:box.y+box.height-v}:angle===270?{x:box.x+v,y:box.y+box.height-u}:{x:box.x+u,y:box.y+v};
  page.drawImage(image,{...point,width,height,rotate:degrees(angle),opacity});
 }
 return doc.save();
}
