import {chromium} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';
import {unzipSync,strFromU8} from 'fflate';
import {writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const doc=await PDFDocument.create();doc.addPage([300,400]);doc.addPage([400,500]);await writeFile('/tmp/paperwork-fixture.pdf',await doc.save());
const browser=await chromium.launch({executablePath:'/home/durga/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:1100}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://localhost:5173/app.html');await page.screenshot({path:'/tmp/paperwork-desktop.png',fullPage:true});
assert.equal(await page.locator('.card').count(),11);
for(const tool of ['extract','split','remove','rotate','watermark','numbers','compress','merge','images','jpg']){
 await page.locator(`[data-tool="${tool}"]`).click();
 if(tool==='images') {await page.locator('#files').setInputFiles({name:'image.png',mimeType:'image/png',buffer:await page.screenshot()});}
 else await page.locator('#files').setInputFiles(tool==='merge'?['/tmp/paperwork-fixture.pdf','/tmp/paperwork-fixture.pdf']:'/tmp/paperwork-fixture.pdf');
 if(tool==='split')await page.locator('#splitMode').selectOption('individual');
 await page.locator('#run').click();await page.locator('#result a').waitFor({timeout:60000});
 const dl=page.waitForEvent('download');await page.locator('#result a').click();const download=await dl;assert.ok(await download.path());
 console.log(`${tool}: download OK`);await page.locator('#close').click();
}
await page.locator('[data-tool="compress"]').click();await page.locator('#files').setInputFiles('/tmp/paperwork-fixture.pdf');await page.locator('#quality').selectOption('balanced');await page.locator('#run').click();await page.locator('#result a').waitFor({timeout:60000});await page.locator('#close').click();

// Verify visual page edits against the actual exported PDF, not only the UI.
const organized=await PDFDocument.create();
for(let i=0;i<3;i++){const p=organized.addPage([300+i*50,400]);p.drawText(`Page ${i+1}`,{x:20,y:200,size:24});}
await writeFile('/tmp/paperwork-organizer.pdf',await organized.save());
await page.locator('[data-tool="organize"]').click();
await page.locator('#files').setInputFiles('/tmp/paperwork-organizer.pdf');
await page.getByRole('button',{name:'Move page 3 earlier',exact:true}).waitFor();
await page.getByRole('button',{name:'Move page 3 earlier',exact:true}).click();
await page.getByRole('button',{name:'Rotate page 3',exact:true}).click();
await page.getByRole('button',{name:'Remove page 2',exact:true}).click();
assert.deepEqual(await page.locator('.page-tile').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.index))),[0,2]);
await page.locator('.page-tile[data-index="2"]').dragTo(page.locator('.page-tile[data-index="0"]'));
assert.deepEqual(await page.locator('.page-tile').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.index))),[2,0]);
await page.locator('.page-tile[data-index="2"] .thumbnail-note').waitFor({state:'hidden'});
await page.screenshot({path:'/tmp/paperwork-organizer-desktop.png',fullPage:true});
await page.locator('#run').click();await page.locator('#result a').waitFor();
const saving=page.waitForEvent('download');await page.locator('#result a').click();
const saved=await saving;const output=await PDFDocument.load(await readFile(await saved.path()));
assert.deepEqual(output.getPages().map(p=>p.getWidth()),[400,300]);
assert.deepEqual(output.getPages().map(p=>p.getRotation().angle),[90,0]);
await page.getByRole('button',{name:'Remove page 3',exact:true}).click();
assert.equal(await page.locator('#result').isVisible(),false);
await page.getByRole('button',{name:'Remove page 1',exact:true}).click();
assert.equal(await page.locator('#run').isDisabled(),true);
await page.getByRole('button',{name:'Restore original page order and rotation'}).click();
assert.equal(await page.locator('.page-tile').count(),3);
assert.equal(await page.locator('#run').isEnabled(),true);
await page.setViewportSize({width:390,height:844});
await page.screenshot({path:'/tmp/paperwork-organizer-mobile.png',fullPage:true});
assert.ok(await page.evaluate(()=>document.querySelector('#workspace').scrollWidth<=document.querySelector('#workspace').clientWidth));
await page.locator('#close').click();
await page.locator('[data-tool="extract"]').click();await page.locator('#files').setInputFiles('/tmp/paperwork-organizer.pdf');
await page.getByRole('button',{name:'Select page 3',exact:true}).click();
assert.equal(await page.locator('#pages').inputValue(),'1, 3');
await page.locator('#pages').fill('2');
assert.equal(await page.getByRole('button',{name:'Select page 2',exact:true}).getAttribute('aria-pressed'),'true');
assert.equal(await page.getByRole('button',{name:'Select page 1',exact:true}).getAttribute('aria-pressed'),'false');
await page.locator('#run').click();await page.locator('#result a').waitFor();
const extraction=page.waitForEvent('download');await page.locator('#result a').click();
const extracted=await PDFDocument.load(await readFile(await (await extraction).path()));
assert.equal(extracted.getPageCount(),1);assert.equal(extracted.getPage(0).getWidth(),350);
await page.locator('#close').click();
console.log('Organizer drag, arrows, rotation, removal, reset, export, thumbnail selection and mobile checks passed.');

