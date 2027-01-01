// Carries files chosen on the welcome page into the app. They wait in this browser's own storage for the
// moment it takes the app to open, then they are removed. Nothing goes over the network.
const DB='paperwork-handoff',STORE='files',KEY='waiting';

function openDb(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB,1);
  request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
async function run(work){
 const db=await openDb();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,'readwrite'),request=work(tx.objectStore(STORE));
   tx.oncomplete=()=>resolve(request?.result);tx.onerror=tx.onabort=()=>reject(tx.error);
  });
 }finally{db.close();}
}

export const leaveFiles=files=>run(store=>store.put([...files],KEY));
export async function collectFiles(){
 const files=await run(store=>store.get(KEY));
 if(files)await run(store=>store.delete(KEY));
 return files||[];
}
export const clearFiles=()=>run(store=>store.delete(KEY));

const isImage=file=>/\.(png|jpe?g)$/i.test(file.name);
/** Which tool suits files that arrived without one: pictures become a PDF, several PDFs get merged, one gets opened. */
export function toolFor(files){
 if(files.length&&files.every(isImage))return 'images';
 return files.length>1?'merge':'organize';
}
