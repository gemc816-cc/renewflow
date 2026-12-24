import { useSyncExternalStore } from 'react';
const event = 'renewflow:navigation';
function subscribe(fn:()=>void){window.addEventListener('popstate',fn);window.addEventListener(event,fn);return()=>{window.removeEventListener('popstate',fn);window.removeEventListener(event,fn);};}
const path=()=>window.location.pathname;
function navigate(url:string,replace:boolean){const target=new URL(url,location.origin);if(target.origin!==location.origin)throw Error('External navigation');if(target.pathname===location.pathname&&target.search===location.search&&target.hash===location.hash)return;history[replace?'replaceState':'pushState']({},'',target.pathname+target.search+target.hash);window.dispatchEvent(new Event(event));window.scrollTo(0,0);}
const router={push:(p:string)=>navigate(p,false),replace:(p:string)=>navigate(p,true)};
export function usePathname(){return useSyncExternalStore(subscribe,path,()=>'/');}
export function useRouter(){return router;}
