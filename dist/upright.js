// Phones store photos sideways with an EXIF "turn me" note. PDFs ignore that note, so such photos are redrawn upright.

/** The EXIF orientation of a JPEG, 1 to 8. 1 means it is already the right way up. */
export function jpegTurn(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 try{
  if(view.getUint16(0)!==0xffd8)return 1;
  for(let at=2;at+4<view.byteLength;){
   const marker=view.getUint16(at),length=view.getUint16(at+2);
   if(marker===0xffda||marker>>8!==0xff)return 1;
   if(marker===0xffe1&&view.getUint32(at+4)===0x45786966){
    const start=at+10,little=view.getUint16(start)===0x4949,dir=start+view.getUint32(start+4,little),count=view.getUint16(dir,little);
    for(let i=0;i<count;i++){
     const entry=dir+2+i*12;
     if(view.getUint16(entry,little)===0x0112){const turn=view.getUint16(entry+8,little);return turn>=1&&turn<=8?turn:1;}
    }
    return 1;
   }
   at+=2+length;
  }
 }catch{/* cut short or odd EXIF: treat it as upright */}
 return 1;
}

/** Bytes to put in a PDF: the original file, unless it needs turning. */
export async function uprightJpeg(file,bytes){
 if(jpegTurn(bytes)===1)return bytes;
 const url=URL.createObjectURL(file),picture=new Image();picture.src=url;
 try{
  await picture.decode();
  const canvas=document.createElement('canvas');canvas.width=picture.naturalWidth;canvas.height=picture.naturalHeight;canvas.getContext('2d').drawImage(picture,0,0);
  const blob=await new Promise(done=>canvas.toBlob(done,'image/jpeg',.95));canvas.width=canvas.height=0;
  return blob?new Uint8Array(await blob.arrayBuffer()):bytes;
 }finally{URL.revokeObjectURL(url);}
}
