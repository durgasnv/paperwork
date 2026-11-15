import {chromium} from '@playwright/test';
import * as pdf from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const doc=await pdf.PDFDocument.create();doc.addPage([400,550]);doc.addPage([400,550]).setRotation(pdf.degrees(90));
const browser=await chromium.launch({executablePath:'/home/durga/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:5173/app.html');await page.locator('[data-tool="watermark"]').click();
 await page.locator('#files').setInputFiles({name:'watermark-test.pdf',mimeType:'application/pdf',buffer:Buffer.from(await doc.save())});
 await page.locator('#text').fill('REVIEW COPY');await page.getByLabel('Position',{exact:true}).selectOption('bottom-right');
 await page.getByLabel('Text size (pt)',{exact:true}).fill('32');
 await page.getByLabel('Color',{exact:true}).fill('#ff8a30');await page.getByLabel('Opacity (%)',{exact:true}).fill('70');
 await page.locator('#run').click();await page.locator('#result a').waitFor();
 const saving=page.waitForEvent('download');await page.locator('#result a').click();
 const saved=await pdf.PDFDocument.load(await readFile(await (await saving).path()));
 assert.equal(saved.getPageCount(),2);assert.equal(saved.getPage(1).getRotation().angle,90);
 for(const p of saved.getPages()){
  const commands=p.node.Contents().asArray().map(ref=>Buffer.from(pdf.decodePDFRawStream(saved.context.lookup(ref)).decode()).toString()).join('\n');
  assert.match(commands,/1 0\.5411764705882353 0\.18823529411764706 rg/);
  assert.match(commands,/32 Tf/);assert.match(p.node.Resources().toString(),/\/ca 0\.7/);
 }
 // Render the export to ensure the final PDF is usable in the same viewer as other tools.
 const rendered=await page.evaluate(async bytes=>{const pdfjs=await import('/vendor/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.mjs';const task=pdfjs.getDocument({data:new Uint8Array(bytes)}),document=await task.promise;const texts=[];try{for(let n=1;n<=document.numPages;n++){const page=await document.getPage(n);texts.push((await page.getTextContent()).items.map(item=>item.str).join(' '));}}finally{await task.destroy();}return texts;},Array.from(await saved.save()));
 assert.ok(rendered.every(text=>text.includes('REVIEW COPY')));
 await page.getByLabel('Position',{exact:true}).selectOption('top-left');assert.equal(await page.locator('#result').isVisible(),false);
 await page.getByLabel('Text size (pt)',{exact:true}).fill('7');await page.locator('#run').click();await page.locator('#error').filter({hasText:'between 8 and 120'}).waitFor();assert.equal(await page.locator('#result a').count(),0);
 await page.getByLabel('Text size (pt)',{exact:true}).fill('48');await page.getByLabel('Opacity (%)',{exact:true}).fill('0');await page.locator('#run').click();await page.locator('#error').filter({hasText:'between 5% and 100%'}).waitFor();
 await page.getByLabel('Opacity (%)',{exact:true}).fill('25');await page.locator('#run').click();await page.locator('#result a').waitFor();
 await page.screenshot({path:'/tmp/paperwork-watermark-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/paperwork-watermark-mobile.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.querySelector('#workspace').scrollWidth<=document.querySelector('#workspace').clientWidth));
 assert.deepEqual(errors,[]);console.log('Watermark controls, exported text/color/size/opacity, rotated pages, validation, stale-download cleanup and mobile layout passed.');
}finally{await browser.close();}
