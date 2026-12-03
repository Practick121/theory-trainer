const CACHE='theory-trainer-v0.2.0-'+self.registration.scope;
const FILES=['./index.html','./manifest.webmanifest','./src/style.css?v=0.2.0','./src/core.js?v=0.2.0','./src/graph.js?v=0.2.0','./src/app.js?v=0.2.0','./courses/catalog.js?v=0.2.0','./vendor/dagre.min.js','./vendor/mathjax.js','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('theory-trainer-')&&key.endsWith(self.registration.scope)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope))return;
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(event.request.mode==='navigate'?'./index.html':event.request))||fetch(event.request)));
});
