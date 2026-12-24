import {isNative} from './native-platform';
import {createClient} from '@supabase/supabase-js';
export function authStorageKey(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL;return url?'sb-'+new URL(url).hostname.split('.')[0]+'-auth-token':'';}
export const cloudEnabled=Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)&&process.env.NEXT_PUBLIC_DATA_MODE!=='local';
export function browserClient(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;return cloudEnabled&&url&&key?createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:isNative()?'pkce':'implicit'}}):null;}
