// The shop's machines, drawn as flat inks: a yellow and a dotted pink layer sit slightly off the blue one.
const DOTS=`<svg width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>
<pattern id="dots-pink" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4" cy="4" r="2.5" fill="#FF4B8B"/></pattern>
<pattern id="dots-blue" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3.5" cy="3.5" r="1.9" fill="#1D3FBF"/></pattern></defs></svg>`;
const under=(yellow,pink)=>`<g class="ink" transform="translate(9 7)"><path fill="#FFD60A" d="${yellow}"/><path fill="url(#dots-pink)" d="${pink}"/></g>`;
const blue=d=>`<path class="ink" fill="#1D3FBF" d="${d}"/>`;
const knob=(x,y,r=13)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#FFD60A" stroke="#142C8C" stroke-width="5"/>`;
const page=d=>`<path fill="#fff" stroke="#1D3FBF" stroke-width="4" d="${d}"/>`;
const lines=d=>`<path stroke="#1D3FBF" stroke-width="3" fill="none" d="${d}"/>`;

const MACHINES={
 // Stapler
 merge:under('M10 206h330v28H10z','M30 118 300 62q40-4 40 30v34L44 176z')+page('M14 188h190l14 14H28z')+blue('M10 206h330v26H10zM286 128h44v80h-44z')
  +`<g class="moving">${blue('M22 124 296 58q44-6 44 30v40h-40L34 170q-16-20-12-46z')}<path fill="#EFF3F1" d="M52 134 276 82v9L54 144z"/><path class="ink" fill="#FF4B8B" d="M34 170 300 128v14L38 186z"/></g>${knob(310,136)}<path stroke="#142C8C" stroke-width="5" fill="none" d="M60 196v-8h26v8"/>`,
 // Guillotine
 split:under('M20 180h320v22H20z','M66 60h228v66L66 154z')+blue('M20 180h320v20H20zM40 200h22v34H40zM298 200h22v34h-22zM52 44h20v138H52zM288 44h20v138h-20zM44 22h272v22H44z')+page('M96 156h168v24H96z')+lines('M96 164h168M96 172h168')
  +`<g class="moving"><path class="ink" fill="#FF4B8B" d="M74 60h212v50L74 142z"/><path fill="#EFF3F1" stroke="#142C8C" stroke-width="4" d="M74 128l212-32v16L74 146z"/><circle cx="110" cy="80" r="7" fill="#142C8C"/><circle cx="250" cy="80" r="7" fill="#142C8C"/></g><path stroke="#142C8C" stroke-width="13" d="m304 40 40-32"/>${knob(345,8)}`,
 // Screw press
 compress:under('M60 62h240v28H60zM44 206h272v28H44z','M88 90h184v116H88z')+blue('M60 62h240v26H60zM60 88h26v118H60zM274 88h26v118h-26zM44 206h272v26H44z')
  +`<g class="moving"><path class="ink" fill="#FF4B8B" d="M166 14h28v138h-28z"/><path stroke="#142C8C" stroke-width="4" d="m166 34 28-9M166 48l28-9M166 62l28-9M166 104l28-9M166 118l28-9M166 132l28-9M166 146l28-9"/><path fill="#142C8C" d="M108 146h144v20H108zM84 6h192v13H84z"/>${knob(84,12,14)}${knob(276,12,14)}</g>`+page('M116 174h128v32H116z')+lines('M116 182h128M116 190h128M116 198h128'),
 // Sorting rack
 organize:under('M36 206h288v28H36z','M52 34h256v172H52z')+blue('M36 22h288v18H36zM36 40h18v166H36zM306 40h18v166h-18zM54 88h252v12H54zM54 148h252v12H54zM36 206h288v26H36zM174 40h12v166h-12z')
  +page('M66 66h92v20H66z')+page('M200 178h92v26h-92z')+page('M66 184h92v20H66z')+`<g class="moving"><path fill="#FFD60A" stroke="#142C8C" stroke-width="4" d="M198 112h118v34H198z"/><path class="ink" fill="#FF4B8B" d="M66 122h92v24H66z"/></g>`+lines('M66 76h92M66 194h92M200 187h92M200 196h92')
};
export const machine=name=>`<svg class="machine" viewBox="0 0 360 260" aria-hidden="true">${MACHINES[name]}</svg>`;

export const pressArt=(label='')=>`<svg class="press-art" viewBox="0 -40 1200 450" ${label?`role="img" aria-label="${label}"`:'aria-hidden="true"'}>
<g class="ink" transform="translate(12 9)"><path fill="#FFD60A" d="M400 90h400v270H400z"/><path fill="url(#dots-pink)" d="M40 300h360v26H40zM800 300h360v26H800z"/></g>
<path fill="#1D3FBF" d="M40 300h360v18H40zM800 300h360v18H800zM90 318h18v86H90zM1092 318h18v86h-18z"/>
<g class="press-in"><path fill="#fff" stroke="#1D3FBF" stroke-width="5" d="M110 92h170v208H110z"/></g>
<g class="press-out"><path fill="#fff" stroke="#1D3FBF" stroke-width="5" d="M900 72h186v228H900z"/><g class="press-yellow ink"><circle cx="1020" cy="150" r="46" fill="#FFD60A"/></g><g class="press-pink ink"><path fill="#FF4B8B" d="M922 118h82v82h-82z"/></g><path fill="url(#dots-blue)" d="M922 118h82v82h-82z"/><path stroke="#1D3FBF" stroke-width="8" d="M922 226h142M922 246h142M922 266h92"/></g>
<path fill="#1D3FBF" d="M400 90h400v270H400zM376 360h448v44H376z"/><path fill="#142C8C" d="M400 90h400v34H400z"/><path fill="#EFF3F1" d="M450 150h300v150H450z"/>
<g class="press-roll"><circle cx="537" cy="225" r="62" fill="#FF4B8B"/><circle cx="537" cy="225" r="62" fill="url(#dots-blue)"/><path stroke="#142C8C" stroke-width="7" d="M537 163v124M475 225h124"/><circle cx="537" cy="225" r="14" fill="#EFF3F1"/></g>
<g class="press-roll press-roll--back"><circle cx="663" cy="225" r="62" fill="#FFD60A"/><path stroke="#142C8C" stroke-width="7" d="M663 163v124M601 225h124"/><circle cx="663" cy="225" r="14" fill="#EFF3F1"/></g>
<g class="press-arm"><path stroke="#142C8C" stroke-width="18" d="M700 104V0"/><circle cx="700" cy="-6" r="24" fill="#FF4B8B" stroke="#142C8C" stroke-width="7"/></g>
<path fill="#FFD60A" d="M430 322h170v20H430z"/><circle cx="750" cy="330" r="12" fill="#FF4B8B"/></svg>`;

const MARK='<svg viewBox="0 0 34 34" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3"><circle cx="17" cy="17" r="10"/><path d="M17 0v34M0 17h34"/></g></svg>';

/** Fill every [data-machine], [data-press] and [data-strip] on the page. */
export function hangArt(){
 document.body.insertAdjacentHTML('afterbegin',DOTS);
 for(const el of document.querySelectorAll('[data-machine]'))el.insertAdjacentHTML('afterbegin',machine(el.dataset.machine));
 for(const el of document.querySelectorAll('[data-press]'))el.innerHTML=pressArt(el.dataset.press);
 for(const el of document.querySelectorAll('[data-strip]')){el.classList.add('strip');el.innerHTML=`${MARK}<div></div>${MARK}`;}
}
