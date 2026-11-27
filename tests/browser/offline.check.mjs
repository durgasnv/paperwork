// After one online visit, the app must load and process a PDF with the network off.
import {launch} from './browser.mjs';
import {PDFDocument} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const make=async n=>{const d=await PDFDocument.create();for(let i=0;i<n;i++)d.addPage([300,400]);return Buffer.from(await d.save());};
const browser=await launch();
try{
 const context=await browser.newContext({serviceWorkers:'allow'}),page=await context.newPage();
 await page.goto('http://localhost:5173/app.html');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));});
 assert.equal(await page.evaluate(()=>fetch('manifest.webmanifest').then(r=>r.json()).then(m=>m.start_url)),'app.html');

 await context.setOffline(true);
 await page.goto('http://localhost:5173/app.html?tool=merge');
 assert.equal(await page.locator('#toolTitle').textContent(),'Merge PDF');
 assert.equal(await page.locator('[data-net-status]').textContent(),'offline · still works');
 await page.locator('#files').setInputFiles([{name:'a.pdf',mimeType:'application/pdf',buffer:await make(2)},{name:'b.pdf',mimeType:'application/pdf',buffer:await make(3)}]);
 await page.locator('#run').click();await page.locator('#result a').first().waitFor({timeout:60000});
 const dl=page.waitForEvent('download');await page.locator('#result a').first().click();
 assert.equal((await PDFDocument.load(await readFile(await (await dl).path()))).getPageCount(),5);

 await page.goto('http://localhost:5173/');
 assert.match(await page.title(),/Paperwork/);
 await context.setOffline(false);
 console.log('Offline: app and landing load from cache, merge runs with no network.');
}finally{await browser.close();}
