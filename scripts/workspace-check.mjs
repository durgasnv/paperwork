import {chromium} from '@playwright/test';
import {PDFDocument} from 'pdf-lib';
import assert from 'node:assert/strict';
const doc=await PDFDocument.create();for(let n=1;n<=5;n++){const p=doc.addPage([400,550]);p.drawText(`YOUR NEXT BIG IDEA / ${n}`,{x:40,y:480,size:16});p.drawText('Make room for what matters.',{x:40,y:400,size:18});}
const content=Buffer.from(await doc.save());
const browser=await chromium.launch({executablePath:'/home/durga/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:5173/app.html');
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:1000});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Dashboard overflow at ${width}`);
  if(width===1440)await page.screenshot({path:'/tmp/paperwork-dashboard-desktop.png',fullPage:true});
  if(width===390)await page.screenshot({path:'/tmp/paperwork-dashboard-mobile.png',fullPage:true});
 }
 await page.locator('[data-filter="Organize"]').click();assert.equal(await page.locator('.card').count(),6);
 await page.locator('#search').fill('watermark');assert.equal(await page.locator('#empty').isVisible(),true);
 await page.locator('[data-filter="All tools"]').click();assert.equal(await page.locator('.card').count(),1);
 await page.locator('#search').fill('');assert.equal(await page.locator('.card').count(),12);
 await page.locator('#search').fill('turn pages upside down');await page.locator('#search-results [data-index="0"]').waitFor();
 assert.match(await page.locator('#search-results [data-index="0"]').textContent(),/Rotate PDF/);
 await page.locator('#search').press('Enter');assert.equal(await page.locator('#toolTitle').textContent(),'Rotate PDF');assert.equal(await page.locator('#angle').inputValue(),'180');await page.locator('#close').click();
 await page.locator('#search').fill('');
 await page.locator('[data-launch="compress"]').click();assert.equal(await page.locator('#toolTitle').textContent(),'Compress PDF');await page.locator('#close').click();
 await page.locator('[data-launch="organize"]').click();
 await page.locator('#files').setInputFiles({name:'ideas.pdf',mimeType:'application/pdf',buffer:content});
 await page.getByRole('button',{name:'Move page 2 earlier',exact:true}).waitFor();
 await page.locator('.page-tile[data-index="0"] .thumbnail-note').waitFor({state:'hidden'});
 const layout=await page.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();const dialog=rect('#workspace'),stage=rect('#document-stage'),settings=rect('.workspace-settings'),actions=rect('.workspace-actions');return {width:dialog.width,height:dialog.height,vw:innerWidth,vh:innerHeight,columns:settings.right<=stage.left+1,footer:actions.bottom<=innerHeight+1};});
 assert.equal(layout.width,layout.vw);assert.equal(layout.height,layout.vh);assert.ok(layout.columns&&layout.footer);
 await page.screenshot({path:'/tmp/paperwork-workspace-desktop.png',fullPage:false});
 await page.locator('[data-workspace-tool="watermark"]').click();
 await page.locator('#page-preview h3').filter({hasText:'Original document'}).waitFor();
 assert.equal(await page.locator('#filelist .file').count(),1);
 assert.equal(await page.locator('[data-workspace-tool="watermark"]').getAttribute('aria-current'),'page');
 assert.equal(await page.locator('.page-select').count(),0);
 await page.getByLabel('Position',{exact:true}).selectOption('bottom-right');await page.locator('#run').click();
 await page.locator('#sticky-download').waitFor();
 assert.equal(await page.locator('#sticky-download').getAttribute('href'),await page.locator('#result a').getAttribute('href'));
 await page.getByLabel('Text size (pt)',{exact:true}).fill('30');assert.equal(await page.locator('#sticky-download').isVisible(),false);
 for(const [width,height] of [[768,1000],[390,844],[320,720]]){
  await page.setViewportSize({width,height});
  const check=await page.evaluate(()=>{const root=document.querySelector('#workspace'),button=document.querySelector('#run').getBoundingClientRect();return {fits:root.scrollWidth<=root.clientWidth,visible:button.top>=0&&button.bottom<=innerHeight,main:document.querySelector('.workspace-body').scrollHeight>0};});
  assert.ok(check.fits&&check.visible&&check.main,`Workspace layout failed at ${width}`);
  await page.locator('.workspace-body').evaluate(n=>{n.scrollTop=n.scrollHeight;});
  const action=await page.locator('#run').boundingBox();assert.ok(action.y+action.height<=height);
  if(width===390)await page.screenshot({path:'/tmp/paperwork-workspace-mobile.png',fullPage:false});
 }
 await page.keyboard.press('Escape');assert.equal(await page.locator('#workspace').isVisible(),false);
 await page.waitForFunction(()=>!document.body.classList.contains('workspace-open'),null,{timeout:2000});
 await page.locator('[data-tool="compress"]').click();assert.equal(await page.locator('#filelist .file').count(),0);
 await page.locator('#close').click();assert.deepEqual(errors,[]);
 console.log('Full-page workspace, desktop columns, persistent actions, compatible file switching, read-only previews, download cleanup, Escape and 320/390/768px layouts passed.');
}finally{await browser.close();}
