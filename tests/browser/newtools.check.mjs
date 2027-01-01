// Redact, Add text, Header & footer, PDF to text, Grayscale and Resize, end to end in the browser.
import {launch} from './browser.mjs';
import {PDFDocument,PDFName,rgb,degrees} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const make=async(n,edit)=>{const d=await PDFDocument.create();for(let i=0;i<n;i++)d.addPage([400,600]).drawText(`Secret ${i+1}`,{x:40,y:540,size:24});await edit?.(d);return Buffer.from(await d.save());};
const pdf=(name,buffer)=>({name,mimeType:'application/pdf',buffer});
const browser=await launch(),shots=process.env.SHOTS;
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const start=async(tool,file)=>{await page.goto(`http://localhost:5173/app.html?tool=${tool}`);await page.locator('#files').setInputFiles(file);await page.locator('.page-tile').first().scrollIntoViewIfNeeded();await page.waitForFunction(()=>document.querySelector('.page-tile[data-index="0"] canvas')?.dataset.w);};
 const run=async()=>{await page.locator('#run').click();await page.locator('#result a').first().waitFor();const saving=page.waitForEvent('download');await page.locator('#result a').first().click();const dl=await saving;return {name:dl.suggestedFilename(),bytes:await readFile(await dl.path())};};
 // What a reader sees and can copy, using the app's own pdf.js.
 const look=(bytes,n,spots=[])=>page.evaluate(async([data,n,spots])=>{const lib=await import('/vendor/pdf.mjs');lib.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.mjs';const doc=await lib.getDocument({data:Uint8Array.from(atob(data),c=>c.charCodeAt(0))}).promise,p=await doc.getPage(n),v=p.getViewport({scale:1}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;const x=c.getContext('2d');await p.render({canvasContext:x,viewport:v,background:'white'}).promise;
  const items=(await p.getTextContent()).items;return {text:items.map(i=>i.str).join(' '),items:items.map(i=>({s:i.str,x:i.transform[4],y:i.transform[5]})),pixels:spots.map(([a,b])=>[...x.getImageData(a*v.width,b*v.height,1,1).data].slice(0,3)),size:[v.width,v.height]};},[Buffer.from(bytes).toString('base64'),n,spots]);
 const canvas=i=>page.locator(`.page-tile[data-index="${i}"] canvas`).boundingBox();
 const shot=async name=>{if(shots)await page.screenshot({path:`${shots}/${name}.png`});};
 const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

 // ---- Redact: the covered words are black, and gone.
 await start('redact',pdf('letter.pdf',await make(2)));
 assert.equal(await page.locator('#run').textContent(),'Drag a box on a page first');assert.ok(await page.locator('#run').isDisabled());
 let c=await canvas(0);assert.ok(c.width>350,`redact page is large (${c.width})`);
 await page.mouse.move(c.x+c.width*.08,c.y+c.height*.05);await page.mouse.down();await page.mouse.move(c.x+c.width*.3,c.y+c.height*.08);await page.mouse.move(c.x+c.width*.5,c.y+c.height*.12);await page.mouse.up();
 assert.equal(await page.locator('.mark--box').count(),1);await shot('redact');
 // Boxes stay put when the page is redrawn at another zoom.
 await page.locator('#zoom-out').click();await page.waitForTimeout(500);await page.waitForFunction(()=>document.querySelector('.mark--box'));
 const place=await page.evaluate(()=>{const t=document.querySelector('.page-tile'),a=t.querySelector('canvas').getBoundingClientRect(),b=t.querySelector('.mark--box').getBoundingClientRect();return [(b.left-a.left)/a.width,(b.top-a.top)/a.height,b.width/a.width];});
 [.08,.05,.42].forEach((v,i)=>assert.ok(Math.abs(place[i]-v)<.012,JSON.stringify(place)));
 let out=await run();assert.equal(out.name,'letter-redacted.pdf');
 let seen=await look(out.bytes,1,[[.1,.07],[.3,.1],[.8,.5]]);assert.equal(seen.text,'');assert.deepEqual(seen.pixels.map(p=>p[0]<12),[true,true,false]);assert.deepEqual(seen.size,[400,600]);
 assert.match((await look(out.bytes,2)).text,/Secret 2/);
 // Without a mouse: add, move, remove.
 await page.getByRole('button',{name:'Add a box to page 2'}).click();const box=page.getByRole('group',{name:/^Box on page 2/});assert.ok(await box.evaluate(e=>e===document.activeElement));
 const before=await box.boundingBox();await page.keyboard.press('ArrowRight');await page.keyboard.press('Shift+ArrowRight');const after=await box.boundingBox();assert.ok(after.x>before.x&&after.width>before.width);
 await page.keyboard.press('Delete');assert.equal(await page.locator('.mark--box').count(),1);
 await page.getByRole('button',{name:'Remove box from page 1'}).click();assert.ok(await page.locator('#run').isDisabled());

 // ---- Add text: place two pieces, edit and drag; a turned page keeps text upright.
 await start('addtext',pdf('form.pdf',await make(2,d=>d.getPage(1).setRotation(degrees(90)))));
 c=await canvas(0);await page.mouse.click(c.x+c.width*.25,c.y+c.height*.5);assert.ok(await page.locator('#addText').evaluate(e=>e===document.activeElement));
 assert.equal(await page.locator('#run').textContent(),'Click a page and type');
 await page.keyboard.type('Asha Rao');await page.locator('#addTextSize').fill('20');
 await page.mouse.click(c.x+c.width*.25,c.y+c.height*.75);assert.equal(await page.locator('#addText').inputValue(),'');await page.keyboard.type('Second');
 assert.deepEqual(await page.locator('.mark-body').allTextContents(),['Asha Rao','Second']);await shot('addtext');
 const first=page.locator('.mark',{hasText:'Asha Rao'});let m=await first.boundingBox();
 await page.mouse.move(m.x+10,m.y+10);await page.mouse.down();await page.mouse.move(m.x+60,m.y+10,{steps:4});await page.mouse.up();
 assert.equal(await page.locator('#addText').inputValue(),'Asha Rao');assert.equal(await page.locator('.mark').count(),2);
 m=await first.boundingBox();const wanted=(m.x-c.x)/c.width*400;
 await page.getByRole('button',{name:'Add text to page 2'}).click();await page.keyboard.type('Turned');
 out=await run();seen=await look(out.bytes,1);const asha=seen.items.find(i=>i.s==='Asha Rao');assert.ok(asha&&Math.abs(asha.x-wanted)<2,JSON.stringify([seen.items,wanted]));
 // Clicked at half height: 20 pt text sits just around the middle of a 600 pt page.
 assert.ok(Math.abs(asha.y-297)<8,String(asha.y));assert.match(seen.text,/Second/);assert.match((await look(out.bytes,2)).text,/Turned/);
 await page.locator('#addText').fill('नमस्ते');await page.locator('#run').click();await page.locator('#addText-error').waitFor();

 // ---- Header & footer: both previewed, cover skipped.
 await start('headers',pdf('Plan.pdf',await make(2)));
 await page.locator('#footerText').fill('Page {page} of {total}');await page.locator('#headerSkipFirst').check();
 const stamps=()=>page.locator('.page-tile[data-index="1"] .watermark-overlay').evaluateAll(els=>els.filter(e=>!e.hidden).map(e=>e.textContent));
 await page.waitForFunction(()=>document.querySelectorAll('.page-tile[data-index="1"] .watermark-overlay').length===2);assert.deepEqual(await stamps(),['Plan','Page 2 of 2']);
 out=await run();assert.doesNotMatch((await look(out.bytes,1)).text,/Plan/);assert.match((await look(out.bytes,2)).text,/Plan.*Page 2 of 2/);
 await page.locator('#headerText').fill('');await page.locator('#footerText').fill('');await page.locator('#run').click();await page.locator('#headerText-error').waitFor();

 // ---- PDF to text: words out, picture pages named, scans explained.
 await start('totext',pdf('notes.pdf',await make(2,d=>{d.addPage([400,600]);})));
 out=await run();assert.equal(out.name,'notes.txt');assert.match(out.bytes.toString(),/--- Page 1 ---\nSecret 1\n\n--- Page 2 ---\nSecret 2/);
 assert.match(await page.locator('.text-note').textContent(),/page 3/);assert.match(await page.locator('#text-output').inputValue(),/Secret 2/);assert.match(await page.locator('#sticky-download').textContent(),/text/);await shot('totext');
 const blank=await PDFDocument.create();blank.addPage();await start('totext',pdf('scan.pdf',Buffer.from(await blank.save())));
 await page.locator('#run').click();await page.locator('#error',{hasText:'OCR'}).waitFor();

 // ---- Grayscale.
 await start('grayscale',pdf('color.pdf',await make(1,d=>d.getPage(0).drawRectangle({x:100,y:100,width:200,height:200,color:rgb(1,0,0)}))));
 out=await run();const [r,g,b]=(await look(out.bytes,1,[[.5,.67]])).pixels[0];assert.ok(Math.abs(r-g)<4&&Math.abs(g-b)<4&&r>60&&r<95,JSON.stringify([r,g,b]));

 // ---- Resize: says what will change, keeps text.
 await start('resize',pdf('mixed.pdf',await make(2,d=>d.getPage(1).setSize(800,400))));
 await page.locator('.page-tile strong',{hasText:'141 × 212 → 210 × 297 mm'}).waitFor();await page.locator('#resizePaper').selectOption('letter');
 await page.locator('.page-tile strong',{hasText:'282 × 141 → 279 × 216 mm'}).waitFor();
 out=await run();seen=await look(out.bytes,1);assert.deepEqual(seen.size,[612,792]);assert.match(seen.text,/Secret 1/);assert.deepEqual((await look(out.bytes,2)).size,[792,612]);

 // ---- Letter shortcuts, and phones.
 await page.goto('http://localhost:5173/app.html');await page.locator('body').press('b');assert.equal(await page.locator('#toolTitle').textContent(),'Redact PDF');
 await page.setViewportSize({width:390,height:844});
 for(const tool of ['crop','redact','addtext','headers','totext','grayscale','resize']){await start(tool,pdf('phone.pdf',await make(1)));await fits();if(tool==='crop')await shot('crop-phone');}
 await start('redact',pdf('phone.pdf',await make(1)));await page.getByRole('button',{name:'Add a box to page 1'}).click();await fits();await shot('redact-phone');
 if(shots){await page.setViewportSize({width:1440,height:1000});await page.goto('http://localhost:5173/');await page.locator('#tools').screenshot({path:`${shots}/landing-tools.png`});}
 assert.deepEqual(errors,[]);
 console.log('New tools passed: redact (drag, zoom, keyboard, text gone), add text (place, edit, drag, turned page), header and footer, PDF to text, grayscale, resize, shortcuts and mobile layout.');
}finally{await browser.close();}
