export function validSiteLink(value:string){
  if(!value||value!==value.trim()||/[\\\u0000-\u0020\u007f]/.test(value))return false;
  try{
    if(value.startsWith('/')||value.startsWith('#')){
      const decoded=decodeURIComponent(value);
      return !decoded.startsWith('//')&&!/[\\\u0000-\u001f\u007f]/.test(decoded);
    }
    const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password;
  }catch{return false;}
}
