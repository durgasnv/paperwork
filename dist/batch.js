// Process one input at a time so page rendering does not multiply memory usage.
export async function processBatch(files, {process, onProgress=()=>{}}) {
  const results=[];
  const used=new Set(['batch-report.json']);
  for(const [index,file] of files.entries()){
    onProgress({index,total:files.length,file,status:'processing'});
    try {
      const input=new Uint8Array(await file.arrayBuffer());
      const processed=await process(input,file,index);
      if(!(processed instanceof Uint8Array))throw new Error('No PDF output was produced.');
      const output=processed.length<input.length?processed:input;
      const base=(file.name.split(/[\\/]/).pop()||'document.pdf').replace(/\.pdf$/i,'').replace(/[<>:"|?*\x00-\x1f]/g,'_').replace(/^\.+/,'_').trim()||'document';
      let number=1,name=`${base}-compressed.pdf`;
      while(used.has(name.toLowerCase()))name=`${base}-compressed-${++number}.pdf`;
      used.add(name.toLowerCase());
      const result={status:'success',originalName:file.name,name,bytes:output,inputSize:input.length,outputSize:output.length,unchanged:output===input};
      results.push(result);onProgress({index,total:files.length,file,status:'success',result});
    }catch(error){
      const message=/encrypt|password/i.test(error.message)?'Password protected. Use an unlocked copy.':'Could not process this PDF. It may be damaged or unsupported.';
      const result={status:'error',originalName:file.name,message};
      results.push(result);onProgress({index,total:files.length,file,status:'error',result});
    }
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  return results;
}
