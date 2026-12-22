import yaml from 'js-yaml';
import { parseDocument } from 'yaml';
import { isDeepStrictEqual } from 'node:util';
import { siteDefaults } from './config-defaults';
import { paletteLabels, presets, resolveTheme } from './theme';
import { collectionModel, collectionTextLabels, patchCollections } from './studio-collections';
import { listSchemas, listModel, patchList } from './studio-lists';

type Mapping = Record<string, any>;
type Value = string | number | boolean | null | string[];
type Field = {
  key: string; label: string; type: 'text' | 'textarea' | 'select' | 'boolean' | 'number' | 'color' | 'asset' | 'collections' | 'credential' | 'endpoint' | 'list' | 'optional-number' | 'rows';
  options?: {value:string; label:string}[]; maxLength?:number; min?:number; max?:number; step?:number; hint?:string; fallback?:Value; clearWhenEmpty?:boolean;
};
type Group = { id:string; label:string; fields:Field[]; description?:string };
const text = (key:string,label:string,maxLength=200,type:Field['type']='text',hint?:string):Field => ({key,label,type,maxLength,hint});
const toggle = (key:string,label:string):Field => ({key,label,type:'boolean'});
const select = (key:string,label:string,options:Field['options']):Field => ({key,label,type:'select',options});
const number = (key:string,label:string,min:number,max:number,step=1):Field => ({key,label,type:'number',min,max,step});
const choice = (...values:string[]) => values.map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}));

