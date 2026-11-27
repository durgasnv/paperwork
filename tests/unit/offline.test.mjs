import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {precacheBlock} from '../../scripts/precache.mjs';

test('sw.js offline file list is up to date (run npm run build)',async()=>{
 const {block}=await precacheBlock('dist'),sw=await readFile('dist/sw.js','utf8');
 assert.ok(sw.includes(block),'dist/sw.js precache list is stale. Run npm run build.');
});

test('offline list covers both pages and the PDF libraries',async()=>{
 const sw=await readFile('dist/sw.js','utf8'),list=JSON.parse(sw.match(/const PRECACHE=(\[.*\]);/)[1]);
 for(const f of ['./','index.html','app.html','app.js','engine.js','vendor/pdf-lib.js','vendor/pdf.mjs','vendor/pdf.worker.mjs','vendor/fflate.js','manifest.webmanifest'])assert.ok(list.includes(f),f);
 assert.ok(!list.includes('sw.js'));
});
