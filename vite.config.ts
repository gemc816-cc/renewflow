import {defineConfig,loadEnv} from 'vite';
import tailwindcss from '@tailwindcss/vite';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url));
export default defineConfig(({mode})=>{
 const env={...loadEnv(mode,here,'NEXT_PUBLIC_'),...process.env};
 const keys=['NEXT_PUBLIC_DATA_MODE','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_API_BASE_URL','NEXT_PUBLIC_VAPID_PUBLIC_KEY'] as const;
 const cloud=env.NEXT_PUBLIC_DATA_MODE!=='local'&&Boolean(env.NEXT_PUBLIC_SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_API_BASE_URL);
 if(cloud){
  for(const k of ['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_API_BASE_URL']){const u=new URL(env[k]??'');if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||['localhost','127.0.0.1'].includes(u.hostname))throw Error(k+' must be a remote HTTPS origin');}
  const key=env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??'';if(!key||key.startsWith('sb_secret_'))throw Error('Publishable key required, never service role');
  if(key.split('.').length===3){const payload=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString());if(payload.role!=='anon')throw Error('Only anon JWT is allowed');}
 }
 const define=Object.fromEntries(keys.map(k=>['process.env.'+k,JSON.stringify(cloud?env[k]??'':k==='NEXT_PUBLIC_DATA_MODE'?'local':'')]));
 return {root:here+'native',publicDir:here+'public',envDir:here,plugins:[tailwindcss(),{name:'renewflow-native-csp',transformIndexHtml(){const allowed=cloud?[new URL(env.NEXT_PUBLIC_SUPABASE_URL!).origin,new URL(env.NEXT_PUBLIC_API_BASE_URL!).origin].join(' '):'';return [{tag:'meta',attrs:{'http-equiv':'Content-Security-Policy',content:"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: "+allowed+"; connect-src 'self' "+allowed+"; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"},injectTo:'head-prepend'}];}}],resolve:{alias:{'next/navigation':here+'native/router.ts'}},define,esbuild:{jsx:'automatic'},build:{outDir:here+'native-dist',emptyOutDir:true,target:'es2022'}};
});
