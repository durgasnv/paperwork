import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdf from 'pdf-lib';
import {numberOptions,pageLabels,transform} from '../../dist/engine.js';

const fixture=async n=>{const d=await pdf.PDFDocument.create();for(let i=0;i<n;i++)d.addPage([400,600]);return d.save();};

test('number options default to bottom centre "n / total" from 1',()=>{
 assert.deepEqual(numberOptions({}),{position:'bottom-center',format:'{n} / {total}',start:1,skipFirst:false,size:11});
});

test('number options reject bad settings',()=>{
 for(const o of [{position:'center'},{position:'middle-left'},{format:''},{format:'Page'},{format:'x'.repeat(41)},{start:0},{start:1.5},{start:100000},{size:5},{size:40}])
  assert.throws(()=>numberOptions(o),undefined,JSON.stringify(o));
});

test('labels follow format, start number and skipped cover page',()=>{
 assert.deepEqual(pageLabels(3,numberOptions({})),['1 / 3','2 / 3','3 / 3']);
 assert.deepEqual(pageLabels(3,numberOptions({format:'Page {n} of {total}',start:5})),['Page 5 of 7','Page 6 of 7','Page 7 of 7']);
 assert.deepEqual(pageLabels(4,numberOptions({format:'{n}',skipFirst:true})),[null,'1','2','3']);
});

test('numbering keeps every page and accepts all positions',async()=>{
 for(const position of ['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right']){
  const out=await pdf.PDFDocument.load(await transform(pdf,'numbers',[await fixture(3)],{position,format:'Page {n}',skipFirst:true}));
  assert.equal(out.getPageCount(),3);
 }
});
