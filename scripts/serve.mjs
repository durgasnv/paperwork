// Minimal static server for dist/ (no dependencies). Usage: node scripts/serve.mjs [port]
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {extname,join,normalize,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root=resolve('dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.md':'text/plain','.LICENSE':'text/plain'};

export function serve(port=5173){
 const server=createServer(async(req,res)=>{
  const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname)).replace(/^([/\\])+/,'');
  let file=join(root,path);
  if(!file.startsWith(root)){res.writeHead(403).end();return;}
  try{if((await stat(file)).isDirectory())file=join(file,'index.html');
   const body=await readFile(file);res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'}).end(body);}
  catch{res.writeHead(404,{'content-type':'text/plain'}).end('Not found');}
 });
 return new Promise(ok=>server.listen(port,()=>ok(server)));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.argv[2])||5173;
 await serve(port);console.log(`Paperwork running at http://localhost:${port}`);
}
