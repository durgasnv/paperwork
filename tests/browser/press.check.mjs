// Welcome page to finished PDF: the job board, files carried into the app, the press during a job, and no outside requests.
import {launch} from './browser.mjs';
import {PDFDocument} from 'pdf-lib';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const make=async n=>{const d=await PDFDocument.create();for(let i=0;i<n;i++)d.addPage([300,400]).drawText(`Page ${i+1}`,{x:30,y:300});return Buffer.from(await d.save());};
const pdf=async(name,n)=>({name,mimeType:'application/pdf',buffer:await make(n)});
const browser=await launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],outside=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).host!=='localhost:5173')outside.push(r.url());});
 const home=async()=>{await page.goto('http://localhost:5173/');await page.locator('[data-job]').first().waitFor();};
 const waiting=()=>page.evaluate(()=>new Promise(done=>{const open=indexedDB.open('paperwork-handoff',1);open.onupgradeneeded=()=>open.result.createObjectStore('files');open.onsuccess=()=>{const db=open.result,get=db.transaction('files').objectStore('files').count();get.onsuccess=()=>{db.close();done(get.result);};};}));

 // Every job on the board opens a real tool, and picking one flips the ticket.
 await home();
 assert.equal(await page.locator('#job-rows tr:visible').count(),8);
 await page.getByRole('button',{name:'See all 22 jobs'}).click();assert.equal(await page.locator('#job-rows tr:visible').count(),22);
 for(const job of await page.locator('[data-job]').all()){
  await job.click();const id=await job.getAttribute('data-job');
  assert.equal(await page.locator('[data-ticket-pick]').getAttribute('data-tool'),id);assert.equal(await job.getAttribute('aria-pressed'),'true');
 }
 await page.locator('[data-job="redact"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-ticket-name]').textContent.trim()==='REDACT');

 // Several PDFs from the big button are merged for real, and nothing is left waiting in storage.
 await page.locator('.hero [data-pick]').setInputFiles([await pdf('a.pdf',2),await pdf('b.pdf',3)]);
 await page.waitForURL(/app\.html\?tool=merge$/);
 await page.locator('#filelist .file').nth(1).waitFor();assert.equal(await waiting(),0);
 await page.locator('#run').click();await page.locator('#result a').first().waitFor();
 const saved=page.waitForEvent('download');await page.locator('#sticky-download').click();
 assert.equal((await PDFDocument.load(await readFile(await (await saved).path()))).getPageCount(),5);

 // One PDF opens for organizing, a picture becomes a PDF, and the ticket sends a file to its own job.
 await home();await page.locator('.hero [data-pick]').setInputFiles(await pdf('one.pdf',2));
 await page.waitForURL(/tool=organize$/);await page.locator('.page-tile').nth(1).waitFor();
 await home();await page.locator('.hero [data-pick]').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:await page.screenshot()});
 await page.waitForURL(/tool=images$/);await page.locator('#filelist .file').waitFor();
 await home();await page.locator('[data-job="rotate"]').evaluate(b=>b.click());
 await page.locator('[data-ticket-pick]').setInputFiles(await pdf('turn.pdf',1));
 await page.waitForURL(/tool=rotate$/);await page.locator('#filelist .file').waitFor();

 // A file dropped on the page goes the same way. The wrong kind of file is refused in place.
 await home();await page.locator('.hero [data-pick]').setInputFiles({name:'notes.docx',mimeType:'application/msword',buffer:Buffer.from('x')});
 await page.locator('.hero [data-pick-error]').filter({hasText:'PDF, JPG and PNG'}).waitFor();
 const bytes=[...(await make(2))];
 await page.evaluate(b=>{const data=new DataTransfer();data.items.add(new File([new Uint8Array(b)],'dropped.pdf',{type:'application/pdf'}));document.body.dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}));},bytes);
 await page.waitForURL(/tool=organize$/);await page.locator('#filelist .file').waitFor();

 // The press runs while a job does and leaves with it.
 await page.locator('[data-workspace-tool="grayscale"]').click();await page.locator('#filelist .file').waitFor();
 await page.evaluate(()=>{window.pressSeen=false;new MutationObserver(()=>{if(!document.querySelector('#press-run').hidden)window.pressSeen=true;}).observe(document.querySelector('#press-run'),{attributes:true});});
 await page.locator('#run').click();await page.locator('#result a').first().waitFor();
 assert.equal(await page.evaluate(()=>window.pressSeen),true);assert.equal(await page.locator('#press-run').isVisible(),false);

 // Motion off: the board shows its finished word straight away and the press stands still.
 const calm=await browser.newPage({reducedMotion:'reduce'});await calm.goto('http://localhost:5173/');
 await calm.locator('[data-job="split"]').click();assert.equal((await calm.locator('[data-ticket-name]').textContent()).trim(),'SPLIT');
 await calm.locator('[data-lever]').click();assert.equal(await calm.evaluate(()=>document.querySelector('.press-floor').getAnimations({subtree:true}).length),0);

 assert.deepEqual(outside,[],'The site must not contact other hosts');assert.deepEqual(errors,[]);
 console.log('Job board, file handoff, drop, press run, reduced motion and no outside requests passed.');
}finally{await browser.close();}
