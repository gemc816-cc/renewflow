// Serve native-dist via vite preview with SPA fallback before running.
// This proves static React bundle behavior in Chromium, not Android WebView plugins.
import {spawnSync} from 'node:child_process';
for(const script of ['scripts/smoke-browser.mjs','scripts/smoke-profile-browser.mjs']){
 const r=spawnSync(process.execPath,[script],{stdio:'inherit',env:{...process.env,BASE_URL:process.env.BASE_URL||'http://127.0.0.1:4173'}});
 if(r.status!==0)process.exit(r.status??1);
}
