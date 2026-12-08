import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdf from 'pdf-lib';
import {transform} from '../../dist/engine.js';
import {reverseOrder,interleaveHalves,cropOptions,cropPdf,signPdf,readForm,fillForm,readMetadata,writeMetadata,MM} from '../../dist/pdf-edit.js';
const PNG=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0));
async function fixture(count,size=[600,800]){const d=await pdf.PDFDocument.create();for(let i=0;i<count;i++)d.addPage(size);return d.save();}

test('scan helpers reverse and interleave two-sided scans',()=>{
 assert.deepEqual(reverseOrder([1,2,3]),[3,2,1]);
 // Fronts 1,3,5 then backs scanned last-first: 6,4,2.
 assert.deepEqual(interleaveHalves(['1','3','5','6','4','2']),['1','2','3','4','5','6']);
 assert.deepEqual(interleaveHalves(['1','3','2','4'],{backsReversed:false}),['1','2','3','4']);
 assert.deepEqual(interleaveHalves(['1','3','5','4','2']),['1','2','3','4','5']);
});
test('organizer inserts blank pages sized like the page before them',async()=>{
 const out=await pdf.PDFDocument.load(await transform(pdf,'organize',[await fixture(2,[300,500])],{layout:[{index:0,rotation:90},{blank:true,rotation:0},{index:1,rotation:0}]}));
 assert.equal(out.getPageCount(),3);assert.deepEqual(Object.values(out.getPage(1).getSize()),[500,300]);
});
test('crop margins follow the visible page, including rotated pages',async()=>{
 assert.throws(()=>cropOptions({}),/at least one/);assert.throws(()=>cropOptions({top:-1}),/between 0 and 500/);
 const source=await pdf.PDFDocument.load(await fixture(2));source.getPage(1).setRotation(pdf.degrees(90));
 const margins=cropOptions({top:10,left:20});
 const out=await pdf.PDFDocument.load(await cropPdf(pdf,await source.save(),{margins}));
 const near=(a,b)=>assert.ok(Math.abs(a-b)<0.01,`${a} vs ${b}`);
 const a=out.getPage(0).getCropBox();near(a.x,20*MM);near(a.y,0);near(a.width,600-20*MM);near(a.height,800-10*MM);
 // Rotated 90° clockwise: visible top is the PDF's left edge, visible left is the PDF's bottom.
 const b=out.getPage(1).getCropBox();near(b.x,10*MM);near(b.y,20*MM);near(b.width,600-10*MM);near(b.height,800-20*MM);
 await assert.rejects(cropPdf(pdf,await fixture(1),{margins:cropOptions({left:200,right:200})}),/half an inch/);
});
test('signature lands at the placed spot and the date is written below it',async()=>{
 await assert.rejects(signPdf(pdf,await fixture(1),{image:PNG,placements:[]}),/Click a page/);
 const out=await pdf.PDFDocument.load(await signPdf(pdf,await fixture(2),{image:PNG,placements:[{page:1,x:.5,y:.75,width:.25,height:.1}],date:'7 Dec 2026'}));
 assert.equal(out.getPage(1).node.Resources().lookup(pdf.PDFName.of('XObject')).keys().length,1);
 const c=out.getPage(1).node.Contents(),streams=c.asArray?c.asArray().map(r=>out.context.lookup(r)):[c];
 const ops=streams.map(s=>new TextDecoder().decode(pdf.decodePDFRawStream(s).decode())).join('\n');
 // x = .5 × 600, bottom = 800 − (.75 + .1) × 800, size .25 × 600 by .1 × 800.
 assert.match(ops,/1 0 0 1 300 120 cm[\s\S]*150 0 0 80 0 0 cm/);assert.match(ops,/ Tj/,"date line is drawn");
});
test('forms are read, filled and optionally flattened',async()=>{
 const d=await pdf.PDFDocument.create(),page=d.addPage([600,800]),form=d.getForm();
 form.createTextField('name').addToPage(page,{x:50,y:700});
 form.createCheckBox('agree').addToPage(page,{x:50,y:650});
 const dd=form.createDropdown('country');dd.addOptions(['India','Japan']);dd.addToPage(page,{x:50,y:600});
 const bytes=await d.save(),fields=await readForm(pdf,bytes);
 assert.deepEqual(fields.map(f=>[f.name,f.kind]),[['name','text'],['agree','checkbox'],['country','dropdown']]);
 const filled=await pdf.PDFDocument.load(await fillForm(pdf,bytes,{values:{name:'Durga',agree:true,country:'Japan'}}));
 assert.equal(filled.getForm().getTextField('name').getText(),'Durga');assert.equal(filled.getForm().getCheckBox('agree').isChecked(),true);
 const flat=await pdf.PDFDocument.load(await fillForm(pdf,bytes,{values:{name:'A'},flatten:true}));assert.equal(flat.getForm().getFields().length,0);
 await assert.rejects(fillForm(pdf,await fixture(1),{values:{}}),/no fillable fields/);
});
test('metadata is edited, or stripped along with the XMP copy',async()=>{
 const d=await pdf.PDFDocument.create();d.addPage();d.setTitle('Old');d.setAuthor('Someone');
 const bytes=await d.save();
 assert.equal((await readMetadata(pdf,bytes)).title,'Old');
 const edited=await readMetadata(pdf,await writeMetadata(pdf,bytes,{values:{title:'New title',author:''}}));
 assert.equal(edited.title,'New title');assert.equal(edited.author,'');
 const stripped=await readMetadata(pdf,await writeMetadata(pdf,bytes,{strip:true}));
 assert.deepEqual([stripped.title,stripped.author,stripped.producer,stripped.created,stripped.xmp],['','','','',false]);
});
