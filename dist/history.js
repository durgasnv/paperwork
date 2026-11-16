export function createHistory(initial=[]) {
 let states=[structuredClone(initial)],cursor=0;
 return {
  reset(value){states=[structuredClone(value)];cursor=0;},
  push(value){if(JSON.stringify(value)===JSON.stringify(states[cursor]))return;states=states.slice(0,cursor+1);states.push(structuredClone(value));if(states.length>100)states.shift();cursor=states.length-1;},
  undo(){if(cursor>0)cursor--;return structuredClone(states[cursor]);},
  redo(){if(cursor<states.length-1)cursor++;return structuredClone(states[cursor]);},
  get canUndo(){return cursor>0;},get canRedo(){return cursor<states.length-1;}
 };
}
