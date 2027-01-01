// The live host shortens /app.html to /app. Pages, file handoff and offline use must still work that way.
import {launch} from './browser.mjs';
import {serve} from '../../scripts/serve.mjs';
import {PDFDocument} from 'pdf-lib';
import assert from 'node:assert/strict';
const d=await PDFDocument.create();d.addPage([300,400]);d.addPage([300,400]);const file={name:'a.pdf',mimeType:'application/pdf',buffer:Buffer.from(await d.save())};
const server=await serve(0,{pages:true}),site=`http://localhost:${server.address().port}`,browser=await launch();
try{
 const context=await browser.newContext({serviceWorkers:'allow'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(site);assert.equal(await page.evaluate(()=>fetch('_headers').then(r=>r.status)),404);
 await page.locator('.hero [data-pick]').setInputFiles(file);await page.waitForURL(/\/app\?tool=organize$/);await page.locator('.page-tile canvas').nth(1).waitFor();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));});
 await context.setOffline(true);
 // privacy was never opened online, so it can only come from the saved copy.
 for(const path of ['/app.html?tool=rotate','/app?tool=rotate']){
  await page.goto(site+path);await page.locator('#files').setInputFiles(file);await page.locator('#run').click();await page.locator('#sticky-download').waitFor();
 }
 for(const path of ['/privacy','/privacy.html']){await page.goto(site+path);assert.match(await page.locator('h1').textContent(),/stay put/);}
 await page.goto(site+'/');assert.match(await page.title(),/hot off the press/);
 assert.deepEqual(errors,[]);console.log('Short addresses, handoff, and offline pages work the way the live host serves them.');
}finally{await browser.close();server.close();}
