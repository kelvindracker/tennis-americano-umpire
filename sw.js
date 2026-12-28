const C='umpire-lock-1',F=['./','config.js','guard.js','app.enc','voice-man.enc','voice-woman.enc','voice-id-man.enc','voice-id-woman.enc','manifest.json','icon.png'];
addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('umpire-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
// saved copy first, so the app opens on court without internet
addEventListener('fetch',e=>{if(e.request.url.endsWith('/config.js'))return e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(e.request)));if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
