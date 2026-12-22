import yaml from 'js-yaml';
import { isMap, isSeq, parseDocument } from 'yaml';
import { isDeepStrictEqual } from 'node:util';
import { siteDefaults } from './config-defaults';
import { validSiteLink } from './site-links';

type Mapping=Record<string,any>;
type Cell={key:string;label:string;type:'text'|'textarea'|'url'|'select'|'boolean';required?:boolean;max?:number;options?:string[];initial?:string|boolean};
type Schema={label:string;itemLabel:string;fields:Cell[];children?:{key:string;schema:Schema}};
type Row={originalIndex:number|null;values:Record<string,string|boolean>;children?:Row[]};
const text=(key:string,label:string,max:number,required=false):Cell=>({key,label,type:'text',max,required});
const url:Cell={key:'url',label:'Destination',type:'url',max:1000,required:true,initial:'/docs'};
const external:Cell={key:'external',label:'Open in new tab',type:'boolean'};
const link:Schema={label:'Links',itemLabel:'Link',fields:[text('text','Label',160,true),url,external]};
const icon=(options:string[]):Cell=>({key:'icon',label:'Icon',type:'select',options:['',...options]});
export const listSchemas:Record<string,Schema>={
  'hero.buttons':{label:'Action buttons',itemLabel:'Button',fields:[text('text','Label',160,true),url,icon(['arrow','zap','rocket','book','github','download','play','external']),{key:'style',label:'Style',type:'select',options:['primary','secondary','outline'],initial:'primary'}]},
  'hero.features':{label:'Feature highlights',itemLabel:'Feature',fields:[text('text','Label',160,true),icon(['zap','layers','file','grid','palette','code','monitor','check'])]},
  'hero.cards.list':{label:'Feature cards',itemLabel:'Card',fields:[text('title','Title',160,true),{key:'description',label:'Description',type:'textarea',max:1000},icon(['rocket','star','heart','shield','sparkles','trending','palette']),text('highlight','Highlight',90),{...url,required:false}]},
  'header.links':{...link,label:'Header links'},
  'footer.links':{label:'Footer groups',itemLabel:'Group',fields:[text('title','Group title',160,true)],children:{key:'items',schema:link}}
};
const mapping=(v:unknown):v is Mapping=>!!v&&typeof v==='object'&&!Array.isArray(v);
const read=(obj:Mapping,parts:string[]):any=>parts.reduce<any>((v,k)=>mapping(v)&&Object.hasOwn(v,k)?v[k]:undefined,obj);
const fail=():never=>{throw new Error('This list uses YAML constructs that cannot be edited safely. No settings were written.');};
const load=(raw:string):Mapping=>{let v:unknown;try{v=yaml.load(raw,{schema:yaml.JSON_SCHEMA});}catch{throw new Error('Invalid configuration YAML');}if(!mapping(v))return fail();return v;};
function cellValue(raw:Mapping,cell:Cell):string|boolean{
  const v=raw[cell.key];return cell.type==='boolean'?v===true:typeof v==='string'?v:String(cell.initial??'');
}
function modelRows(raw:unknown,schema:Schema):Row[]{
  if(!Array.isArray(raw))return [];
  return raw.map((entry,i)=>{
    const row=mapping(entry)?entry:{};
    return {originalIndex:i,values:Object.fromEntries(schema.fields.map(cell=>[cell.key,cellValue(row,cell)])),
      ...(schema.children?{children:modelRows(row[schema.children.key],schema.children.schema)}:{})};
  });
}
function effectiveList(config:Mapping,key:string,sourceCheckout:boolean){
  const parts=key.split('.'),original=read(config,parts);
  return original===undefined?read(siteDefaults(config,sourceCheckout),parts)??[]:original;
}
export function listModel(config:Mapping,key:string,sourceCheckout:boolean){
  return modelRows(effectiveList(config,key,sourceCheckout),listSchemas[key]);
}
function validate(cell:Cell,value:unknown){
  if(cell.type==='boolean'){if(typeof value!=='boolean')throw new Error('Invalid '+cell.label);return value;}
  if(typeof value!=='string'||value.length>(cell.max??300)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))throw new Error('Invalid '+cell.label);
  if(cell.required&&!value.trim())throw new Error(cell.label+' is required');
  if(cell.type==='url'&&value&&!validSiteLink(value))throw new Error('Use a site-root path (such as /docs), an anchor, or an HTTP(S) URL.');
  if(cell.type==='select'&&!cell.options?.includes(value))throw new Error('Invalid '+cell.label);
  return value;
}
type Plan={index:number|null;row:Mapping;children?:Plan[]};
function planRows(input:unknown,oldRows:unknown,schema:Schema):Plan[]{
  if(!Array.isArray(input)||input.length>50)throw new Error('A list can have at most 50 entries');
  if(oldRows!=null&&!Array.isArray(oldRows))return fail();
  const previous:unknown[]=oldRows??[],seen=new Set<number>();
  return input.map(row=>{
    if(!mapping(row)||!mapping(row.values)||Object.keys(row.values).some(k=>!schema.fields.some(cell=>cell.key===k)))throw new Error('Invalid list entry');
    const index=row.originalIndex;
    if(index!==null&&(!Number.isInteger(index)||index<0||index>=previous.length||seen.has(index)))throw new Error('Invalid original entry reference');
    if(index!==null)seen.add(index);
    const old=index===null?{}:previous[index];if(!mapping(old))return fail();
    const next={...old};
    for(const cell of schema.fields){
      const value=row.values[cell.key];
      if(index!==null&&isDeepStrictEqual(value,cellValue(old,cell)))continue;
      next[cell.key]=validate(cell,value);
    }
    let children:Plan[]|undefined;
    if(schema.children){
      const key=schema.children.key;
      if(index===null||!isDeepStrictEqual(row.children,modelRows(old[key],schema.children.schema))){
        children=planRows(row.children,old[key],schema.children.schema);
        next[key]=children.map(p=>p.row);
      }
    }
    return {index,row:next,children};
  });
}
function replace(mapping:Mapping,parts:string[],value:unknown):Mapping{
  const [key,...rest]=parts;const next={...mapping};
  if(rest.length){const branch=mapping[key];if(branch!==undefined&&!mapping(branch))return fail();next[key]=replace(branch??{},rest,value);}
  else next[key]=value;
  return next;
}
export function patchList(raw:string,key:string,input:unknown,sourceCheckout:boolean){
  const schema=listSchemas[key];if(!schema)return fail();
  const original=load(raw);
  if(isDeepStrictEqual(input,listModel(original,key,sourceCheckout)))return raw;
  const parts=key.split('.'),old=read(original,parts),plans=planRows(input,effectiveList(original,key,sourceCheckout),schema);
  const expected=replace(original,parts,plans.map(p=>p.row));
  const doc=parseDocument(raw,{schema:'core',strict:true,uniqueKeys:true});if(doc.errors.length)return fail();
  function apply(path:(string|number)[],prev:unknown,items:Plan[],s:Schema){
    if(prev==null){doc.setIn(path,items.map(p=>p.row));return;}
    const seq=doc.getIn(path,true);if(!Array.isArray(prev)||!isSeq(seq))return fail();
    const nodes=seq.items.slice();
    for(const item of items){
      if(item.index===null)continue;
      const i=item.index;if(!isMap(nodes[i]))return fail();
      for(const field of s.fields)if(!isDeepStrictEqual(prev[i][field.key],item.row[field.key]))doc.setIn([...path,i,field.key],item.row[field.key]);
      if(s.children&&item.children)apply([...path,i,s.children.key],prev[i][s.children.key],item.children,s.children.schema);
    }
    seq.items=items.map(item=>item.index===null?doc.createNode(item.row):nodes[item.index]);
  }
  try{apply(parts,old,plans,schema);}catch{return fail();}
  const result=doc.toString({lineWidth:0});
  if(!isDeepStrictEqual(load(result),expected))return fail();
  return result;
}
