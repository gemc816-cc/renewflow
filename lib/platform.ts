export const platformLinks={apple:'https://apps.apple.com/account/subscriptions',google:'https://play.google.com/store/account/subscriptions',direct:'',other:''} as const;
export function safeHttps(value:string){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)throw Error('HTTPS URL required');return u.href;}
export function pushEndpointAllowed(value:string){
  try{const u=new URL(safeHttps(value));return !u.port&&['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com','web.push.apple.com','wns.windows.com'].some(h=>u.hostname===h||(h==='push.services.mozilla.com'&&u.hostname.endsWith('.'+h))||(h==='web.push.apple.com'&&u.hostname.endsWith('.'+h))||(h==='wns.windows.com'&&u.hostname.endsWith('.'+h)));}
  catch{return false;}
}
