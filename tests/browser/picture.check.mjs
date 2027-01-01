// Image watermark: live preview matches the finished PDF, on upright and turned pages, for PNG, JPG and phone photos.
import {launch} from './browser.mjs';
import {PDFDocument,degrees} from 'pdf-lib';
import assert from 'node:assert/strict';
const d=await PDFDocument.create();for(const turn of [0,90]){const p=d.addPage([400,560]);p.drawText('Agreement',{x:50,y:480,size:20});p.setRotation(degrees(turn));}
const file={name:'doc.pdf',mimeType:'application/pdf',buffer:Buffer.from(await d.save())};
const browser=await launch(),shots=process.env.SHOTS;
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const draw=(w,h,type)=>page.evaluate(async([w,h,type])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,w,h);x.fillStyle='#0000ff';x.fillRect(0,0,w/2,h);const b=await new Promise(r=>c.toBlob(r,type));return [...new Uint8Array(await b.arrayBuffer())];},[w,h,type]);
 await page.goto('http://localhost:5173/app.html?tool=watermark');await page.locator('#files').setInputFiles(file);await page.locator('.page-tile canvas').nth(1).waitFor();
 const png=Buffer.from(await draw(300,100,'image/png')),jpg=Buffer.from(await draw(300,100,'image/jpeg'));
 // A phone photo: stored 300x100 with an EXIF note saying "turn 90 degrees", so people see it 100x300.
 const exif=Buffer.from('ffe1002245786966000049492a000800000001001201030001000000060000000000000000','hex').subarray(0,36);exif.writeUInt16BE(34,2);
 const phone=Buffer.concat([jpg.subarray(0,2),exif,jpg.subarray(2)]);

 await page.getByRole('radio',{name:'Image',exact:true}).check();assert.equal(await page.locator('#text').isVisible(),false);
 await page.locator('#watermarkImage').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:png});
 const stamp=page.locator('.page-tile[data-index="0"] .watermark-overlay.is-image');await stamp.waitFor();
 await page.getByLabel('Image width (% of page)').fill('40');await page.getByLabel('Position',{exact:true}).selectOption('bottom-right');await page.getByLabel('Opacity (%)').fill('100');
 if(shots)await page.screenshot({path:`${shots}/picture.png`});
 const seen=i=>page.locator(`.page-tile[data-index="${i}"]`).evaluate(t=>{const c=t.querySelector('canvas').getBoundingClientRect(),o=t.querySelector('.watermark-overlay').getBoundingClientRect();return [(o.left-c.left)/c.width,(o.top-c.top)/c.height,(o.right-c.left)/c.width,(o.bottom-c.top)/c.height];});
 // Find the red and blue block in the finished PDF by drawing it.
 const finished=()=>page.evaluate(async()=>{
  const pdfjs=await import('./vendor/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='./vendor/pdf.worker.mjs';
  const doc=await pdfjs.getDocument({data:await (await fetch(document.querySelector('#sticky-download').href)).arrayBuffer()}).promise,out=[];
  for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n),v=p.getViewport({scale:1}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;const x=c.getContext('2d');await p.render({canvasContext:x,viewport:v}).promise;
   const px=x.getImageData(0,0,c.width,c.height).data;let l=1e9,t=1e9,r=0,b=0;for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++){const k=(y*c.width+i)*4;if(Math.abs(px[k]-px[k+2])>150){l=Math.min(l,i);t=Math.min(t,y);r=Math.max(r,i+1);b=Math.max(b,y+1);}}
   out.push([l/c.width,t/c.height,r/c.width,b/c.height]);}
  return out;});
 const run=async()=>{await page.locator('#run').click();await page.locator('#sticky-download').waitFor();};
 const match=async label=>{const want=[await seen(0),await seen(1)];await run();const got=await finished();got.forEach((box,i)=>box.forEach((v,k)=>assert.ok(Math.abs(v-want[i][k])<.02,`${label}, page ${i+1}: preview ${want[i]} finished ${box}`)));return want;};
 await match('PNG');

 const use=async(name,buffer)=>{await page.locator('#watermarkImage').setInputFiles({name,mimeType:'image/jpeg',buffer});await page.locator('#watermarkImageName',{hasText:name}).waitFor();};
 await use('logo.jpg',jpg);await match('JPG');
 await use('phone.jpg',phone);const box=(await match('Phone photo'))[0];
 assert.ok((box[3]-box[1])*560>(box[2]-box[0])*400,'a phone photo stands upright, as people see it');

 // Text and signatures are placed by the same box, so it must keep the page's shape on wide pages.
 await page.goto('http://localhost:5173/app.html?tool=sign');await page.locator('#files').setInputFiles(file);await page.locator('.page-tile canvas').nth(1).waitFor();await page.waitForTimeout(400);
 for(const [i,ratio] of [[0,400/560],[1,560/400]]){const c=await page.locator('.page-tile canvas').nth(i).boundingBox();assert.ok(Math.abs(c.width/c.height-ratio)<.02,`page ${i+1} box is ${c.width}x${c.height}`);}
 await page.goto('http://localhost:5173/app.html?tool=watermark');await page.locator('#files').setInputFiles(file);await page.locator('.page-tile canvas').nth(1).waitFor();await page.getByRole('radio',{name:'Image',exact:true}).check();

 // Changing to another file keeps the page clean, and a broken image says so.
 await page.locator('#watermarkImage').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('nope')});
 await page.locator('#error').filter({hasText:'Could not read this image'}).waitFor();assert.ok(await page.locator('#run').isDisabled());assert.equal(await stamp.count(),0);
 await page.getByRole('radio',{name:'Text',exact:true}).check();assert.match(await page.locator('.page-tile[data-index="0"] .watermark-overlay').textContent(),/CONFIDENTIAL/);
 // Image to PDF stands phone photos up too.
 await page.goto('http://localhost:5173/app.html?tool=images');await page.locator('#files').setInputFiles([{name:'phone.jpg',mimeType:'image/jpeg',buffer:phone},{name:'plain.jpg',mimeType:'image/jpeg',buffer:jpg}]);await page.locator('#pageSize').selectOption('original');await page.locator('#run').click();
 await page.locator('#sticky-download').waitFor();const made=await PDFDocument.load(new Uint8Array(await page.evaluate(async()=>[...new Uint8Array(await (await fetch(document.querySelector('#sticky-download').href)).arrayBuffer())])));
 assert.deepEqual(made.getPages().map(p=>p.getSize()),[{width:100,height:300},{width:300,height:100}]);
 assert.deepEqual(errors,[]);console.log('Image watermark: preview matches PNG, JPG and phone photo output on upright and turned pages; bad images and switching back passed.');
}finally{await browser.close();}
