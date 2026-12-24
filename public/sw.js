const CACHE='renewflow-offline-v7';
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/offline.html','/offline.js','/offline-messages.js','/offline.css','/icon-192.png','/apple-touch-icon.png','/icon-512.png','/maskable-512.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('renewflow-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=='GET'||url.origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match('/offline.html')));return;}
 // Only versioned public build files; no authenticated API, RSC, user avatars or tokens.
 if(url.pathname.startsWith('/_next/static/')&&!url.search){e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(response=>{if(response.ok&&response.type==='basic'){const copy=response.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy)));}return response;})));return;}
 if(['/offline.js','/offline-messages.js','/offline.css','/icon-192.png','/apple-touch-icon.png','/icon-512.png','/maskable-512.png'].includes(url.pathname))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
self.addEventListener('push',e=>{let data={};try{data=e.data?.json()||{};}catch{}
 e.waitUntil(self.registration.showNotification(data.title||'Renewflow',{body:data.body||'',icon:'/icon-192.png',tag:data.tag||'renewflow',lang:data.lang||'zh-TW',data:{url:'/?view=subscriptions'}}));});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{for(const c of clients){if(new URL(c.url).origin===self.location.origin){await c.focus();return c.navigate('/?view=subscriptions');}}return self.clients.openWindow('/?view=subscriptions');}));});
