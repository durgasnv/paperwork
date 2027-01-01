// Plain-language tool finder shared by the landing page and the app.
// matchTools('make this smaller than 2 MB') -> [{id:'compress', score, hint, params}, ...]

export const TOOL_INDEX = [
 {id:'merge',name:'Merge PDF',group:'organize',key:'M',desc:'Combine files into one PDF.',
  words:['merge','combine','join','together','bind','append','concatenate','unite','stitch','attach','one file','single file','one pdf','single pdf','into one']},
 {id:'split',name:'Split PDF',group:'organize',key:'S',desc:'Break a document by page range.',
  words:['split','break','separate','divide','cut','chop','apart','halve','each page separately','individual pages']},
 {id:'extract',name:'Extract pages',group:'organize',key:'E',desc:'Pull out only the pages you need.',
  words:['extract','pull out','pull','take out','keep only','only keep','just the','save page','save pages','copy page','copy pages','grab','select pages']},
 {id:'remove',name:'Remove pages',group:'organize',key:'D',desc:'Delete the pages you don’t want.',
  words:['remove','delete','drop','get rid','discard','erase','blank page','blank pages','strip','unwanted','without page']},
 {id:'organize',name:'Organize PDF',group:'organize',key:'O',desc:'Drag pages into order, delete the rest.',
  words:['organize','organise','reorder','rearrange','order','sort','move','shuffle','arrange','tidy','swap','sequence','put in order','reverse','backwards','interleave','duplex','double sided','two sided','odd and even','insert blank','add blank']},
 {id:'compress',name:'Compress PDF',group:'compress',key:'C',desc:'Shrink a PDF, then compare quality.',
  words:['compress','smaller','shrink','reduce','size','small','lighter','optimize','optimise','squash','too big','too large','large','heavy','email','mb','kb','batch','folder']},
 {id:'images',name:'Image to PDF',group:'images',key:'I',desc:'JPGs and PNGs, bound together.',
  words:['photo','photos','picture','pictures','image','images','jpg','jpeg','png','scan','scans','camera','screenshot','screenshots']},
 {id:'jpg',name:'PDF to JPG',group:'images',key:'J',desc:'Every page as an image.',
  words:['pdf to jpg','pdf to image','pdf to png','to jpg','to jpeg','to image','to images','to png','as image','as images','as jpg','export image','export images','convert pages','picture of','thumbnail']},
 {id:'watermark',name:'Watermark PDF',group:'watermark',key:'W',desc:'Text or image, on every page.',
  words:['watermark','stamp','logo','confidential','draft','brand','overlay','mark','copyright','sample']},
 {id:'numbers',name:'Page numbers',group:'watermark',key:'N',desc:'Page numbers, placed where you want.',
  words:['number','numbers','numbering','paginate','pagination','page count','label pages']},
 {id:'rotate',name:'Rotate PDF',group:'watermark',key:'R',desc:'Get pages the right way up.',
  words:['rotate','turn','flip','upside','sideways','landscape','portrait','orientation','right way','90','180','270','degrees','clockwise','tilted']},
 {id:'sheets',name:'Pages per sheet',group:'organize',key:'P',desc:'Fit several pages onto each sheet.',
  words:['per sheet','per page','n-up','2-up','4-up','handout','multiple pages','several pages','pages on one','print','booklet','side by side','fit']},
 {id:'sign',name:'Sign PDF',group:'edit',key:'G',desc:'Draw or type a signature and place it.',
  words:['sign','signature','signed','esign','e-sign','autograph','initial','initials','countersign','sign here','contract','agreement']},
 {id:'forms',name:'Fill PDF form',group:'edit',key:'F',desc:'Fill in fields, then lock the answers.',
  words:['form','forms','fill','fill in','fill out','fillable','field','fields','application form','tick','checkbox','check box','complete']},
 {id:'crop',name:'Crop PDF',group:'edit',key:'X',desc:'Trim the margins off pages.',
  words:['crop','trim','margin','margins','cut off','edges','white space','whitespace','too much space','edge']},
 {id:'metadata',name:'PDF properties',group:'edit',key:'A',desc:'Edit title and author, or strip them.',
  words:['metadata','properties','title','author','info','document info','privacy','private','strip','hidden data','producer','keywords','anonymous','anonymise','anonymize']},
 {id:'redact',name:'Redact PDF',group:'edit',key:'B',desc:'Black out private details for good.',
  words:['redact','redaction','black out','blackout','block out','censor','hide','conceal','cover up','sensitive','private details','personal details','personal information']},
 {id:'addtext',name:'Add text',group:'edit',key:'T',desc:'Click a page and type on it.',
  words:['add text','add some text','insert text','type','typewriter','write','text box','textbox','annotate','add words','add a note']},
 {id:'headers',name:'Header & footer',group:'edit',key:'H',desc:'A title, date or file name on every page.',
  words:['header','headers','footer','footers','running title','letterhead','add the date','add date','file name']},
 {id:'totext',name:'PDF to text',group:'images',key:'V',desc:'Copy the words out of a PDF.',
  words:['to text','as text','extract text','extract the text','copy text','copy the text','get the text','text from','text out','plain text','txt']},
 {id:'grayscale',name:'Grayscale PDF',group:'images',key:'Y',desc:'Turn color pages gray.',
  words:['grayscale','greyscale','gray','grey','black and white','monochrome','bw','color','colour','colors','colours','save ink']},
 {id:'resize',name:'Resize pages',group:'organize',key:'Z',desc:'Make every page A4, Letter or another size.',
  words:['resize','page size','paper size','same size','a4','a3','a5','letter','legal','scale pages']}
];

