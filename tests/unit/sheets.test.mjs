import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdf from 'pdf-lib';
import {sheetLayout,arrangeSheets} from '../../dist/sheets.js';
test('sheet orientation follows the grid and validates counts',()=>{
 for(const n of [1,2,4,6,9,16]){const p=sheetLayout(n);assert.equal(p.orientation,[2,6].includes(n)?'Landscape':'Portrait');assert.equal(p.rows*p.columns,n);}
 for(const n of [0,3,7,-1,2.5,'bad'])assert.throws(()=>sheetLayout(n));assert.throws(()=>sheetLayout(2,'unknown'));
});
test('multi-page sheets have expected size and number, including blanks and final partial sheet',async()=>{
 const doc=await pdf.PDFDocument.create();for(let i=0;i<7;i++){const p=doc.addPage([300,400]);if(i!==3)p.drawText(`PAGE ${i+1}`,{x:20,y:200});p.setRotation(pdf.degrees((i%4)*90));}
 for(const n of [1,2,4,6,9,16])for(const paper of ['a4','letter']){
  const result=await pdf.PDFDocument.load(await arrangeSheets(pdf,await doc.save(),{perSheet:n,paper})),layout=sheetLayout(n,paper);
  assert.equal(result.getPageCount(),Math.ceil(7/n));
  for(const p of result.getPages()){assert.equal(p.getWidth(),layout.width);assert.equal(p.getHeight(),layout.height);assert.equal(p.getRotation().angle,0);}
 }
});
