export function sheetLayout(value, paper='a4') {
 const count=Number(value),grids={1:[1,1],2:[2,1],4:[2,2],6:[3,2],9:[3,3],16:[4,4]};
 if(!Object.hasOwn(grids,count))throw new Error('Choose 1, 2, 4, 6, 9 or 16 pages per sheet.');
 if(!['a4','letter'].includes(paper))throw new Error('Choose A4 or Letter paper.');
 const [columns,rows]=grids[count],landscape=columns>rows;
 const [short,long]=paper==='a4'?[595.28,841.89]:[612,792];
 return {count,columns,rows,orientation:landscape?'Landscape':'Portrait',width:landscape?long:short,height:landscape?short:long};
}
export async function arrangeSheets(PDFLib,bytes,options={}) {
 const plan=sheetLayout(options.perSheet??2,options.paper??'a4');
 const source=await PDFLib.PDFDocument.load(bytes),output=await PDFLib.PDFDocument.create();
 const margin=18,gap=10,cellWidth=(plan.width-2*margin-gap*(plan.columns-1))/plan.columns,cellHeight=(plan.height-2*margin-gap*(plan.rows-1))/plan.rows;
 for(let index=0;index<source.getPageCount();index++){
  if(index%plan.count===0)output.addPage([plan.width,plan.height]);
  const page=source.getPage(index),crop=page.getCropBox();
  const rotation=((page.getRotation().angle%360)+360)%360;
  if(!page.node.Contents())continue;
  const embedded=await output.embedPage(page,{left:crop.x,bottom:crop.y,right:crop.x+crop.width,top:crop.y+crop.height});
  const turned=rotation===90||rotation===270,visibleWidth=turned?crop.height:crop.width,visibleHeight=turned?crop.width:crop.height;
  const scale=Math.min(cellWidth/visibleWidth,cellHeight/visibleHeight);
  const slot=index%plan.count,column=slot%plan.columns,row=Math.floor(slot/plan.columns);
  const left=margin+column*(cellWidth+gap)+(cellWidth-visibleWidth*scale)/2;
  const bottom=plan.height-margin-(row+1)*cellHeight-row*gap+(cellHeight-visibleHeight*scale)/2;
  const x=left+(rotation===180?visibleWidth*scale:rotation===270?visibleWidth*scale:0);
  const y=bottom+(rotation===90?visibleHeight*scale:rotation===180?visibleHeight*scale:0);
  output.getPage(output.getPageCount()-1).drawPage(embedded,{x,y,width:crop.width*scale,height:crop.height*scale,rotate:PDFLib.degrees(-rotation)});
 }
 return output.save();
}
