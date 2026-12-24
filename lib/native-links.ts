/** Only known, token-free email-change return or PKCE auth codes. Never accept JWTs over custom scheme. */
export function nativeCallback(raw:string):string|null {
 try {
  const u=new URL(raw);
  if(u.protocol!=='com.renewflow.app:'||u.hostname!=='auth'||u.port||u.username||u.password)return null;
  if(!['/verify','/recovery','/email-change'].includes(u.pathname))return null;
  const hash=new URLSearchParams(u.hash.slice(1));
  if(u.searchParams.has('access_token')||hash.has('access_token')||hash.has('refresh_token')||u.searchParams.has('refresh_token'))return null;
  if(u.pathname==='/email-change')return '/auth/email-change';
  const code=u.searchParams.get('code');if(code&&code.length<=1024){const flow=u.searchParams.get('sb_flow_id');if(flow&&!/^[a-zA-Z0-9_-]{8,64}$/.test(flow))return null;return '/auth'+u.pathname+'?code='+encodeURIComponent(code)+(flow?'&sb_flow_id='+encodeURIComponent(flow):'');}
  if(u.searchParams.has('error')||hash.has('error'))return '/auth'+u.pathname+'?error=access_denied';
  return null;
 }catch{return null;}
}
