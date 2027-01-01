import {precache} from './precache.mjs';
import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('dist/vendor',{recursive:true});
for(const [src,dest] of [['pdf-lib/dist/pdf-lib.min.js','pdf-lib.js'],['pdfjs-dist/build/pdf.mjs','pdf.mjs'],['pdfjs-dist/build/pdf.worker.mjs','pdf.worker.mjs'],['fflate/esm/browser.js','fflate.js']])await copyFile(`node_modules/${src}`,`dist/vendor/${dest}`);
console.log('Built Paperwork with locally bundled PDF libraries.');

for(const [src,dest] of [['pdf-lib/LICENSE.md','pdf-lib.LICENSE.md'],['pdfjs-dist/LICENSE','pdfjs.LICENSE'],['fflate/LICENSE','fflate.LICENSE']])await copyFile(`node_modules/${src}`,`dist/vendor/${dest}`);

// Fonts and the app's animation library are served from this site, so a visit contacts nobody else.
await mkdir('dist/fonts',{recursive:true});
const bricolage='node_modules/@fontsource-variable/bricolage-grotesque',b612='node_modules/@fontsource/b612-mono';
for(const [src,dest] of [[`${bricolage}/files/bricolage-grotesque-latin-opsz-normal.woff2`,'bricolage-latin.woff2'],[`${bricolage}/files/bricolage-grotesque-latin-ext-opsz-normal.woff2`,'bricolage-latin-ext.woff2'],[`${bricolage}/LICENSE`,'bricolage.LICENSE'],[`${b612}/files/b612-mono-latin-700-normal.woff2`,'b612-mono-latin-700.woff2'],[`${b612}/LICENSE`,'b612-mono.LICENSE']])await copyFile(src,`dist/fonts/${dest}`);
await mkdir('dist/motion',{recursive:true});
await copyFile('node_modules/motion/dist/motion.js','dist/motion/motion.js');
await copyFile('node_modules/motion/LICENSE.md','dist/motion/motion.LICENSE.md');

console.log(`Offline cache lists ${await precache()} files.`);
