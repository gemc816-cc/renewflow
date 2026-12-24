import {publicApiBase,isNative} from './native-platform.ts';
/** No offline write queue: wait for server acknowledgement and refresh snapshot. */
export function snapshotIsCurrent(request:number,latest:number,owner:string,currentOwner:string){return request===latest&&owner===currentOwner;}
export class CloudRequestError extends Error {readonly status:number;constructor(message:string,status:number){super(message);this.status=status;}}
export async function cloudRequest<T>(token:()=>Promise<string>,resource:string,body?:unknown,fetcher:typeof fetch=fetch):Promise<T>{
 const access=await token();if(!access)throw Error('Unauthorized');
 const form=body instanceof FormData;
 const response=await fetcher((isNative()?publicApiBase():'')+'/api/'+resource,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+access,...(form?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:form?body:JSON.stringify(body)}),cache:'no-store'});
 const data=await response.json();if(!response.ok)throw new CloudRequestError(data.error??'Request failed',response.status);return data as T;
}
