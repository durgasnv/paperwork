// Sign, fill forms, crop, properties, and the Organize scan helpers, end to end in the browser.
import {launch} from './browser.mjs';
import * as PDFLib from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {PDFDocument,PDFName}=PDFLib;
const make=async(n,size=[400,600],edit)=>{const d=await PDFDocument.create();for(let i=0;i<n;i++)d.addPage(size).drawText(`Page ${i+1}`,{x:40,y:540,size:24});await edit?.(d);return Buffer.from(await d.save());};
const pdf=(name,buffer)=>({name,mimeType:'application/pdf',buffer});
const browser=await launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const result=async()=>{await page.locator('#result a').first().waitFor();const saving=page.waitForEvent('download');await page.locator('#result a').first().click();const dl=await saving;return {doc:await PDFDocument.load(await readFile(await dl.path()),{updateMetadata:false}),name:dl.suggestedFilename()};};
 // Wait for the thumbnail itself: a note that doesn't exist yet also counts as "hidden".
 const ready=i=>page.waitForFunction(i=>document.querySelector(`.page-tile[data-index="${i}"] canvas`)?.dataset.w,i);

 // ---- Sign: draw, place on page 2, export.
 await page.goto('http://localhost:5173/app.html');await page.locator('body').press('g');
 assert.equal(await page.locator('#toolTitle').textContent(),'Sign PDF');
 await page.locator('#files').setInputFiles(pdf('contract.pdf',await make(2)));await ready(1);
 assert.equal(await page.locator('#run').textContent(),'Make your signature first');assert.ok(await page.locator('#run').isDisabled());
 const pad=await page.locator('#signPad').boundingBox();
 await page.mouse.move(pad.x+30,pad.y+100);await page.mouse.down();for(let i=1;i<=20;i++)await page.mouse.move(pad.x+30+i*12,pad.y+100-Math.sin(i/3)*40);await page.mouse.up();
 await page.locator('#run',{hasText:'Click a page to place it'}).waitFor();
 const target=await page.locator('.page-tile[data-index="1"] canvas').boundingBox();
 await page.mouse.click(target.x+target.width*.6,target.y+target.height*.8);
 await page.locator('.page-tile[data-index="1"] .sign-mark img').waitFor();
 assert.equal(await page.locator('.page-tile[data-index="0"] .sign-mark').count(),0);
 await page.locator('#signDate').check();assert.equal(await page.locator('.sign-date').isVisible(),true);
 assert.equal(await page.locator('#run').textContent(),'Sign PDF ↗');await page.locator('#run').click();
 let out=await result();assert.equal(out.name,'contract-signed.pdf');
 const xobjects=i=>out.doc.getPage(i).node.Resources()?.lookup(PDFName.of('XObject'))?.keys().length||0;
 assert.equal(xobjects(0),0);assert.equal(xobjects(1),1);
 // Typed signatures work too.
 await page.locator('#signMode').selectOption('type');await page.locator('#signName').fill('Asha Rao');
 await page.locator('.page-tile[data-index="1"] .sign-mark img').waitFor();
 await page.getByRole('button',{name:'Remove signature from page 2'}).click();
 await page.locator('#run',{hasText:'Click a page to place it'}).waitFor();
 await page.locator('#close').click();

 // ---- Fill a form.
 const formPdf=await make(1,[600,800],d=>{const f=d.getForm(),p=d.getPage(0);f.createTextField('Full name').addToPage(p,{x:50,y:700});f.createCheckBox('I agree').addToPage(p,{x:50,y:650});const c=f.createDropdown('Country');c.addOptions(['India','Japan']);c.addToPage(p,{x:50,y:600});});
 await page.goto('http://localhost:5173/app.html?tool=forms');await page.locator('#files').setInputFiles(pdf('application.pdf',formPdf));
 await page.getByLabel('Full name').fill('Asha Rao');await page.getByLabel('I agree').check();await page.getByLabel('Country').selectOption('Japan');
 await page.locator('#run').click();out=await result();
 const form=out.doc.getForm();assert.equal(form.getTextField('Full name').getText(),'Asha Rao');assert.equal(form.getCheckBox('I agree').isChecked(),true);assert.deepEqual(form.getDropdown('Country').getSelected(),['Japan']);
 // No fields: say so instead of showing an empty panel.
 await page.locator('#close').click();await page.goto('http://localhost:5173/app.html?tool=forms');await page.locator('#files').setInputFiles(pdf('plain.pdf',await make(1)));
 await page.locator('#formFields',{hasText:'no fillable fields'}).waitFor();await page.locator('#close').click();

 // ---- Crop by dragging a box.
 await page.goto('http://localhost:5173/app.html?tool=crop');await page.locator('#files').setInputFiles(pdf('scan.pdf',await make(2)));await ready(0);await ready(1);
 assert.equal(await page.locator('#run').textContent(),'Drag an edge to crop');assert.ok(await page.locator('#run').isDisabled());
 const c=await page.locator('.page-tile[data-index="0"] canvas').boundingBox();
 await page.mouse.move(c.x+c.width*.25,c.y+c.height*.25);await page.mouse.down();await page.mouse.move(c.x+c.width*.5,c.y+c.height*.5);await page.mouse.move(c.x+c.width*.75,c.y+c.height*.75);await page.mouse.up();
 const mm=async id=>Number(await page.locator(id).inputValue());
 // 25% of 400 pt is 100 pt = 35.3 mm; 25% of 600 pt is 150 pt = 52.9 mm.
 assert.ok(Math.abs(await mm('#cropLeft')-35.3)<1.5&&Math.abs(await mm('#cropTop')-52.9)<1.5,JSON.stringify([await mm('#cropLeft'),await mm('#cropTop')]));
 assert.equal(await page.locator('.crop-box').count(),2);
 // Adjust it by hand: pull the right edge, then a corner, then move the whole box.
 const drag=async(x,y,dx,dy)=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx/2,y+dy/2);await page.mouse.move(x+dx,y+dy);await page.mouse.up();};
 const spot=async()=>{const b=await page.locator('.page-tile[data-index="0"] .crop-box').boundingBox();return {l:(b.x-c.x)/c.width,t:(b.y-c.y)/c.height,r:(b.x+b.width-c.x)/c.width,b:(b.y+b.height-c.y)/c.height,raw:b};};
 const close=(got,want)=>{for(const k in want)assert.ok(Math.abs(got[k]-want[k])<.015,`${k}: ${JSON.stringify(got)} vs ${JSON.stringify(want)}`);};
 let s=await spot();await drag(s.raw.x+s.raw.width-5,s.raw.y+s.raw.height*.3,c.width*.15,0);close(s=await spot(),{l:.25,t:.25,r:.9,b:.75});
 await drag(s.raw.x+5,s.raw.y+5,-c.width*.15,-c.height*.1);close(s=await spot(),{l:.1,t:.15,r:.9,b:.75});
 await drag(s.raw.x+s.raw.width/2,s.raw.y+s.raw.height/2,c.width*.5,c.height*.1);close(s=await spot(),{l:.2,t:.25,r:1,b:.85});
 if(process.env.SHOTS)await page.screenshot({path:`${process.env.SHOTS}/crop.png`});
 // An edge can't be pulled past the other side, and Reset brings back the full page.
 await drag(s.raw.x+5,s.raw.y+s.raw.height*.3,c.width*.79,0);s=await spot();assert.ok(s.r-s.l>.09&&s.r-s.l<.12,JSON.stringify(s));
 await page.locator('#cropReset').click();close(await spot(),{l:0,t:0,r:1,b:1});assert.ok(await page.locator('#run').isDisabled());
 await drag(c.x+c.width*.25,c.y+c.height*.25,c.width*.5,c.height*.5);close(await spot(),{l:.25,t:.25,r:.75,b:.75});
 await page.locator('#cropPages').fill('1');assert.equal(await page.locator('.crop-box').count(),1);
 await page.locator('#run').click();out=await result();
 const box=out.doc.getPage(0).getCropBox();assert.ok(Math.abs(box.width-200)<6&&Math.abs(box.height-300)<6,JSON.stringify(box));
 assert.deepEqual(Object.values(out.doc.getPage(1).getCropBox()),[0,0,400,600]);
 await page.locator('#cropPages').fill('9');await page.locator('#run').click();
 await page.locator('#cropPages-error').waitFor();await page.locator('#close').click();

 // ---- Properties: edit, then strip.
 const titled=await make(1,undefined,d=>{d.setTitle('Draft 3');d.setAuthor('Someone');});
 await page.goto('http://localhost:5173/app.html?tool=metadata');await page.locator('#files').setInputFiles(pdf('report.pdf',titled));
 await page.waitForFunction(()=>document.querySelector('#meta-title').value==='Draft 3');
 await page.locator('#meta-title').fill('Quarterly report');await page.locator('#meta-author').fill('');
 await page.locator('#run').click();out=await result();assert.equal(out.doc.getTitle(),'Quarterly report');assert.equal(out.doc.getAuthor(),undefined);
 await page.locator('#metaStrip').check();assert.ok(await page.locator('#meta-title').isDisabled());
 await page.locator('#run').click();out=await result();assert.equal(out.doc.getTitle(),undefined);assert.equal(out.doc.getProducer(),undefined);
 await page.locator('#close').click();

 // ---- Organize: reverse, interleave, add a blank page.
 await page.goto('http://localhost:5173/app.html?tool=organize');await page.locator('#files').setInputFiles(pdf('scan.pdf',await make(4)));await page.locator('.page-tile').first().waitFor();
 const order=()=>page.locator('.page-tile strong').allTextContents();
 await page.getByRole('button',{name:'Reverse the page order'}).click();assert.deepEqual(await order(),['1. Page 4','2. Page 3','3. Page 2','4. Page 1']);
 await page.getByRole('button',{name:'Restore original page order and rotation'}).click();
 await page.getByRole('button',{name:/^Interleave/}).click();assert.deepEqual(await order(),['1. Page 1','2. Page 4','3. Page 2','4. Page 3']);
 await page.getByRole('button',{name:/Add a blank page/}).click();assert.equal((await order())[4],'5. Blank page');
 await page.getByRole('button',{name:'Move blank page earlier'}).click();assert.equal((await order())[3],'4. Blank page');
 await page.getByRole('button',{name:'Undo organizer edit'}).click();assert.equal((await order())[4],'5. Blank page');
 await page.locator('#run').click();out=await result();assert.equal(out.doc.getPageCount(),5);

 assert.deepEqual(errors,[]);
 console.log('Edit tools passed: sign (draw, typed, place, date), fill form, no-field notice, crop by drag and range, properties edit and strip, organize reverse/interleave/blank.');
}finally{await browser.close();}
