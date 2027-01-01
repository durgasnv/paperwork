import {precache} from './precache.mjs';
import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('dist/vendor',{recursive:true});
for(const [src,dest] of [['pdf-lib/dist/pdf-lib.min.js','pdf-lib.js'],['pdfjs-dist/build/pdf.mjs','pdf.mjs'],['pdfjs-dist/build/pdf.worker.mjs','pdf.worker.mjs'],['fflate/esm/browser.js','fflate.js']])await copyFile(`node_modules/${src}`,`dist/vendor/${dest}`);
console.log('Built Paperwork with locally bundled PDF libraries.');

for(const [src,dest] of [['pdf-lib/LICENSE.md','pdf-lib.LICENSE.md'],['pdfjs-dist/LICENSE','pdfjs.LICENSE'],['fflate/LICENSE','fflate.LICENSE']])await copyFile(`node_modules/${src}`,`dist/vendor/${dest}`);

// Animation libraries, served from this site like everything else: GSAP on the landing page, Motion in the app.
await mkdir('dist/motion',{recursive:true});
for(const name of ['gsap','ScrollTrigger','SplitText','Draggable'])await copyFile(`node_modules/gsap/dist/${name}.min.js`,`dist/motion/${name}.js`);
await copyFile('node_modules/motion/dist/motion.js','dist/motion/motion.js');
await copyFile('node_modules/motion/LICENSE.md','dist/motion/motion.LICENSE.md');

console.log(`Offline cache lists ${await precache()} files.`);
