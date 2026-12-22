import path from 'node:path';

export const imageTypes: Record<string,string> = {
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif',
  '.webp':'image/webp','.avif':'image/avif','.bmp':'image/bmp'
};

export const imageMime = (name:string) => imageTypes[path.extname(name).toLowerCase()];
const encodeSegment = (part:string) => encodeURIComponent(part).replace(/[!'()*]/g,char=>'%'+char.charCodeAt(0).toString(16).toUpperCase());
export function imageUrl(scope:'public'|'docs',name:string) {
  return (scope==='public'?'/static/images/':'/docs-assets/')+name.split('/').map(encodeSegment).join('/');
}

// Signature check, not a full decoder. Never accept SVG or arbitrary renamed files.
export function validImageSignature(name:string, data:Buffer):boolean {
  const starts=(s:string)=>data.subarray(0,s.length).toString('ascii')===s;
  const ext=path.extname(name).toLowerCase();
  if(ext==='.png')return data.length>=8&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(ext==='.jpeg'||ext==='.jpg')return data.length>=3&&data[0]===255&&data[1]===216&&data[2]===255;
  if(ext==='.gif')return starts('GIF87a')||starts('GIF89a');
  if(ext==='.webp')return data.length>=12&&starts('RIFF')&&data.subarray(8,12).toString('ascii')==='WEBP';
  if(ext==='.bmp')return data.length>=14&&starts('BM');
  if(ext==='.avif'){
    if(data.length<16||data.subarray(4,8).toString('ascii')!=='ftyp')return false;
    const size=data.readUInt32BE(0);
    if(size<16||size>data.length)return false;
    for(let i=8;i+4<=size;i+=4){if(i===12)continue;if(['avif','avis'].includes(data.subarray(i,i+4).toString('ascii')))return true;}
  }
  return false;
}
