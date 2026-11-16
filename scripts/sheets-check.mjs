import {chromium} from '@playwright/test';
import {PDFDocument,degrees} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=await PDFDocument.create();for(let n=1;n<=7;n++){const p=source.addPage([300,400]);if(n!==4)p.drawText(`PAGE ${n}`,{x:40,y:200,size:25});p.setRotation(degrees(((n-1)%4)*90));}
const browser=await chromium.launch({executablePath:'/home/durga/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:5173/app.html?tool=sheets');await page.locator('#files').setInputFiles({name:'seven.pdf',mimeType:'application/pdf',buffer:Buffer.from(await source.save())});
 await page.locator('.sheet-preview').first().waitFor();
 for(const n of [2,4,6,9,16,1]){
  await page.getByRole('combobox',{name:'Pages per sheet',exact:true}).selectOption(String(n));
  const landscape=[2,6].includes(n);
  assert.equal(await page.locator('.sheet-preview').count(),Math.ceil(7/n));
  assert.match(await page.locator('.sheet-preview figcaption').first().textContent(),landscape?/Landscape/:/Portrait/);
  if(n===2){await page.locator('.page-tile[data-index="0"] .thumbnail-note').waitFor({state:'hidden'});await page.screenshot({path:'/tmp/paperwork-sheets-desktop.png'});}
  await page.locator('#run').click();await page.locator('#result a').waitFor();
  const saving=page.waitForEvent('download');await page.locator('#result a').click();const bytes=await readFile(await (await saving).path()),pdf=await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(),Math.ceil(7/n));for(const p of pdf.getPages())assert.equal(p.getWidth()>p.getHeight(),landscape);
  const inspected=await page.evaluate(async bytes=>{
   const pdfjs=await import('/vendor/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.mjs';
   const task=pdfjs.getDocument({data:new Uint8Array(bytes)}),doc=await task.promise,items=[];
   try{for(let n=1;n<=doc.numPages;n++){const p=await doc.getPage(n);items.push((await p.getTextContent()).items.filter(item=>item.str.trim()).map(item=>({text:item.str,x:item.transform[4],y:item.transform[5]})));}return items;}finally{await task.destroy();}
  },Array.from(bytes));
  assert.deepEqual(inspected.flat().map(item=>item.text),['PAGE 1','PAGE 2','PAGE 3','PAGE 5','PAGE 6','PAGE 7']);
  if(n===2)assert.ok(inspected[0][1].x>inspected[0][0].x);
  if(n===4){assert.ok(inspected[0][1].x>inspected[0][0].x);assert.ok(inspected[0][0].y>inspected[0][2].y);}
 }
 await page.getByRole('combobox',{name:'Paper size',exact:true}).selectOption('letter');await page.getByRole('combobox',{name:'Pages per sheet',exact:true}).selectOption('2');
 assert.equal(await page.locator('#result').isVisible(),false);await page.locator('#run').click();await page.locator('#result a').waitFor();
 const saving=page.waitForEvent('download');await page.locator('#result a').click();const letter=await PDFDocument.load(await readFile(await (await saving).path()));assert.deepEqual(letter.getPage(0).getSize(),{width:792,height:612});
 await page.setViewportSize({width:390,height:844});await page.locator('.sheet-preview').first().scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/paperwork-sheets-mobile.png'});
 assert.ok(await page.evaluate(()=>document.querySelector('#workspace').scrollWidth<=document.querySelector('#workspace').clientWidth));assert.deepEqual(errors,[]);
 console.log('Pages per sheet passed: six layouts, auto orientation, live previews, blank/rotated source pages, exported text order, sheet counts, Letter size and mobile layout.');
}finally{await browser.close();}
