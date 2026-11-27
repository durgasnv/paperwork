import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdf from 'pdf-lib';
import {watermarkOptions,watermarkPlacement,transform} from '../../dist/engine.js';
const positions=['top-left','top-center','top-right','middle-left','center','middle-right','bottom-left','bottom-center','bottom-right'];
test('watermark validation rejects invalid style settings and unsupported text',async()=>{
 for(const options of [{text:''},{text:'x',size:7},{text:'x',size:121},{text:'x',opacity:0},{text:'x',opacity:2},{text:'x',color:'red'},{text:'x',position:'outside'},{text:'x'.repeat(81)}])assert.throws(()=>watermarkOptions(options));
 const doc=await pdf.PDFDocument.create();doc.addPage();
 await assert.rejects(transform(pdf,'watermark',[await doc.save()],{text:'水'}),/Latin/);
});
test('all positions stay in the visible crop box for every page rotation',async()=>{
 const doc=await pdf.PDFDocument.create(),font=await doc.embedFont(pdf.StandardFonts.Helvetica);
 const page=doc.addPage([600,800]);page.setCropBox(30,50,400,600);
 for(const angle of [0,90,180,270]){
  page.setRotation(pdf.degrees(angle));
  const w=angle%180?600:400,h=angle%180?400:600;
  for(const position of positions){
   const settings=watermarkOptions({text:'CONFIDENTIAL',size:40,position});
   const placed=watermarkPlacement(page,font,settings),x=placed.x-30,y=placed.y-50;
   // Convert the PDF baseline back into viewer coordinates to check visible placement.
   const [u,v]=angle===0?[x,y]:angle===90?[y,400-x]:angle===180?[400-x,600-y]:[600-y,x];
   const width=font.widthOfTextAtSize(settings.text,placed.size),ascent=font.heightAtSize(placed.size,{descender:false}),descent=font.heightAtSize(placed.size)-ascent;
   assert.ok(u>=23.99&&u+width<=w-23.99);assert.ok(v-descent>=23.99&&v+ascent<=h-23.99);
   if(position.startsWith('top'))assert.ok(v>h/2);
   if(position.startsWith('bottom'))assert.ok(v<h/2);
   if(position.endsWith('left'))assert.ok(Math.abs(u-24)<.01);
   if(position.endsWith('right'))assert.ok(Math.abs(u+width-(w-24))<.01);
  }
 }
});
test('long watermarks fit small pages and PDF exports contain the chosen color and opacity',async()=>{
 const doc=await pdf.PDFDocument.create();doc.addPage([150,200]);doc.addPage([500,700]);
 const bytes=await transform(pdf,'watermark',[await doc.save()],{text:'CONFIDENTIAL '.repeat(6).trim(),position:'bottom-right',size:120,color:'#336699',opacity:.6});
 const result=await pdf.PDFDocument.load(bytes);assert.equal(result.getPageCount(),2);
 for(const page of result.getPages()){
  const commands=page.node.Contents().asArray().map(ref=>Buffer.from(pdf.decodePDFRawStream(result.context.lookup(ref)).decode()).toString()).join('\n');
  assert.match(commands,/0\.2 0\.4 0\.6 rg/);
  assert.match(page.node.Resources().toString(),/\/ca 0\.6/);
  const size=Number(commands.match(/\/Helvetica[^ ]* ([\d.]+) Tf/)[1]);
  assert.ok(size>0&&size<120);
 }
});
