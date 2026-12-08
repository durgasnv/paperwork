// Settings panels whose fields depend on the PDF itself: form fields and document properties.
import {META_FIELDS} from './pdf-edit.js';

const make=(tag,props={},...children)=>{const n=Object.assign(document.createElement(tag),props);n.append(...children);return n;};
const fieldId=index=>`form-field-${index}`;

// One control per fillable field, in document order. Read-only fields are shown but locked.
export function renderFormFields(root,fields){
 root.replaceChildren();
 if(!fields.length){root.append(make('p',{className:'watermark-help',textContent:'This PDF has no fillable fields. To add a signature, use Sign PDF; to add text on every page, use Watermark PDF.'}));return;}
 root.append(make('p',{className:'form-summary',textContent:`${fields.length} field${fields.length===1?'':'s'} found. Leave a field empty to keep it blank.`}));
 fields.forEach((field,index)=>{
  const id=fieldId(index);let control;
  if(field.kind==='text'){
   control=field.multiline?make('textarea',{rows:3}):make('input',{type:'text'});control.value=field.value;
   if(field.maxLength)control.maxLength=field.maxLength;
  }else if(field.kind==='checkbox'){
   control=make('input',{type:'checkbox',checked:field.value});
   const label=make('label',{className:'check-label'},control,` ${field.name}`);control.id=id;control.dataset.field=field.name;control.dataset.kind=field.kind;control.disabled=field.readOnly;
   root.append(label);return;
  }else{
   control=make('select');control.append(make('option',{value:'',textContent:'— None —'}),...field.options.map(o=>make('option',{value:o,textContent:o})));control.value=field.value;
  }
  control.id=id;control.dataset.field=field.name;control.dataset.kind=field.kind;control.disabled=field.readOnly;
  root.append(make('label',{},`${field.name}${field.readOnly?' (read-only)':''}`,control));
 });
}
export function readFormValues(root){
 const values={};
 for(const el of root.querySelectorAll('[data-field]')){if(el.disabled)continue;values[el.dataset.field]=el.dataset.kind==='checkbox'?el.checked:el.value;}
 return values;
}

export function metadataControls(){
 return META_FIELDS.map(([key,label])=>`<label>${label}<input id="meta-${key}" autocomplete="off"></label>`).join('')
  +'<p id="metaDates" class="watermark-help"></p>'
  +'<label class="check-label"><input id="metaStrip" type="checkbox"> Remove all of it before sharing</label>'
  +'<small class="meta-help">Removes title, author, tool names and dates, plus the hidden XMP copy some apps read first. Page content is not changed.</small>';
}
export function fillMetadata(info){
 const $=s=>document.querySelector(s);
 for(const [key] of META_FIELDS)$(`#meta-${key}`).value=info[key];
 const when=iso=>iso?new Date(iso).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'not recorded';
 $('#metaDates').textContent=`Created ${when(info.created)} · Modified ${when(info.modified)}${info.xmp?' · Has an XMP metadata copy':''}`;
}
export function readMetadataForm(){
 const $=s=>document.querySelector(s),values={};
 for(const [key] of META_FIELDS)values[key]=$(`#meta-${key}`).value;
 return {values,strip:$('#metaStrip').checked};
}
