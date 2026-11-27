import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdf from 'pdf-lib';
import {parsePages,transform} from '../../dist/engine.js';
async function fixture(count){const d=await pdf.PDFDocument.create();for(let i=0;i<count;i++)d.addPage([300+i,400]);return d.save();}
test('range parsing checks boundaries, syntax, duplicate pages and order',()=>{assert.deepEqual(parsePages('3, 1-2, 2',3),[2,0,1]);for(const v of ['0','4','2-1','a','1,',''])assert.throws(()=>parsePages(v,3));});
test('merge preserves source order and dimensions',async()=>{const out=await transform(pdf,'merge',[await fixture(2),await fixture(1)]);const d=await pdf.PDFDocument.load(out);assert.equal(d.getPageCount(),3);assert.deepEqual(d.getPages().map(p=>p.getWidth()),[300,301,300]);});
test('extraction and removal operate on selected pages',async()=>{const input=await fixture(4);const selected=await pdf.PDFDocument.load(await transform(pdf,'extract',[input],{pages:'4,2'}));assert.deepEqual(selected.getPages().map(p=>p.getWidth()),[303,301]);const removed=await pdf.PDFDocument.load(await transform(pdf,'remove',[input],{pages:'2-3'}));assert.deepEqual(removed.getPages().map(p=>p.getWidth()),[300,303]);await assert.rejects(transform(pdf,'remove',[input],{pages:'1-4'}));});
test('rotation changes all page rotations',async()=>{const d=await pdf.PDFDocument.load(await transform(pdf,'rotate',[await fixture(2)],{angle:90}));assert.deepEqual(d.getPages().map(p=>p.getRotation().angle),[90,90]);});
test('watermark, numbering and lossless output remain valid PDFs',async()=>{for(const kind of ['watermark','numbers','compress']){const d=await pdf.PDFDocument.load(await transform(pdf,kind,[await fixture(2)],{text:'CONFIDENTIAL'}));assert.equal(d.getPageCount(),2);}});

test('organizer preserves page identity, order and existing rotation',async()=>{
 const original=await pdf.PDFDocument.load(await fixture(3));original.getPage(2).setRotation(pdf.degrees(90));
 const result=await pdf.PDFDocument.load(await transform(pdf,'organize',[await original.save()],{layout:[{index:2,rotation:90},{index:0,rotation:270}]}));
 assert.deepEqual(result.getPages().map(p=>p.getWidth()),[302,300]);
 assert.deepEqual(result.getPages().map(p=>p.getRotation().angle),[180,270]);
});
test('organizer rejects empty, invalid and duplicate pages',async()=>{
 const input=await fixture(2);
 for(const layout of [[],[{index:2,rotation:0}],[{index:0,rotation:45}],[{index:0,rotation:0},{index:0,rotation:90}]])await assert.rejects(transform(pdf,'organize',[input],{layout}));
});
