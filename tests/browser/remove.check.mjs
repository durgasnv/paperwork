// Taking files back out: from a card, from the list, or all at once, and adding the same file again.
import {launch} from './browser.mjs';
import {PDFDocument} from 'pdf-lib';
import assert from 'node:assert/strict';
const pdf=async(name,field)=>{const d=await PDFDocument.create(),p=d.addPage([300,400]);d.setTitle(`Title of ${name}`);if(field)d.getForm().createTextField(field).addToPage(p,{x:20,y:300,width:200,height:20});return {name,mimeType:'application/pdf',buffer:Buffer.from(await d.save())};};
const browser=await launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const names=()=>page.locator('#filelist .file-name').allTextContents(),open=async id=>{await page.goto(`http://localhost:5173/app.html?tool=${id}`);},shots=process.env.SHOTS;
 const [a,b,c]=await Promise.all([pdf('a-rather-long-invoice-name-2026.pdf'),pdf('b.pdf'),pdf('c.pdf')]);
 await open('merge');assert.equal(await page.locator('#clear-files').isVisible(),false);
 await page.locator('#files').setInputFiles([a,b,c]);await page.locator('.file-card img').nth(2).waitFor();
 if(shots)await page.screenshot({path:`${shots}/remove.png`});
 assert.ok(await page.locator('#filelist .file-name').first().evaluate(n=>n.offsetWidth>150),'file names stay readable');
 await page.getByRole('button',{name:'Remove b.pdf from the list'}).click();assert.deepEqual(await names(),[a.name,c.name]);
 assert.equal(await page.locator('#notice').textContent(),'Removed b.pdf.');
 await page.getByRole('button',{name:'Remove c.pdf',exact:true}).click();assert.deepEqual(await names(),[a.name]);
 await page.locator('#files').setInputFiles([b,c]);assert.equal((await names()).length,3);
 await page.getByRole('button',{name:'Remove all files'}).click();
 assert.equal((await names()).length,0);assert.ok(await page.locator('#workspace-empty').isVisible());assert.ok(await page.locator('#run').isDisabled());
 // The picker forgets what it held, so the same file can be chosen again.
 assert.equal(await page.locator('#files').evaluate(n=>n.files.length),0);await page.locator('#files').setInputFiles(b);assert.deepEqual(await names(),['b.pdf']);

 await open('rotate');await page.locator('#files').setInputFiles(b);await page.locator('.page-tile canvas').waitFor();
 await page.locator('#run').click();await page.locator('#sticky-download').waitFor();
 await page.getByRole('button',{name:'Remove file',exact:true}).click();
 assert.equal(await page.locator('.page-tile').count(),0);assert.equal(await page.locator('#sticky-download').isVisible(),false);assert.ok(await page.locator('#run').isDisabled());

 await open('forms');await page.locator('#files').setInputFiles(await pdf('form.pdf','fullname'));await page.locator('#formFields input').first().waitFor();
 await page.locator('#clear-files').click();assert.equal(await page.locator('#formFields input').count(),0);
 await open('metadata');await page.locator('#files').setInputFiles(b);await page.waitForFunction(()=>[...document.querySelectorAll('#settings input')].some(n=>n.value==='Title of b.pdf'));
 await page.locator('#clear-files').click();assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#settings input')].every(n=>n.value!=='Title of b.pdf')));

 await page.setViewportSize({width:390,height:844});await open('merge');await page.locator('#files').setInputFiles([a,b]);await page.locator('.file-card-remove').first().scrollIntoViewIfNeeded();
 if(shots)await page.screenshot({path:`${shots}/remove-phone.png`});
 assert.ok(await page.evaluate(()=>document.querySelector('#workspace').scrollWidth<=document.querySelector('#workspace').clientWidth));
 await page.locator('.file-card-remove').first().click();assert.deepEqual(await names(),['b.pdf']);
 assert.deepEqual(errors,[]);console.log('Remove from card, list and all at once, re-adding, single-file tools, forms, properties and phone layout passed.');
}finally{await browser.close();}
