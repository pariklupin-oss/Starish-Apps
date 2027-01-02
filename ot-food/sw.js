// Opens from the phone's copy at once and brings the new version in the background (shown on the next open).
// Only this app's own files are kept. Account data always comes live from the server and is never stored here.
const CACHE='otfood-v1';
const SHELL=['./','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(SHELL.map(u=>c.add(new Request(u,{cache:'reload'}))))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('otfood-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return;
 const key=e.request.mode==='navigate'?self.registration.scope:u.origin+u.pathname;
 const net=fetch(u.href,{cache:'no-cache'}).then(async r=>{if(r.ok)await(await caches.open(CACHE)).put(key,r.clone());return r});
 e.waitUntil(net.catch(()=>{}));
 e.respondWith(caches.open(CACHE).then(c=>c.match(key)).then(hit=>hit||net));});
