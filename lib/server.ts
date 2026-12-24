import 'server-only';
import {createClient} from '@supabase/supabase-js';
const options={auth:{persistSession:false,autoRefreshToken:false}};
export const admin=()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,options);
export function publicServerClient(){return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,options);}
export async function authenticated(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];if(!token)throw new Error('Unauthorized');
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{global:{headers:{Authorization:'Bearer '+token}},...options});
 const {data,error}=await db.auth.getUser(token);if(error||!data.user)throw Error('Unauthorized');
 if(!data.user.email_confirmed_at)throw Error('authUnverified');
 return {db,user:data.user};
}
export function unwrap<T>(r:{data:T;error:any}):T{if(r.error)throw Error(r.error.message);return r.data;}
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
