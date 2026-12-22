import MarkdownIt from 'markdown-it';

type Token=ReturnType<MarkdownIt['parse']>[number];
function* walk(tokens:Token[]):Generator<Token>{
  for(const token of tokens){yield token;if(token.children)yield* walk(token.children);}
}

// Only stage a replacement if the rendered document changes exactly one intended
// destination, not code samples, other Markdown links or visible text.
export function repairDestination(md:MarkdownIt,content:string,kind:'link'|'image',oldHref:string,replacement:string):string|null{
  if(!oldHref||oldHref===replacement||oldHref.length>2000||/[\r\n]/.test(oldHref))return null;
  const tokens=md.parse(content,{});
  const attribute=kind==='link'?'href':'src',type=kind==='link'?'link_open':'image';
  const matches=[...walk(tokens)].filter(token=>token.type===type&&token.attrGet(attribute)===oldHref);
  if(matches.length!==1)return null;
  matches[0].attrSet(attribute,md.normalizeLink(replacement));
  const expected=md.renderer.render(tokens,md.options,{});
  const candidates:string[]=[];
  let index=content.indexOf(oldHref),attempts=0;
  while(index!==-1){
    if(++attempts>30)return null;
    const candidate=content.slice(0,index)+replacement+content.slice(index+oldHref.length);
    if(md.render(candidate,{})===expected)candidates.push(candidate);
    if(candidates.length>1)return null;
    index=content.indexOf(oldHref,index+oldHref.length);
  }
  return candidates.length===1?candidates[0]:null;
}
