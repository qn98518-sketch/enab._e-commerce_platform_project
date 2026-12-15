const shell='enab-shell-v1'
self.addEventListener('install',event=>event.waitUntil(caches.open(shell).then(cache=>cache.addAll(['/offline.html','/logo.svg','/favicon.svg']))))
self.addEventListener('fetch',event=>{
const url=new URL(event.request.url)
if(url.origin!==self.location.origin||event.request.method!=='GET')return
if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')))
else if(['/logo.svg','/favicon.svg'].includes(url.pathname))event.respondWith(caches.match(event.request).then(r=>r||fetch(event.request)))
})
