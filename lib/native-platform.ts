import {Capacitor} from '@capacitor/core';
export const isNative=()=>Capacitor.isNativePlatform();
export function publicApiBase(){
 const raw=process.env.NEXT_PUBLIC_API_BASE_URL??'';
 if(!raw)return '';
 const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Invalid API origin');
 return u.origin;
}
export async function exportJson(data:unknown,filename:string){
 const text=JSON.stringify(data,null,2);
 if(isNative()){
  const {Filesystem,Directory,Encoding}=await import('@capacitor/filesystem');
  const {Share}=await import('@capacitor/share');
  const result=await Filesystem.writeFile({path:filename,data:text,directory:Directory.Cache,encoding:Encoding.UTF8});
  // Android share sheet lets user choose Files/Drive. Remove private cache on next export/launch (see docs).
  await Share.share({title:filename,files:[result.uri]});return;
 }
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