const STOP=new Set(['a','an','the','my','me','i','this','these','that','those','it','its','please','want','need','can','you','how','do','to','of','and','or','for','with','in','on','into','from','some','all','file','files','pdf','pdfs','document','documents','doc','docs','page','pages','make','get','help','would','like','is','be','so','up','than','way','one']);

const norm=s=>String(s||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9.\-→ ]+/g,' ').replace(/\s+/g,' ').trim();
const stem=w=>w.length>4?w.replace(/(ing|ed|es|s)$/,''):w;
function near(a,b){
 if(a===b)return true;if(Math.abs(a.length-b.length)>1||a.length<5)return false;
 let i=0,j=0,edits=0;
 while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++edits>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}
 return edits+(a.length-i)+(b.length-j)<=1;
}

/** Pull useful details out of the request: page lists, size targets and angles. */
export function readParams(text){
 const q=norm(text),params={};
 const pages=q.match(/\bpages?\s+((?:\d+\s*(?:-|to|through|and|,|&)?\s*)+)/);
 if(pages){
  const list=pages[1].replace(/\s*(to|through)\s*/g,'-').replace(/\s*(and|&)\s*/g,',').replace(/\s+/g,',').replace(/,+/g,',').replace(/^,|,$/g,'').replace(/,?-,?/g,'-');
  if(/\d/.test(list))params.pages=list;
 }else{const first=q.match(/\b(first|last)\s+(\d+)\s+pages?\b/);if(first)params.range=`${first[1]} ${first[2]}`;}
 const size=q.match(/(\d+(?:\.\d+)?)\s*(mb|kb)\b/);if(size)params.size=`${size[1]} ${size[2].toUpperCase()}`;
 const angle=q.match(/\b(90|180|270)\b/);if(angle)params.angle=angle[1];
 else if(/upside\s*down/.test(q))params.angle='180';
 else if(/counter\s*clockwise|anti\s*clockwise|\bleft\b/.test(q))params.angle='270';
 const per=q.match(/\b(\d+)\s*(?:-up|up|per sheet|per page|on one)\b/);if(per)params.perSheet=per[1];
 return params;
}

