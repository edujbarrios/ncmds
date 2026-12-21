import yaml from 'js-yaml';
import { isMap, isSeq, parseDocument } from 'yaml';
import { isDeepStrictEqual } from 'node:util';
import { parseCollections } from './collections';

type Mapping=Record<string,any>;
const mapping=(value:unknown):value is Mapping=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const str=(value:unknown)=>typeof value==='string'?value:'';
export const collectionTextLabels:Record<string,string>={
  sidebar_title:'Sidebar title',docs_label:'Docs link',home_label:'Home link',insights_label:'Insights link',
  search_placeholder:'Search placeholder',search_label:'Search accessible label',nav_previous:'Previous page',nav_next:'Next page',
  toc_title:'Table of contents',filter_pages:'Filter pages',reading_mode:'Reading mode',share_page:'Share page'
};
type Row={originalIndex:number|null;id:string;version:string;language:string;path:string;label:string;ui_text:Record<string,string>};
export type CollectionSettings={enabled:boolean;defaultId:string;rows:Row[]};
export function collectionModel(config:Mapping):CollectionSettings{
  const doc=config.documentation;
  if(doc==null)return {enabled:false,defaultId:'',rows:[]};
  const rows:Row[]=Array.isArray(doc.collections)?doc.collections.map((row:Mapping,index:number)=>({
    originalIndex:index,id:str(row?.id),version:str(row?.version),language:str(row?.language),path:str(row?.path),label:str(row?.label),
    ui_text:Object.fromEntries(Object.keys(collectionTextLabels).filter(key=>typeof row?.ui_text?.[key]==='string').map(key=>[key,row.ui_text[key]]))
  })):[];
  return {enabled:true,defaultId:str(doc.default_collection)||rows[0]?.id||'',rows};
}
function load(raw:string){
  let value:unknown;try{value=yaml.load(raw,{schema:yaml.JSON_SCHEMA});}catch{throw new Error('Invalid configuration YAML. No settings were written.');}
  if(!mapping(value))throw new Error('Configuration must be a YAML mapping');
  return value;
}
function bounded(value:unknown,limit:number,field:string){
  if(typeof value!=='string'||value.length>limit||/[\u0000-\u001f]/.test(value))throw new Error('Invalid collection '+field);
  return value;
}
function fail():never{throw new Error('Collection settings cannot be edited safely in this YAML. No settings were written.');}
export function patchCollections(raw:string,input:unknown):string{
  const original=load(raw);
  if(isDeepStrictEqual(collectionModel(original),input))return raw;
  if(!mapping(input)||typeof input.enabled!=='boolean'||!Array.isArray(input.rows)||input.rows.length>100)throw new Error('Invalid collection settings');
  const doc=parseDocument(raw,{schema:'core',strict:true,uniqueKeys:true});
  if(doc.errors.length)return fail();
  const previous=original.documentation;
  const expected={...original};
  if(!input.enabled){
    if(previous==null)return raw;
    if(!mapping(previous)||Object.keys(previous).some(key=>!['collections','default_collection'].includes(key)))throw new Error('This documentation section contains additional settings. Remove collections manually to avoid losing them.');
    delete expected.documentation;doc.delete('documentation');
  }else{
    if(previous!=null&&(!mapping(previous)||!Array.isArray(previous.collections)))return fail();
    const oldRows:Mapping[]=previous?.collections??[],seen=new Set<number>();
    const nextRows:Mapping[]=[],indexes:(number|null)[]=[];
    for(const row of input.rows){
      if(!mapping(row))throw new Error('Invalid collection');
      const index=row.originalIndex;
      if(index!==null&&(!Number.isInteger(index)||index<0||index>=oldRows.length||seen.has(index)))throw new Error('Invalid original collection reference');
      if(index!==null)seen.add(index);
      indexes.push(index);
      const old=index===null?{}:oldRows[index];
      if(!mapping(old))return fail();
      const next:Mapping={...old,id:bounded(row.id,60,'id'),version:bounded(row.version,80,'version'),language:bounded(row.language,64,'language'),path:bounded(row.path,300,'folder')};
      const label=bounded(row.label,120,'label');
      if(label)next.label=label;else if(old.label)delete next.label;
      if(!mapping(row.ui_text)||Object.keys(row.ui_text).some(key=>!Object.hasOwn(collectionTextLabels,key)))throw new Error('Invalid collection text settings');
      if(old.ui_text!==undefined&&!mapping(old.ui_text))return fail();
      const ui={...old.ui_text};
      for(const key of Object.keys(collectionTextLabels)){
        const value=Object.hasOwn(row.ui_text,key)?bounded(row.ui_text[key],500,'interface text'):'';
        if(value)ui[key]=value;else if(typeof old.ui_text?.[key]==='string'&&old.ui_text[key])delete ui[key];
      }
      if(Object.keys(ui).length||old.ui_text!==undefined)next.ui_text=ui;
      nextRows.push(next);
    }
    const defaultId=bounded(input.defaultId,60,'default');
    const next:Mapping={...previous,collections:nextRows};
    if(previous?.default_collection!==undefined||defaultId!==nextRows[0]?.id||previous==null)next.default_collection=defaultId;
    parseCollections(next); // Exactly the same validation used by the documentation engine.
    expected.documentation=next;
    try{
      if(previous==null)doc.setIn(['documentation'],next);
      else {
        const node=doc.getIn(['documentation'],true),seq=doc.getIn(['documentation','collections'],true);
        if(!isMap(node)||!isSeq(seq))return fail();
        const nodes=seq.items.slice();
        for(let i=0;i<nextRows.length;i++){
          const index=indexes[i];if(index===null)continue;
          if(!isMap(nodes[index]))return fail();
          const older=oldRows[index],updated=nextRows[i];
          for(const key of ['id','version','language','path','label']){
            if(isDeepStrictEqual(older[key],updated[key]))continue;
            const keyPath=['documentation','collections',index,key];
            if(updated[key]===undefined)doc.deleteIn(keyPath);else doc.setIn(keyPath,updated[key]);
          }
          for(const key of Object.keys(collectionTextLabels)){
            if(isDeepStrictEqual(older.ui_text?.[key],updated.ui_text?.[key]))continue;
            const keyPath=['documentation','collections',index,'ui_text',key];
            if(updated.ui_text?.[key]===undefined)doc.deleteIn(keyPath);else doc.setIn(keyPath,updated.ui_text[key]);
          }
        }
        // Reorder the original YAML nodes rather than replacing the sequence with
        // new objects. Comments and unknown properties follow retained entries.
        seq.items=indexes.map((index,i)=>index===null?doc.createNode(nextRows[i]):nodes[index]);
        if(!isDeepStrictEqual(previous.default_collection,next.default_collection))doc.setIn(['documentation','default_collection'],next.default_collection);
      }
    }catch{return fail();}
  }
  const result=doc.toString({lineWidth:0});
  if(!isDeepStrictEqual(load(result),expected))return fail();
  return result;
}
