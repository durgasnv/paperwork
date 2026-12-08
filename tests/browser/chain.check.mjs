// Page number settings and "Continue with" chaining from one tool into the next.
import {launch} from './browser.mjs';
import {PDFDocument} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const doc=await PDFDocument.create();for(let i=0;i<3;i++)doc.addPage([400,600]);
const fixture={name:'report.pdf',mimeType:'application/pdf',buffer:Buffer.from(await doc.save())};
const browser=await launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:5173/app.html?tool=numbers');
 await page.locator('#files').setInputFiles(fixture);
 await page.locator('.page-tile').first().waitFor();
 await page.locator('#numberFormat').selectOption('Page {n} of {total}');
 await page.locator('#numberSkipFirst').check();
 await page.locator('#numberPosition').selectOption('top-right');
 assert.deepEqual(await page.locator('.watermark-overlay').evaluateAll(els=>els.map(e=>e.hidden?null:e.textContent)),[null,'Page 1 of 2','Page 2 of 2']);
 // The preview stamp sits where the export draws it: top right of the rendered page, inside its margin.
 await page.waitForFunction(()=>document.querySelector('.page-tile[data-index="1"] canvas')?.dataset.w);
 const placed=await page.locator('.page-tile[data-index="1"]').evaluate(tile=>{const c=tile.querySelector('canvas').getBoundingClientRect(),o=tile.querySelector('.watermark-overlay').getBoundingClientRect();return {right:(c.right-o.right)/c.width,top:(o.top-c.top)/c.height,inside:o.left>=c.left&&o.right<=c.right+0.5&&o.top>=c.top&&o.bottom<=c.bottom+0.5};});
 assert.ok(placed.inside&&placed.right<0.1&&placed.top<0.1,JSON.stringify(placed));
 await page.locator('#numberFormat').selectOption('{n}');await page.locator('#numberStart').fill('7');
 assert.equal(await page.locator('.watermark-overlay').nth(2).textContent(),'8');
 await page.locator('#run').click();await page.locator('#chain').waitFor();

 // The numbered PDF goes straight into Compress, then Watermark, without downloading.
 assert.equal(await page.locator('#chain [data-chain="numbers"]').count(),0);
 await page.locator('#chain [data-chain="compress"]').click();
 assert.equal(await page.locator('#toolTitle').textContent(),'Compress PDF');
 assert.match(await page.locator('#filelist .file').first().textContent(),/report-numbers\.pdf/);
 await page.locator('#run').click();await page.locator('#chain').waitFor({timeout:60000});
 await page.locator('#chain select').selectOption('rotate');
 assert.equal(await page.locator('#toolTitle').textContent(),'Rotate PDF');
 assert.equal(await page.locator('#filelist .file').count(),1);
 await page.locator('#run').click();await page.locator('#result a').first().waitFor();
 const dl=page.waitForEvent('download');await page.locator('#result a').first().click();
 const out=await PDFDocument.load(await readFile(await (await dl).path()));
 assert.equal(out.getPageCount(),3);assert.equal(out.getPage(0).getRotation().angle,90);
 assert.equal((await dl).suggestedFilename(),'report-numbers-compressed-rotate.pdf');
 assert.deepEqual(errors,[]);
 console.log('Page number preview, chaining numbers → compress → rotate passed.');
}finally{await browser.close();}