const sectionLabels: Record<string,string> = {
  search:'Search', sidebar:'Sidebar', sidebar_filter:'Sidebar filter', toc:'Table of contents',
  breadcrumbs:'Breadcrumbs', metadata:'Page metadata', taxonomy:'Tags and taxonomy', backlinks:'Backlinks',
  previous_next:'Previous / next navigation', reading_preferences:'Reading preferences', reading_mode:'Reading mode',
  share_page:'Share page', image_viewer:'Image viewer', heading_links:'Heading links', code_tools:'Code tools',
  progress:'Reading progress', footer:'Footer', insights:'Insights and knowledge graph'
};
const colorLabels:Record<string,string> = {
  primary_color:'Primary', secondary_color:'Secondary', background_color:'Background', surface_color:'Surface',
  text_color:'Text', text_secondary:'Muted text', accent_color:'Accent', border_color:'Border',
  code_background:'Code background', link_color:'Link', link_hover:'Link hover',
  button_color:'Button', button_hover:'Button hover', button_text:'Button text'
};
const groups:Group[]=[
  {id:'general',label:'General',fields:[
    text('site_name','Site name',200),text('author','Author',200),text('description','Site description',1000,'textarea'),
    text('html.language','Default language',64,'text','Language tag, e.g. en, es or pt-BR. Version-specific languages can be configured separately.')
  ]},
  {id:'branding',label:'Branding',fields:[
    select('logo.type','Logo type',choice('text','image')),text('logo.text','Text logo',20),
    text('logo.image_path','Logo image',500,'asset'),text('logo.image_alt','Logo alternative text',200),
    text('logo.favicon_path','Favicon',500,'asset'),number('logo.width','Logo width (px)',16,512),number('logo.height','Logo height (px)',16,512)
  ]},
  {id:'appearance',label:'Appearance',fields:[
    select('theme.preset','Color palette',Object.keys(presets).map(value=>({value,label:paletteLabels[value]??value}))),
    select('theme.default','Default mode',choice('dark','light')),toggle('theme.toggle_enabled','Allow readers to switch light / dark'),
    ...(['dark','light'] as const).flatMap(mode=>Object.entries(colorLabels).map(([key,label])=>({key:'theme.'+mode+'.'+key,label,type:'color' as const})))
  ]},
  {id:'homepage',label:'Homepage',fields:[
    toggle('hero.enabled','Show homepage hero'),text('hero.project_name','Project name',200),text('hero.tagline','Tagline',300),
    text('hero.description','Hero description',2000,'textarea'),text('hero.logo_path','Hero image',500,'asset'),
    text('hero.logo_alt','Hero image alternative text',200),toggle('hero.badge.enabled','Show hero badge'),
    text('hero.badge.text','Badge text',100),toggle('hero.badge.show_icon','Show badge icon'),toggle('hero.cards.enabled','Show feature cards'),text('hero.cards.title','Feature cards heading',200),
    toggle('hero.effects.particles','Particle effects'),toggle('hero.effects.grid_animation','Animated grid'),
    toggle('hero.effects.glow_effect','Glow effect'),toggle('hero.effects.scroll_indicator','Scroll indicator'),
    ...['hero.buttons','hero.features','hero.cards.list'].map(key=>({key,label:listSchemas[key].label,type:'rows' as const}))
  ]},
  {id:'navigation',label:'Navigation & footer',fields:[
    text('ui_text.navigation_links','Header menu label',100),
    ...['header.links','footer.links'].map(key=>({key,label:listSchemas[key].label,type:'rows' as const}))
  ]},
  {id:'localization',label:'Languages & versions',fields:[
    {key:'documentation.collections',label:'Documentation collections',type:'collections'}
  ]},
  {id:'interface',label:'Interface text',fields:[
    ...Object.entries(collectionTextLabels).map(([key,label])=>text('ui_text.'+key,label,500)),
    ...Object.keys(siteDefaults({},false).ui_text).filter(key=>!Object.hasOwn(collectionTextLabels,key)&&!['no_documents_message','footer_copyright','navigation_links'].includes(key)).map(key=>text('ui_text.'+key,key.replaceAll('_',' ').replace(/^./,char=>char.toUpperCase()),500))
  ]},
  {id:'ai',label:'AI assistant',fields:[
    toggle('ai_chat.enabled','Enable the documentation assistant'),
    select('ai_chat.protocol','Provider protocol',[
      {value:'openai-compatible',label:'OpenAI-compatible Chat Completions'},{value:'openai-responses',label:'OpenAI Responses'},
      {value:'anthropic',label:'Anthropic Messages'},{value:'gemini',label:'Google Gemini'}
    ]),
    text('ai_chat.provider','Provider display name',100),
    text('ai_chat.api_url','Chat API endpoint',1500,'endpoint','Use the exact provider endpoint (not a dashboard URL). Prefer HTTPS outside a trusted local network. Gemini endpoints need {model}.'),
    text('ai_chat.model','Default model',200),
    text('ai_chat.allowed_models','Additional allowed models',10000,'list','One model ID per line. The default model is always allowed.'),
    {...select('ai_chat.auth','Authentication',[{value:'',label:'Provider default'},...choice('bearer','api-key','x-api-key','x-goog-api-key','none')]),clearWhenEmpty:true},
    {key:'ai_chat.credential',label:'Chat credential source',type:'credential',options:[
      {value:'keep',label:'Keep existing configuration'},{value:'environment',label:'Use NCMDS_AI_API_KEY environment variable'},{value:'clear',label:'Remove key from YAML'}
    ],hint:'Set the secret in your local shell or deployment environment; Studio never stores a new literal key.'},
    {...toggle('ai_chat.behavior.streaming','Stream answers'),fallback:true},
    number('ai_chat.behavior.max_tokens','Maximum response tokens',1,100000),
    {...number('ai_chat.behavior.temperature','Temperature',0,2,0.1),type:'optional-number',fallback:0.7,hint:'Omit for models that do not accept a temperature parameter.'},
    number('ai_chat.behavior.context_max_length','Documentation context size (characters)',200,32000),
    {...number('ai_chat.behavior.request_timeout_ms','Provider timeout (ms)',1000,120000),fallback:8000,hint:'Deployment limits still apply; Vercel has a shorter request budget.'},
    {...select('ai_chat.behavior.token_parameter','Chat Completions token parameter',[{value:'',label:'Default (max_tokens)'},{value:'max_completion_tokens',label:'max_completion_tokens'}]),clearWhenEmpty:true},
    text('ai_chat.behavior.system_prompt','Assistant instructions',10000,'textarea'),
    text('ai_chat.ui.button_text','Assistant button label',100),text('ai_chat.ui.window_title','Assistant window title',100),
    text('ai_chat.ui.placeholder','Question placeholder',300),text('ai_chat.ui.welcome_message','Welcome message',1000,'textarea'),
    select('ai_chat.ui.position','Assistant button position',choice('bottom-right','bottom-left','top-right','top-left'))
  ]},
  {id:'semantic',label:'Intelligent search',fields:[
    toggle('ai_chat.embeddings.enabled','Enable meaning-based search'),
    text('ai_chat.embeddings.api_url','Embedding API endpoint',1500,'endpoint','OpenAI-compatible embeddings endpoint; no query parameters or credentials in the URL.'),
    text('ai_chat.embeddings.model','Embedding model',200),
    {...select('ai_chat.embeddings.auth','Embedding authentication',[{value:'',label:'Bearer (default)'},{value:'none',label:'None (trusted keyless provider)'}]),clearWhenEmpty:true},
    {key:'ai_chat.embeddings.credential',label:'Embedding credential source',type:'credential',options:[
      {value:'keep',label:'Keep existing configuration'},{value:'environment',label:'Use NCMDS_EMBEDDINGS_API_KEY environment variable'},{value:'clear',label:'Remove key from YAML'}
    ],hint:'Embeddings credentials are independent from chat credentials.'},
    {...number('ai_chat.embeddings.min_similarity','Minimum similarity',0.3,1,0.01),fallback:0.65},
    {...toggle('ai_chat.gap_analytics','Enable anonymous documentation gap signals'),hint:'Live Insights will show public, process-local counts of questions without sources. No question text is stored.'}
  ]},
  {id:'reader',label:'Reader tools',fields:[
    ...Object.entries(sectionLabels).map(([key,label])=>toggle('sections.'+key,label)),
    toggle('ui_controls.sidebar_toggle','Allow sidebar toggle'),toggle('ui_controls.toc_toggle','Allow table of contents toggle'),
    toggle('features.syntax_highlighting','Syntax highlighting'),toggle('text_to_speech.enabled','Read aloud'),
    number('text_to_speech.speech.rate','Read aloud speed',0.1,10,0.1),number('text_to_speech.speech.pitch','Read aloud pitch',0,2,0.1),
    text('text_to_speech.speech.language','Read aloud language',64)
  ]}
];
const fields=new Map(groups.flatMap(group=>group.fields.map(field=>[field.key,field] as const)));
const read = (mapping:Mapping,key:string):unknown => key.split('.').reduce<any>((node,part)=>node && typeof node==='object' && Object.hasOwn(node,part)?node[part]:undefined,mapping);
const credentialKeys:Record<string,{path:string;env:string}>={
  'ai_chat.credential':{path:'ai_chat.api_key',env:'NCMDS_AI_API_KEY'},
  'ai_chat.embeddings.credential':{path:'ai_chat.embeddings.api_key',env:'NCMDS_EMBEDDINGS_API_KEY'}
};
function credentialStatus(config:Mapping,key:string){
  const credential=credentialKeys[key],value=read(config,credential.path);
  return {yaml:typeof value==='string'&&value.trim()?(value.includes('${')?'environment reference':'existing configured value'):'not set',
    environmentPresent:Boolean(process.env[credential.env])};
}
function validEndpoint(value:string,key:string){
  if(!value)return true;
  try {
    const url=new URL(value);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.hash)return false;
    if(key==='ai_chat.embeddings.api_url')return !url.search;
    // Allow commonly needed API version parameters, never credentials in URLs.
    return [...url.searchParams].every(([name,value])=>name==='alt'?['sse','json','media'].includes(value):['api-version','version'].includes(name)&&/^(?:v?\d+(?:[.-]\d+)*(?:-preview|-beta|-alpha)?|v1beta\d*|v1alpha\d*)$/.test(value));
  }catch{return false;}
}
function valueFor(config:Mapping, defaults:Mapping, field:Field):Value {
  const value=read(config,field.key), fallback=read(defaults,field.key)??field.fallback;
  if(field.type==='credential')return 'keep';
  if(field.type==='list')return Array.isArray(value)?value.filter(item=>typeof item==='string').join('\n'):'';
  if(field.type==='endpoint'){
    const selected=typeof value==='string'?value:typeof fallback==='string'?fallback:'';
    return validEndpoint(selected,field.key)?selected:'';
  }
  if(field.type==='optional-number'&&value===null)return null;
  if(field.type==='color')return typeof value==='string'?value:null;
  if(field.type==='boolean')return typeof value==='boolean'?value:typeof fallback==='boolean'?fallback:false;
  if(field.type==='number'||field.type==='optional-number')return typeof value==='number'?value:typeof fallback==='number'?fallback:field.min??0;
  return typeof value==='string'?value:typeof fallback==='string'?fallback:'';
}
export function settingsModel(config:Mapping,sourceCheckout:boolean) {
  const defaults=siteDefaults(config,sourceCheckout);
  const values=Object.fromEntries([...fields].map(([key,field])=>[key,(field.type==='collections'?collectionModel(config):field.type==='rows'?listModel(config,key,sourceCheckout):valueFor(config,defaults,field))]));
  return {groups,values,themePalettes:presets,collectionTextLabels,listSchemas,
    credentialStatuses:Object.fromEntries(Object.keys(credentialKeys).map(key=>[key,credentialStatus(config,key)])),
    hiddenEndpoints:['ai_chat.api_url','ai_chat.embeddings.api_url'].filter(key=>typeof read(config,key)==='string'&&!validEndpoint(String(read(config,key)),key)),
    // Preserve the original Studio settings API for existing local clients.
    site_name:values.site_name,author:values.author,description:values.description,preset:values['theme.preset'],mode:values['theme.default'],
    palettes:Object.keys(presets),sections:Object.fromEntries(Object.keys(sectionLabels).map(key=>[key,values['sections.'+key]]))};
}
function validAsset(value:string) {
  if(!value)return true;
  if(value.startsWith('/static/') && !/[\\\u0000-\u0020]/.test(value)) {
    try {const decoded=decodeURIComponent(value);return !decoded.includes('\\')&&!decoded.split('/').some(part=>part==='..'||part==='.')&&!/[\u0000-\u001f]/.test(decoded);}catch{return false;}
  }
  try {const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false;}
}
function validate(field:Field,value:unknown):Value {
  const fail=()=>{throw new Error('Invalid setting: '+field.label);};
  if(field.type==='boolean'){if(typeof value!=='boolean')return fail();return value;}
  if(field.type==='optional-number'&&value===null)return null;
  if(field.type==='number'||field.type==='optional-number'){
    if(typeof value!=='number'||!Number.isFinite(value)||value<field.min!||value>field.max!||(field.step===1&&!Number.isInteger(value)))return fail();
    return value;
  }
  if(field.type==='color'){
    if(value===null)return null;
    if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))return fail();return value;
  }
  if(typeof value!=='string'||value.length>(field.maxLength??500)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))return fail();
  if((field.type==='select'||field.type==='credential')&&!field.options?.some(option=>option.value===value))return fail();
  if(field.type==='endpoint'&&!validEndpoint(value,field.key))return fail();
  if(field.type==='list'){
    const values=[...new Set(value.split(/[,\n]/).map(item=>item.trim()).filter(Boolean))];
    if(values.length>100||values.some(item=>item.length>200||/[\u0000-\u001f]/.test(item)))return fail();
    return values;
  }
  if(field.type==='asset'&&!validAsset(value))return fail();
  if(field.key==='site_name'&&!value.trim())return fail();
  if(['html.language','text_to_speech.speech.language'].includes(field.key)) {
    try {if(!value||Intl.getCanonicalLocales(value).length!==1)return fail();}catch{return fail();}
  }
  return field.key==='site_name'?value.trim():value;
}
function update(mapping:Mapping,parts:string[],value:Value,remove=false):Mapping {
  const [key,...rest]=parts;
  const result={...mapping};
  if(rest.length) {
    const existing = Object.hasOwn(mapping,key)?mapping[key]:undefined;
    if(existing!==undefined&&(!existing||typeof existing!=='object'||Array.isArray(existing)))throw new Error('Existing setting is not a mapping: '+key);
    result[key]=update(existing??{},rest,value,remove);
  } else if(remove)delete result[key];else result[key]=value;
  return result;
}
function parse(raw:string):Mapping {
  let result:unknown;
  try {result=yaml.load(raw,{schema:yaml.JSON_SCHEMA});}catch{throw new Error('Invalid configuration YAML. No settings were written.');}
  if(!result||typeof result!=='object'||Array.isArray(result))throw new Error('Configuration must be a YAML mapping');
  return result as Mapping;
}

