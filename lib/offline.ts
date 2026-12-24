export const offlineKey='renewflow.offline.v1';
export function saveOffline(data:any){
 if(!data.profile?.offline_enabled){localStorage.removeItem(offlineKey);return;}
 // Opt-in only. No platform usernames, email, bank/card, transaction or tokens.
 const rows=data.subscriptions.map((s:any)=>({name:data.services.find((x:any)=>x.id===s.service_id)?.name??'',date:s.next_renewal_date,currency:s.currency,amount:String(s.amount),status:s.status}));
 localStorage.setItem(offlineKey,JSON.stringify({at:Date.now(),rows}));
}