function hintFor(tool,params){
 const bits=[];
 if(params.pages&&['split','extract','remove'].includes(tool.id))bits.push(`page${/[,-]/.test(params.pages)?'s':''} ${params.pages.replace(/,/g,', ')}`);
 if(params.size&&tool.id==='compress')bits.push(`under ${params.size}`);
 if(params.angle&&tool.id==='rotate')bits.push(`${params.angle}°`);
 if(params.perSheet&&tool.id==='sheets')bits.push(`${params.perSheet} per sheet`);
 return bits.join(' · ');
}

/** Rank tools for a free-text request. Returns [] for an empty query. */
export function matchTools(text,{limit=12}={}){
 const q=norm(text);if(!q)return [];
 const tokens=q.split(' ').filter(Boolean),last=tokens[tokens.length-1]||'';
 const content=tokens.filter(t=>!STOP.has(t)&&!/^\d+$/.test(t)).map(stem);
 const params=readParams(text);
 const toPdf=/\b(to|into|in|as)\s+(a\s+|one\s+)?pdf\b/.test(q)||/→\s*pdf/.test(q);
 const fromPdf=/\bpdf\s*(to|into|→|as)\s*(jpg|jpeg|png|image|images|picture)/.test(q);
 const results=TOOL_INDEX.map(tool=>{
  let score=0;const hay=norm(tool.name+' '+tool.id);
  for(const w of tool.words){
   if(w.includes(' ')){if(q.includes(w))score+=4;continue;}
   const sw=stem(w);
   if(content.includes(sw))score+=3;
   else if(content.some(t=>near(t,sw)))score+=2;
  }
  // Typing in progress: a partial last word that starts a keyword or the tool name.
  if(last.length>=2&&!STOP.has(last)){
   if(hay.split(' ').some(w=>w.startsWith(last)))score+=2.5;
   else if(tool.words.some(w=>!w.includes(' ')&&w.startsWith(last)))score+=1.5;
  }
  if(tool.id==='images'&&score>0){if(toPdf)score+=3;if(fromPdf)score-=6;}
  if(tool.id==='jpg'){if(fromPdf)score+=5;if(toPdf&&!fromPdf)score-=4;}
  if(tool.id==='images'&&fromPdf)score=Math.min(score,1);
  if(tool.id==='numbers'&&/\bpage numbers?\b|\bnumber (the |my |all )?pages\b/.test(q))score+=4;
  if(tool.id==='sheets'&&params.perSheet)score+=4;
  if(tool.id==='rotate'&&params.angle&&/\b(turn|rotate|flip)\b/.test(q))score+=1;
  if(['extract','remove','split'].includes(tool.id)&&params.pages&&score>0)score+=1;
  if(tool.id==='compress'&&params.size)score+=3;
  // The thing being changed outranks the verb: "remove metadata" is about metadata, not removing pages.
  if(tool.id==='metadata'&&/\bmeta ?data\b|\bproperties\b|\bhidden data\b/.test(q))score+=4;
  if(tool.id==='organize'&&/\b(add|insert)( an?)? blank\b|\binterleave\b|\bduplex\b|\b(double|two)[ -]?sided\b|\breverse\b/.test(q))score+=4;
  if(tool.id==='forms'&&/\bform\b/.test(q))score+=2;
  if(tool.id==='resize'&&/\b(a[345]|letter|legal)\b/.test(q)&&/\b(pages?|size)\b/.test(q))score+=4;
  return {...tool,score,hint:hintFor(tool,params),params};
 }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score);
 return results.slice(0,limit);
}

/** Build an app.html link that opens the tool and carries over what we understood. */
export function toolHref(result,base='app.html'){
 const url=new URLSearchParams({tool:result.id});
 const p=result.params||{};
 if(p.pages&&['split','extract','remove'].includes(result.id))url.set('pages',p.pages);
 if(p.angle&&result.id==='rotate')url.set('angle',p.angle);
 if(p.size&&result.id==='compress')url.set('size',p.size);
 if(p.perSheet&&result.id==='sheets')url.set('perSheet',p.perSheet);
 return `${base}?${url}`;
}