// Parse once and mutate only allowlisted paths. Round-trip through the same parser
// as the engine to guarantee unknown settings (including aliases) remain equivalent.
export function patchSettings(raw:string,changes:unknown,sourceCheckout:boolean) {
  if(!changes||typeof changes!=='object'||Array.isArray(changes))throw new Error('Settings changes must be an object');
  let originalRaw=Object.hasOwn(changes,'documentation.collections')?patchCollections(raw,(changes as Mapping)['documentation.collections']):raw;
  for(const key of Object.keys(listSchemas))if(Object.hasOwn(changes,key))originalRaw=patchList(originalRaw,key,(changes as Mapping)[key],sourceCheckout);
  const original=parse(originalRaw), current=settingsModel(original,sourceCheckout).values;
  const pending: [string,Value,boolean][]=[];
  for(const [key,input] of Object.entries(changes)){
    if(key==='documentation.collections'||Object.hasOwn(listSchemas,key))continue;
    const field=fields.get(key);
    if(!field)throw new Error('Unknown or protected setting: '+key);
    if(isDeepStrictEqual(input,current[key]))continue;
    const value=validate(field,input);
    if(field.type==='credential'){
      const credential=credentialKeys[key];
      if(value==='environment'){
        const reference='${'+credential.env+'}';
        if(read(original,credential.path)!==reference)pending.push([credential.path,reference,false]);
      }else if(value==='clear'&&read(original,credential.path)!==undefined)pending.push([credential.path,null,true]);
      continue;
    }
    const remove=field.type==='color'&&value===null||field.clearWhenEmpty===true&&value==='';
    if(!isDeepStrictEqual(value,current[key]))pending.push([key,value,remove]);
  }
  if(!pending.length)return originalRaw;
  const doc=parseDocument(originalRaw,{schema:'core',strict:true,uniqueKeys:true});
  if(doc.errors.length)throw new Error('Configuration cannot be safely edited visually.');
  let expected=original;
  for(const [key,value,remove] of pending){
    const parts=key.split('.');
    expected=update(expected,parts,value,remove);
    try {if(remove)doc.deleteIn(parts);else doc.setIn(parts,value);}catch{throw new Error('This configuration uses YAML constructs that cannot be changed safely. No settings were written.');}
  }
  if(pending.some(([key])=>key.startsWith('theme.')))resolveTheme({preset:'navy',...expected.theme});
  if(pending.some(([key])=>key==='logo.type'||key==='logo.image_path')&&expected.logo?.type==='image'&&!expected.logo.image_path)throw new Error('Choose a logo image or use a text logo.');
  const chat=expected.ai_chat;
  if(pending.some(([key])=>['ai_chat.protocol','ai_chat.api_url','ai_chat.enabled'].includes(key))&&chat?.enabled===true&&chat.protocol==='gemini'&&!String(chat.api_url??'').includes('{model}'))throw new Error('Gemini chat endpoint must include {model}.');
  if(pending.some(([key])=>['ai_chat.embeddings.enabled','ai_chat.embeddings.api_url','ai_chat.embeddings.model'].includes(key))&&chat?.embeddings?.enabled===true&&(!chat.embeddings.api_url||!String(chat.embeddings.model??'').trim()))throw new Error('Enable meaning-based search with an embedding endpoint and model.');
  const result=doc.toString({lineWidth:0});
  if(!isDeepStrictEqual(parse(result),expected))throw new Error('This configuration uses YAML constructs that cannot be changed safely. No settings were written.');
  return result;
}
