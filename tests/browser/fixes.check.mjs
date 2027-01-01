// Regression checks for the drop, merge, shortcut, compression-target and preview-accuracy fixes.
import {launch} from './browser.mjs';
import {PDFDocument,StandardFonts} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const make=async(n,size=[400,600])=>{const d=await PDFDocument.create(),font=await d.embedFont(StandardFonts.Helvetica);for(let i=0;i<n;i++)d.addPage(size).drawText(`Page ${i+1} `.repeat(30),{x:20,y:300,size:10,font,maxWidth:360,lineHeight:12});return Buffer.from(await d.save());};
const pdf=(name,buffer)=>({name,mimeType:'application/pdf',buffer});
const browser=await launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const three=await make(3);

 // One dropped file is added once, and a rejected drop keeps the file already loaded.
 await page.goto('http://localhost:5173/app.html?tool=merge');
 const drop=(name,type)=>page.evaluate(async([bytes,name,type])=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(bytes)],name,{type}));document.querySelector('#dropzone').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));},[[...three],name,type]);
 await drop('a.pdf','application/pdf');
 assert.equal(await page.locator('#filelist .file').count(),1);
 assert.equal(await page.locator('#global-drag-overlay').isVisible(),false);
 // Merge with a single file says what is missing instead of failing after the click.
 assert.equal(await page.locator('#run').isDisabled(),true);assert.match(await page.locator('#run').textContent(),/Add one more PDF/);
 await page.locator('#files').setInputFiles([pdf('b.pdf',await make(2))]);
 assert.equal(await page.locator('#run').isEnabled(),true);assert.match(await page.locator('#run').textContent(),/Merge 2 PDFs/);
 // File cards show what will be merged, with page counts.
 await page.locator('.file-card .file-meta',{hasText:'2 pages'}).waitFor();
 await page.locator('.file-preview-summary',{hasText:'5 pages in total'}).waitFor();
 await page.getByRole('button',{name:'Move b.pdf earlier',exact:true}).click();
 assert.match(await page.locator('.file-card strong').first().textContent(),/b\.pdf/);
 const row=await page.locator('#filelist .file').first().evaluate(r=>({name:r.querySelector('.file-name').getBoundingClientRect().width,grip:r.querySelector('.file-grip').getBoundingClientRect().width,height:r.getBoundingClientRect().height}));
 assert.ok(row.name>200&&row.grip<20&&row.height<110,JSON.stringify(row));
 await page.locator('#files').setInputFiles([{name:'broken.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 not really')}]);
 await page.locator('.file-card.is-unreadable .no-preview',{hasText:'No preview'}).waitFor();
 await page.locator('#close').click();
 // Long documents say how many thumbnails have been drawn so far.
 await page.goto('http://localhost:5173/app.html?tool=organize');await page.locator('#files').setInputFiles(pdf('long.pdf',await make(60)));
 await page.locator('.render-progress',{hasText:/^[1-9]\d* of 60 page previews drawn/}).waitFor();
 await page.locator('#close').click();
 await page.goto('http://localhost:5173/app.html?tool=organize');
 await page.locator('#files').setInputFiles(pdf('keep.pdf',three));
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['x'],'notes.txt',{type:'text/plain'}));document.querySelector('#dropzone').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));});
 assert.match(await page.locator('#filelist').textContent(),/keep\.pdf/);assert.match(await page.locator('#error').textContent(),/Choose PDF files/);
 await page.locator('#close').click();

 // The letter on each card opens that tool.
 await page.goto('http://localhost:5173/app.html');await page.locator('body').press('c');
 assert.equal(await page.locator('#toolTitle').textContent(),'Compress PDF');await page.locator('#close').click();

 // "under 2 MB" from the search box reaches the compressor and is honoured.
 await page.locator('#search').fill('make this smaller than 2 MB');await page.locator('#search').press('Enter');
 assert.equal(await page.locator('#targetSize').inputValue(),'2');assert.equal(await page.locator('#quality').isDisabled(),true);
 await page.locator('#files').setInputFiles(pdf('small.pdf',three));await page.locator('#run').click();await page.locator('#result a').first().waitFor();
 assert.match(await page.locator('.batch-row').textContent(),/fits 2\.0 MB \(lossless\)/);
 // A tiny already-small file: no false "success".
 assert.match(await page.locator('.result-success-badge').textContent(),/No saving|processed successfully/);
 // Changing a setting announces that the old result was cleared.
 await page.locator('#targetSize').fill('');assert.match(await page.locator('#notice').textContent(),/previous result was cleared/);
 await page.locator('#targetSize').fill('-1');await page.locator('#run').click();
 await page.locator('#targetSize-error').waitFor();assert.equal(await page.locator('#targetSize').getAttribute('aria-invalid'),'true');
 await page.locator('#close').click();

 // Watermark preview lands where the export draws it.
 await page.goto('http://localhost:5173/app.html?tool=watermark');await page.locator('#files').setInputFiles(pdf('wm.pdf',three));
 await page.locator('#text').fill('REVIEW COPY');await page.locator('#watermarkPosition').selectOption('bottom-right');await page.locator('#watermarkSize').fill('40');
 await page.waitForFunction(()=>document.querySelector('.page-tile[data-index="0"] canvas')?.dataset.w);
 const preview=await page.locator('.page-tile[data-index="0"]').evaluate(tile=>{const c=tile.querySelector('canvas').getBoundingClientRect(),o=tile.querySelector('.watermark-overlay').getBoundingClientRect();return {left:(o.left-c.left)/c.width,right:(o.right-c.left)/c.width,font:getComputedStyle(tile.querySelector('.watermark-overlay')).fontFamily,transform:getComputedStyle(tile.querySelector('.watermark-overlay')).transform};});
 await page.locator('#run').click();await page.locator('#result a').first().waitFor();
 const saving=page.waitForEvent('download');await page.locator('#result a').first().click();const bytes=await readFile(await (await saving).path());
 const exported=await page.evaluate(async bytes=>{const pdfjs=await import('/vendor/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.mjs';const doc=await pdfjs.getDocument({data:new Uint8Array(bytes)}).promise,p=await doc.getPage(1),item=(await p.getTextContent()).items.find(i=>i.str.includes('REVIEW'));const w=p.view[2];return {left:item.transform[4]/w,right:(item.transform[4]+item.width)/w};},[...bytes]);
 assert.equal(preview.transform,'none');assert.match(preview.font,/Helvetica|Arial/);
 assert.ok(Math.abs(preview.left-exported.left)<0.03&&Math.abs(preview.right-exported.right)<0.03,JSON.stringify({preview,exported}));
 // The finished PDF preview opens by itself.
 await page.locator('.output-status').filter({hasText:'preview ready'}).waitFor();
 assert.equal(await page.locator('.output-strip button').count(),3);
 await page.locator('.output-strip canvas').first().waitFor();
 await page.getByRole('button',{name:'Go to page 3',exact:true}).click();
 await page.locator('.output-controls span',{hasText:'Page 3 of 3'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Go to page 3',exact:true}).getAttribute('aria-current'),'page');

 // Enlarge a page, step with the arrow keys, close with Escape.
 await page.getByRole('button',{name:'View page 1 larger',exact:true}).click();
 await page.locator('.page-lightbox .lightbox-title',{hasText:'Page 1 of 3'}).waitFor();
 assert.ok(await page.locator('.page-lightbox canvas').evaluate(c=>c.width>500));
 assert.equal(await page.locator('.page-lightbox .watermark-overlay').isVisible(),true);
 await page.keyboard.press('ArrowRight');await page.locator('.page-lightbox .lightbox-title',{hasText:'Page 2 of 3'}).waitFor();
 await page.keyboard.press('Escape');assert.equal(await page.locator('.page-lightbox').isVisible(),false);
 assert.equal(await page.locator('#workspace').isVisible(),true);
 await page.locator('#close').click();

 // Compression compare: swipe view.
 const heavy=await PDFDocument.create();heavy.setSubject('x'.repeat(200000));heavy.addPage([300,400]).drawText('Swipe',{x:30,y:200,size:30});
 await page.goto('http://localhost:5173/app.html?tool=compress');await page.locator('#files').setInputFiles(pdf('heavy.pdf',Buffer.from(await heavy.save({useObjectStreams:false}))));
 await page.locator('#run').click();await page.locator('.compare-actions button').waitFor();await page.locator('.compare-actions button').click();
 await page.locator('.comparison-status').filter({hasText:'Both previews ready'}).waitFor();
 await page.getByLabel('Comparison view',{exact:true}).selectOption('swipe');
 assert.ok(await page.locator('.comparison-stack canvas').nth(1).evaluate(c=>c.width>100&&c.style.clipPath.includes('50%')));
 await page.getByLabel(/Swipe position/).fill('20');assert.match(await page.locator('.comparison-stack canvas').nth(1).getAttribute('style'),/inset\(0px 0px 0px 20%\)/);
 assert.deepEqual(errors,[]);
 console.log('Fixes passed: single drop, kept file on bad drop, merge guard, file cards, letter shortcuts, size target, cleared-result notice, inline field error, WYSIWYG watermark, auto output preview, enlarge view, swipe compare.');
}finally{await browser.close();}
