// Split-flap letters, ten to a name, like a departures board.
import {motionOn} from './motion-pref.js';
const SIZE=10,LETTERS='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const cells=text=>text.toUpperCase().slice(0,SIZE).padEnd(SIZE).split('');
export const flapTiles=text=>cells(text).map(c=>`<i aria-hidden="true">${c}</i>`).join('');

const runs=new WeakMap();
/** Flip a row of tiles round to a new word. A newer call takes over from an older one. */
export function flapTo(root,text){
 const run=(runs.get(root)||0)+1;runs.set(root,run);
 if(root.children.length!==SIZE)root.innerHTML=flapTiles('');
 cells(text).forEach((end,i)=>{
  const tile=root.children[i];let turns=motionOn()?3+i:0;
  const step=()=>{
   if(runs.get(root)!==run)return;
   if(turns--<=0){tile.textContent=end;return;}
   tile.textContent=LETTERS[Math.random()*26|0];setTimeout(step,45);
  };
  step();
 });
}
