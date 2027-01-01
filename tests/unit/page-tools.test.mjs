import test from 'node:test';
import assert from 'node:assert/strict';
import * as pdf from 'pdf-lib';
import {redactPdf,paintBoxes,addTextPdf,headerOptions,headerStamps,headerPdf,resizePdf,textFromItems,joinPages} from '../../dist/page-tools.js';
import {MM} from '../../dist/pdf-edit.js';
const {PDFDocument,PDFName,PDFHexString,PDFString}=pdf;
const JPG=new Uint8Array(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==','base64'));
const near=(a,b,by=.01)=>assert.ok(Math.abs(a-b)<by,`${a} vs ${b}`);
const picture=async()=>({bytes:JPG,width:600,height:800});
// Everything a reader could dig out of a file: every object, with every stream unpacked and hex text decoded.
async function everything(bytes){
 const doc=await PDFDocument.load(bytes,{updateMetadata:false});let all='';
 for(const [,object] of doc.context.enumerateIndirectObjects()){
  all+=object.toString()+'\n';
  if(object instanceof pdf.PDFRawStream){try{all+=Buffer.from(pdf.decodePDFRawStream(object).decode()).toString('latin1')+'\n';}catch{/* images */}}
 }
 return all+all.replace(/<([0-9A-Fa-f\s]+)>/g,(_,hex)=>Buffer.from(hex.replace(/\s/g,''),'hex').toString('latin1').replaceAll('\0',''));
}
const drawn=(doc,index)=>{const c=doc.getPage(index).node.Contents();return (c.asArray?c.asArray().map(r=>doc.context.lookup(r)):[c]).map(s=>Buffer.from(pdf.decodePDFRawStream(s).decode()).toString('latin1')).join('\n');};

test('redacted text cannot be found anywhere in the new file',async()=>{
 const d=await PDFDocument.create();d.setTitle('SECRET title');
 const font=await d.embedFont('Helvetica');
 const [one,two,three]=[0,1,2].map(()=>d.addPage([600,800]));
 one.drawText('PUBLIC one',{x:50,y:700,font});two.drawText('SECRET body',{x:50,y:700,font});three.drawText('PUBLIC three',{x:50,y:700,font});
 // One resource list shared by every page, holding a text block only page 2 shows.
 const block=d.context.register(d.context.stream('BT /F1 12 Tf (SECRET shared block) Tj ET',{Type:'XObject',Subtype:'Form',BBox:[0,0,100,100]}));
 one.node.Resources().set(PDFName.of('XObject'),d.context.obj({Hidden:block}));
 // A link from page 1 to page 2, a note on page 2, and one field shown on both pages through a common parent.
 const note=d.context.register(d.context.obj({Type:'Annot',Subtype:'Text',Rect:[0,0,9,9],Contents:PDFString.of('SECRET note')}));
 const link=d.context.register(d.context.obj({Type:'Annot',Subtype:'Link',Rect:[0,0,9,9],Dest:[two.ref,'Fit'],Popup:note}));
 one.node.set(PDFName.of('Annots'),d.context.obj([link]));two.node.set(PDFName.of('Annots'),d.context.obj([note]));
 const form=d.getForm();form.createTextField('person.city').addToPage(one,{x:50,y:500});
 const hidden=form.createTextField('person.salary');hidden.setText('SECRET salary');hidden.addToPage(two,{x:50,y:500});
 const source=await d.save();assert.match(await everything(source),/SECRET shared block/);assert.match(await everything(source),/SECRET salary/);
 const out=await redactPdf(pdf,source,{pages:[1],rasterize:picture}),all=await everything(out);
 assert.doesNotMatch(all,/SECRET/);assert.match(all,/PUBLIC one/);assert.match(all,/PUBLIC three/);
 const doc=await PDFDocument.load(out);assert.equal(doc.getPageCount(),3);
 assert.equal(doc.getPage(1).node.Resources().lookup(PDFName.of('XObject')).keys().length,1);
});
test('redaction keeps what untouched pages really use, and pictures pages it cannot check',async()=>{
 const d=await PDFDocument.create(),one=d.addPage([600,800]);d.addPage([600,800]);d.addPage([600,800]);
 const inner=d.context.register(d.context.stream('(INNER) Tj',{Type:'XObject',Subtype:'Form',BBox:[0,0,9,9]}));
 const outer=d.context.register(d.context.stream('/In Do',{Type:'XObject',Subtype:'Form',BBox:[0,0,9,9]}));
 one.node.set(PDFName.of('Resources'),d.context.obj({XObject:{Out:outer,In:inner}}));
 one.node.set(PDFName.of('Contents'),d.context.register(d.context.stream('q /Out Do Q')));
 d.getPage(2).node.set(PDFName.of('Contents'),d.context.register(d.context.stream('SECRET?',{Filter:'Unknown'})));
 const asked=[],out=await redactPdf(pdf,await d.save(),{pages:[1],rasterize:index=>{asked.push(index);return picture();}});
 assert.deepEqual(asked,[1,2]);const all=await everything(out);assert.match(all,/INNER/);assert.doesNotMatch(all,/SECRET/);
 await assert.rejects(redactPdf(pdf,await d.save(),{pages:[],rasterize:picture}),/Drag a box/);
});
test('redaction boxes are painted to cover at least the whole box',()=>{
 const calls=[];paintBoxes({fillRect:(...a)=>calls.push(a)},[{x:.101,y:.2,width:.3,height:.1}],1000,1000);
 const [x,y,w,h]=calls[0];assert.ok(x<=101&&y<=200&&x+w>=401&&y+h>=300);
});
test('added text lands where it was placed, line by line, on turned pages too',async()=>{
 const d=await PDFDocument.create();d.addPage([600,800]);d.addPage([600,800]).setRotation(pdf.degrees(90));const source=await d.save();
 const item={x:.5,y:.25,text:'Hello\nthere',size:20,color:'#ff0000'};
 const doc=await PDFDocument.load(await addTextPdf(pdf,source,{items:[{...item,page:0},{...item,page:1},{...item,page:0,text:'  '}]}));
 const spots=index=>[...drawn(doc,index).matchAll(/([-\d.]+) ([-\d.]+) Tm/g)].map(m=>[+m[1],+m[2]]);
 const a=spots(0);assert.equal(a.length,2);near(a[0][0],300);near(a[0][1],800-200-18.93);near(a[1][1],a[0][1]-24);
 // Visible page is 800 × 600: x=400, down 150+18.93, which is (down, across) in the turned page's own space.
 const b=spots(1);near(b[0][0],168.93);near(b[0][1],400);
 await assert.rejects(addTextPdf(pdf,source,{items:[{...item,page:0,text:'नमस्ते'}]}),/Latin/);
 await assert.rejects(addTextPdf(pdf,source,{items:[{...item,page:0,size:2}]}),/6 and 120/);
 await assert.rejects(addTextPdf(pdf,source,{items:[]}),/type some text/);
});
test('headers and footers fill in their values and can skip the cover',async()=>{
 assert.throws(()=>headerOptions({}),/header or a footer/);assert.throws(()=>headerOptions({header:'x',size:99}),/Header size/);
 const settings=headerOptions({header:'{file}',footer:'{page} of {total}, {date} {other}',footerAlign:'right',skipFirst:true});
 const stamps=headerStamps(2,settings,{file:'plan',date:'1 Jan 2027'});
 assert.deepEqual(stamps[0],[]);assert.deepEqual(stamps[1].map(s=>[s.text,s.position]),[['plan','top-center'],['2 of 2, 1 Jan 2027 {other}','bottom-right']]);
 const d=await PDFDocument.create();d.addPage([600,800]);const source=await d.save();
 const doc=await PDFDocument.load(await headerPdf(pdf,source,{header:'Top',footer:'End'}));assert.equal(drawn(doc,0).match(/ Tj/g).length,2);
 await assert.rejects(headerPdf(pdf,source,{header:'{file}'},{file:'रिपोर्ट'}),/Latin/);
});
test('resize fits every page on the paper without stretching',async()=>{
 const d=await PDFDocument.create();d.addPage([300,400]).drawText('Hi',{x:10,y:10});d.addPage([1000,500]);
 const turned=d.addPage([300,400]);turned.setRotation(pdf.degrees(90));turned.setCropBox(50,50,200,300);turned.drawText('x');
 const source=await d.save(),doc=await PDFDocument.load(await resizePdf(pdf,source,{paper:'letter'}));
 const size=i=>{const {width,height}=doc.getPage(i).getCropBox();return [width,height];};
 assert.deepEqual(size(0),[612,792]);assert.deepEqual(size(1),[792,612]);
 // Turned page looks landscape, so its own space stays portrait.
 assert.deepEqual(size(2),[612,792]);
 assert.match(drawn(doc,0),/1\.98 0 0 1\.98 0 0 cm\s+0 0 300 400 re\s+W\s+n/);
 // Cropped page: 200 × 300 scaled by 2.64 is 528 × 792, centred across.
 const box=doc.getPage(2).getMediaBox();near(box.x,50*2.64-42);near(box.y,50*2.64);
 const withMargin=await PDFDocument.load(await resizePdf(pdf,source,{paper:'a4',orientation:'portrait',margin:10}));
 assert.match(drawn(withMargin,0),new RegExp(`^q\\s+${((595.28-20*MM)/300).toFixed(4).slice(0,5)}`));
 await assert.rejects(resizePdf(pdf,source,{margin:90}),/0 and 50/);
});
test('page text keeps line breaks and flags pages with none',()=>{
 assert.equal(textFromItems([{str:'One',hasEOL:false},{str:' ',hasEOL:false},{str:'line ',hasEOL:true},{str:'Two',hasEOL:false},{type:'beginMarkedContent'}]),'One line\nTwo');
 assert.equal(joinPages(['A','']),'--- Page 1 ---\nA\n\n--- Page 2 ---\n[No text on this page]\n');assert.equal(joinPages(['A','','B'],{labels:false}),'A\n\nB\n');
});