// Each compression mode must isolate failures and keep same-named inputs separate.
for(const quality of ['lossless','balanced','strong']){
 await page.locator('[data-tool="compress"]').click();
 assert.equal(await page.locator('#files').getAttribute('multiple')!==null,true);
 const content=await readFile('/tmp/paperwork-fixture.pdf');
 await page.locator('#files').setInputFiles([
  {name:'broken.pdf',mimeType:'application/pdf',buffer:Buffer.from('This is not a PDF')},
  {name:'report.pdf',mimeType:'application/pdf',buffer:content},
  {name:'report.pdf',mimeType:'application/pdf',buffer:content}
 ]);
 assert.equal(await page.locator('#filelist .file').count(),3);
 await page.locator('#quality').selectOption(quality);
 await page.getByRole('button',{name:'Compress all (3) ↗',exact:true}).click();
 await page.locator('#result a').waitFor({timeout:60000});
 assert.equal(await page.locator('.batch-row[data-status=error]').count(),1);
 assert.equal(await page.locator('.batch-row[data-status=success]').count(),2);
 assert.match(await page.locator('.batch-summary').textContent(),/2 of 3 files ready.*1 failed/);
 const completed=page.waitForEvent('download');await page.locator('#result a').click();
 const archive=unzipSync(await readFile(await (await completed).path()));
 assert.deepEqual(Object.keys(archive).sort(),['batch-report.json','report-compressed-2.pdf','report-compressed.pdf']);
 const report=JSON.parse(strFromU8(archive['batch-report.json']));
 assert.equal(report.compression,quality);assert.equal(report.completed,2);assert.equal(report.failed,1);
 for(const name of ['report-compressed.pdf','report-compressed-2.pdf']){
  const output=await PDFDocument.load(archive[name]);assert.equal(output.getPageCount(),2);
  assert.ok(archive[name].length<=content.length);
 }
 if(quality==='strong'){
  await page.screenshot({path:'/tmp/paperwork-batch-mobile.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.querySelector('#workspace').scrollWidth<=document.querySelector('#workspace').clientWidth));
 }
 await page.locator('#close').click();
}
await page.locator('[data-tool="compress"]').click();
await page.locator('#files').setInputFiles([{name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('bad')},{name:'also-bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('bad')}]);
await page.locator('#run').click();await page.locator('#error').filter({hasText:'No files could be compressed'}).waitFor();
assert.equal(await page.locator('#result a').count(),0);
assert.equal(await page.locator('.batch-row[data-status=error]').count(),2);
assert.equal(await page.locator('#run').isEnabled(),true);
await page.getByRole('button',{name:'Remove bad.pdf',exact:true}).click();
assert.equal(await page.locator('#result').isVisible(),false);
assert.equal(await page.locator('#batch-status').isVisible(),false);
await page.locator('#close').click();
console.log('Batch compression passed all three modes, duplicate names, ZIP contents, partial/all failures, retry controls and mobile layout.');


await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/paperwork-mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);console.log('Image compression, mobile layout and console checks passed.');await browser.close();
