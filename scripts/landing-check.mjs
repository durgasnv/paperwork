import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/home/durga/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 await page.goto('http://localhost:5173');
 assert.match(await page.title(),/Your desk is a mess/);
 assert.equal(await page.locator('#grid').count(),0);
 assert.equal(await page.locator('script[src="app.js"]').count(),0);
 assert.ok(!requests.some(url=>/\/vendor\/|\/app\.js/.test(url)));
 assert.equal(await page.locator('[data-tool]').count(),12);
 // Plain-language search pops up the matching tool and carries over the page numbers.
 await page.locator('#ask').fill('delete pages 3 and 5');
 const top=page.locator('#ask-results [data-index="0"]');
 assert.match(await top.textContent(),/Remove pages/);assert.match(await top.getAttribute('href'),/tool=remove&pages=3%2C5/);
 await page.locator('#ask').fill('make this smaller than 2 MB');assert.match(await top.textContent(),/Compress PDF.*under 2 MB/);
 await page.locator('#ask').fill('zzqx');assert.match(await page.locator('#ask-results').textContent(),/No tool for/);
 await page.locator('#ask').fill('');
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:1100});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Landing overflow at ${width}`);
  if(width===1440)await page.screenshot({path:'/tmp/paperwork-landing-desktop.png',fullPage:true});
  if(width===390)await page.screenshot({path:'/tmp/paperwork-landing-mobile.png',fullPage:true});
 }
 await page.locator('summary',{hasText:'Are my documents uploaded?'}).click();
 assert.equal(await page.locator('details[open]').count(),1);assert.match(await page.locator('details[open] p').textContent(),/aren’t sent/);
 await page.getByRole('link',{name:'tools',exact:true}).click();assert.equal(new URL(page.url()).hash,'#tools');
 const links=await page.locator('a[href]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.getAttribute('href')))]);
 for(const href of links){if(href.startsWith('#'))assert.equal(await page.locator(href).count(),1);else{const response=await page.request.get(new URL(href,page.url()).href);assert.equal(response.status(),200);}}
 await page.getByRole('link',{name:'Open Paperwork',exact:false}).first().click();
 assert.match(page.url(),/\/app\.html$/);await page.locator('.card').first().waitFor();assert.equal(await page.locator('.card').count(),12);
 await page.getByRole('link',{name:'About Paperwork',exact:true}).click();assert.equal(new URL(page.url()).pathname,'/');
 for(const tool of ['organize','compress','images','watermark']){
  await page.goto(`http://localhost:5173/app.html?tool=${tool}`);
  assert.equal(await page.locator('#workspace').evaluate(n=>n.open),true);
  assert.equal(await page.locator(`[data-workspace-tool="${tool}"]`).getAttribute('aria-current'),'page');
  await page.locator('#close').click();assert.equal(await page.locator('#workspace').isVisible(),false);
 }
 await page.goto('http://localhost:5173/app.html?tool=unknown');assert.equal(await page.locator('#workspace').isVisible(),false);
 assert.deepEqual(errors,[]);console.log('Landing responsive layout, image, FAQ, anchors, all links, dashboard entry/return and tool deep links passed.');
}finally{await browser.close();}
