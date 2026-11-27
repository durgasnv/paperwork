import test from 'node:test';
import assert from 'node:assert/strict';
import {processBatch} from '../../dist/batch.js';
const file=(name,length=10)=>({name,arrayBuffer:async()=>new Uint8Array(length).buffer});
test('batch continues after a failed input and runs sequentially',async()=>{
 let running=0,peak=0;const events=[];
 const results=await processBatch([file('one.pdf'),file('bad.pdf'),file('two.pdf')],{
  process:async(bytes,f)=>{running++;peak=Math.max(peak,running);await new Promise(r=>setTimeout(r,1));running--;if(f.name==='bad.pdf')throw new Error('invalid PDF');return bytes.slice(0,5);},
  onProgress:event=>events.push(event.status)
 });
 assert.equal(peak,1);assert.deepEqual(results.map(r=>r.status),['success','error','success']);
 assert.deepEqual(events,['processing','success','processing','error','processing','success']);
 assert.equal(results[2].outputSize,5);
});
test('output names are safe, unique and case-insensitive',async()=>{
 const results=await processBatch([file('../Report.pdf'),file('report.pdf'),file('Report-compressed-2.pdf'),file('report.pdf')],{process:async b=>b.slice(0,1)});
 assert.equal(new Set(results.map(r=>r.name.toLowerCase())).size,4);
 assert.ok(results.every(r=>!/[\\/]/.test(r.name)));
 assert.equal(results[0].name,'Report-compressed.pdf');assert.equal(results[1].name,'report-compressed-2.pdf');
});
test('batch keeps original bytes when compression provides no saving',async()=>{
 const results=await processBatch([file('optimized.pdf')],{process:async()=>new Uint8Array(20)});
 assert.equal(results[0].unchanged,true);assert.equal(results[0].outputSize,10);
});
test('password errors are reported and an entirely failed batch has no successful output',async()=>{
 const results=await processBatch([file('locked.pdf')],{process:async()=>{throw new Error('encrypted PDF');}});
 assert.equal(results[0].status,'error');assert.match(results[0].message,/Password protected/);
});
