'use strict';
// This worker controls /pet/ only. It never caches online statistics or account pages.
const prefix='momo-pet-shell-', cacheName=prefix+'__VERSION__';
const root=new URL('./',self.location.href);
const asset=u=>u.origin===root.origin && /^\/assets\/[a-z0-9-]+\.(?:svg|webp|mp3)$/.test(u.pathname) && !u.search;
const files=['./','island.css','pet-screen.css','sound.js','views.js','portrait.js','screen.js','island.js',
  'home.webmanifest','icon-180.png','icon-192.png','icon-512.png','/assets/mark.svg','/assets/touch.svg',
  '/assets/kitty.webp','/assets/kitty-closed.webp','/assets/kitty.mp3',
  ...['bunny','silver','ragdoll','puppy'].map(k=>'/assets/'+k+'-preview.webp')];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const c=await caches.open(cacheName);
  await c.addAll(files.map(x=>new Request(new URL(x,root),{cache:x.startsWith('/assets/')?'default':'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request,u=new URL(request.url);
  if(request.method!=='GET'||u.origin!==root.origin||request.headers.has('range'))return;
  if(!asset(u)&&!u.pathname.startsWith(root.pathname))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const entry=u.pathname===root.pathname+'index.html'||u.pathname===root.pathname?root.href:request;
    const found=await cache.match(entry);
    if(found)return found;
    const net=await fetch(request);
    if(net.ok&&net.status===200&&!net.redirected&&asset(u)){
      try{await cache.put(request,net.clone());}catch{}
    }
    return net;
  })());
});
self.addEventListener('message',e=>{
  if(!Array.isArray(e.data?.assets))return;
  e.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    for(const src of e.data.assets.slice(0,16)){
      try{
        const u=new URL(src);if(!asset(u)||await cache.match(u.href))continue;
        const file=await fetch(u.href);if(file.ok&&!file.redirected)await cache.put(u.href,file);
      }catch{}
    }
  })());
});
