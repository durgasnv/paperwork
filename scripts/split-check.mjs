import {chromium} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import {unzipSync} from 'fflate';
import assert from 'node:assert/strict';
const doc=await PDFDocument.create();for(let n=1;n<=6;n++){const page=doc.addPage([300+n*20,500]);page.drawText(`ORIGINAL PAGE ${n}`,{x:25,y:260,size:22});}
const content=Buffer.from(await doc.save());
const browser=await chromium.launch({executablePath:'/home/durga/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:5173/app.html?tool=split');
 await page.locator('#files').setInputFiles({name:'six-pages.pdf',mimeType:'application/pdf',buffer:content});
 await page.locator('.page-select').first().waitFor();
 await page.locator('.page-tile[data-index="0"] .thumbnail-note').waitFor({state:'hidden'});
 assert.ok(await page.locator('.page-tile[data-index="0"] canvas').evaluate(canvas=>{const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;for(let i=0;i<data.length;i+=4)if(data[i]<100&&data[i+1]<100&&data[i+2]<100)return true;return false;}));
 await page.locator('#pages').fill('5, 2-3');
 assert.equal(await page.locator('.page-select[aria-pressed=true]').count(),3);
 assert.deepEqual(await page.locator('.split-sequence li').allTextContents(),['1 → page 5','2 → page 2','3 → page 3']);
 assert.match(await page.locator('.split-output h4').textContent(),/1 PDF with 3 selected pages/);
 // Native change events and thumbnail clicks must both update the visual output.
 await page.locator('#pages').evaluate(input=>{input.value='2-4';input.dispatchEvent(new Event('change',{bubbles:true}));});
 assert.equal(await page.locator('.page-tile[data-index="1"] .selection-badge').textContent(),'SELECTED');
 await page.locator('.page-tile[data-index="4"] .page-image').click();assert.equal(await page.locator('#pages').inputValue(),'2, 3, 4, 5');
 assert.equal(await page.locator('.split-sequence li').count(),4);
 await page.locator('#pages').fill('5, 2-3');
 await page.screenshot({path:'/tmp/paperwork-split-fixed-desktop.png'});
 await page.locator('#run').click();await page.locator('#result a').waitFor();
 const download=page.waitForEvent('download');await page.locator('#result a').click();
 const output=await PDFDocument.load(await readFile(await (await download).path()));
 assert.deepEqual(output.getPages().map(p=>p.getWidth()),[400,340,360]);
 await page.locator('#splitMode').selectOption('individual');
 assert.equal(await page.locator('#result').isVisible(),false);
 assert.match(await page.locator('.split-output h4').textContent(),/3 separate PDFs in a ZIP/);
 assert.deepEqual(await page.locator('.split-sequence li').allTextContents(),['PDF 1: page 5','PDF 2: page 2','PDF 3: page 3']);
 await page.locator('#run').click();await page.locator('#result a').waitFor();
 const zipDownload=page.waitForEvent('download');await page.locator('#result a').click();
 const zip=unzipSync(await readFile(await (await zipDownload).path()));
 assert.deepEqual(Object.keys(zip).sort(),['page-2.pdf','page-3.pdf','page-5.pdf']);
 for(const [name,width] of [['page-5.pdf',400],['page-2.pdf',340],['page-3.pdf',360]]){const pdf=await PDFDocument.load(zip[name]);assert.equal(pdf.getPageCount(),1);assert.equal(pdf.getPage(0).getWidth(),width);}
 await page.locator('#pages').fill('99');assert.equal(await page.locator('#run').isDisabled(),true);assert.match(await page.locator('.split-output').textContent(),/between 1 and 6/);
 await page.locator('#pages').fill('');assert.equal(await page.locator('#run').isDisabled(),true);
 await page.locator('.page-tile[data-index="1"] .page-image').click();assert.equal(await page.locator('#pages').inputValue(),'2');assert.equal(await page.locator('#run').isEnabled(),true);
 await page.setViewportSize({width:390,height:844});await page.locator('.split-output').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/paperwork-split-fixed-mobile.png'});
 assert.ok(await page.evaluate(()=>document.querySelector('#workspace').scrollWidth<=document.querySelector('#workspace').clientWidth));
 // Replacing a PDF must discard the old page selection and thumbnail count.
 const replacement=await PDFDocument.create();replacement.addPage([300,400]);
 await page.locator('#files').setInputFiles({name:'replacement.pdf',mimeType:'application/pdf',buffer:Buffer.from(await replacement.save())});
 await page.locator('.split-output h4').filter({hasText:'Check your page selection'}).waitFor();assert.equal(await page.locator('.page-tile').count(),1);assert.equal(await page.locator('#run').isDisabled(),true);
 await page.locator('#pages').fill('1');assert.equal(await page.locator('#run').isEnabled(),true);
 assert.deepEqual(errors,[]);console.log('Split previews passed: rendered thumbnail pixels, range/change/click synchronization, output order, separate-file mode, PDF/ZIP contents, invalid ranges, replacement files and mobile layout.');
}finally{await browser.close();}
