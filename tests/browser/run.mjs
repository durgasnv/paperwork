// Runs every browser check against a local server. Usage: npm run test:browser [-- name ...]
import {readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {serve} from '../../scripts/serve.mjs';

const dir=fileURLToPath(new URL('.',import.meta.url));
const only=process.argv.slice(2);
const checks=(await readdir(dir)).filter(f=>f.endsWith('.check.mjs')&&(!only.length||only.some(n=>f.startsWith(n)))).sort();
const server=await serve(5173);
let failed=0;
for(const check of checks){
 const code=await new Promise(done=>spawn(process.execPath,[dir+check],{stdio:['ignore','inherit','inherit']}).on('exit',done));
 console.log(`${code===0?'✓':'✗'} ${check}`);if(code!==0)failed++;
}
server.close();
console.log(`\n${checks.length-failed}/${checks.length} browser checks passed.`);
process.exit(failed?1:0);
