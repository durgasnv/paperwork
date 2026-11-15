import {chromium} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const doc=await PDFDocument.create();doc.addPage([300,400]);doc.addPage([400,500]);await writeFile('/tmp/paperwork-fixture.pdf',await doc.save());
const browser=await chromium.launch({executablePath:'/home/durga/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:1100}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://localhost:5173');await page.screenshot({path:'/tmp/paperwork-desktop.png',fullPage:true});
assert.equal(await page.locator('.card').count(),10);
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
await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/paperwork-mobile.png',fullPage:true});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);console.log('Image compression, mobile layout and console checks passed.');await browser.close();
