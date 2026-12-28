const C='veevux-v7',A=['/','/index.html','/staff.html','/admin.html','/style.css','/app.js','/logo.svg','/icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.pathname.startsWith('/api/'))return;
 const net=()=>fetch(r).then(x=>{if(x.ok||x.type==='opaque'){const cp=x.clone();caches.open(C).then(c=>c.put(r,cp))}return x});
 // images and fonts: show the saved copy at once. Pages and code: always try the latest first.
 if(/\.(png|jpe?g|svg|ico|woff2)$/.test(u.pathname)||u.hostname.startsWith('fonts.'))e.respondWith(caches.match(r).then(c=>c||net()));
 else e.respondWith(net().catch(()=>caches.match(r)));});
