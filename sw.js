// Only cache the public shell. Never intercept account or API traffic.
const prefix='split-circle-shell-'
const version=prefix+'10'
const root=new URL('./',self.location.href)
const assets=['./','style.css?v=10','logic.js?v=10','app.js?v=10','mobile.js?v=10','cloud.js?v=10',
  'manifest.webmanifest','icon-192.png','icon-512.png'].map(path=>new URL(path,root).href)
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(
    assets.map(url=>new Request(url,{cache:'reload'}))
  )))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()){
      if(name.startsWith(prefix)&&name!==version)await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  const url=new URL(event.request.url)
  if(url.origin!==root.origin)return
  const page=event.request.mode==='navigate' &&
    [root.pathname,root.pathname+'index.html'].includes(url.pathname)
  const key=page?root.href:url.href
  if(!assets.includes(key))return
  event.respondWith((async()=>{
    const cache=await caches.open(version)
    try{
      const response=await fetch(event.request)
      if(response.ok&&!response.redirected)return response
      return await cache.match(key)||response
    }catch{
      return await cache.match(key)||Response.error()
    }
  })())
})
