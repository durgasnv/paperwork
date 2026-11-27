import test from 'node:test';import assert from 'node:assert/strict';import * as pdf from 'pdf-lib';
import {sheetLayout,arrangeSheets} from '../../dist/sheets.js';import {createHistory} from '../../dist/history.js';import {watermarkImage} from '../../dist/image-watermark.js';
test('manual orientation, zero spacing and border exports',async()=>{
 assert.equal(sheetLayout(4,'letter',{orientation:'landscape'}).width,792);assert.equal(sheetLayout(2,'a4',{orientation:'portrait'}).width,595.28);
 for(const options of [{margin:73},{gap:37},{margin:-1},{orientation:'sideways'}])assert.throws(()=>sheetLayout(2,'a4',options));
 const d=await pdf.PDFDocument.create();for(let i=0;i<3;i++)d.addPage([200,300]).drawText(`Page ${i+1}`);
 const output=await pdf.PDFDocument.load(await arrangeSheets(pdf,await d.save(),{perSheet:2,paper:'letter',orientation:'portrait',margin:0,gap:0,borders:true}));assert.equal(output.getPageCount(),2);assert.equal(output.getPage(0).getWidth(),612);
 const commands=output.getPage(0).node.Contents().asArray().map(ref=>Buffer.from(pdf.decodePDFRawStream(output.context.lookup(ref)).decode()).toString()).join('');assert.match(commands,/0.5 w/);assert.match(commands,/\nh\nS\n/);
});
test('history restores all page fields and truncates redo after a new edit',()=>{
 const h=createHistory([{index:0,rotation:0},{index:1,rotation:0}]);h.push([{index:1,rotation:90}]);assert.equal(h.canUndo,true);assert.deepEqual(h.undo(),[{index:0,rotation:0},{index:1,rotation:0}]);assert.equal(h.canRedo,true);assert.deepEqual(h.redo(),[{index:1,rotation:90}]);h.undo();h.push([{index:0,rotation:180}]);assert.equal(h.canRedo,false);h.reset([]);assert.equal(h.canUndo,false);
});
test('image watermark embeds an image with opacity on rotated pages and rejects invalid input',async()=>{
 const d=await pdf.PDFDocument.create();d.addPage([300,400]);d.addPage([300,400]).setRotation(pdf.degrees(90));
 const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1EAAAAASUVORK5CYII=','base64'));
 const options={imageBytes:png,imageType:'png',widthPercent:30,position:'bottom-right',opacity:.4};
 const input=await d.save(),out=await pdf.PDFDocument.load(await watermarkImage(pdf,input,options));
 assert.equal(out.getPageCount(),2);for(const p of out.getPages()){assert.ok(p.node.Resources().lookup(pdf.PDFName.of('XObject')).keys().length>0);assert.match(p.node.Resources().toString(),/\/ca 0.4/);}
 for(const invalid of [{widthPercent:0},{opacity:0},{imageBytes:new Uint8Array()},{position:'outside'}])await assert.rejects(watermarkImage(pdf,input,{...options,...invalid}));
});
