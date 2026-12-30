'use strict';
const appRoot = new URL('./',self.registration.scope);
const prefix = 'gastro-times:'+appRoot.pathname+':';
const shell=prefix+'shell-v4a',images=prefix+'images-v5';
const local=path=>new URL(path,appRoot).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(shell);
  const start=new Set(['assets/brand/gt.webp','assets/brand/gastro-times.webp',
    'assets/grain.svg','assets/cafe.webp','assets/brand/app-192.png','favicon.ico','favicon.png','site.webmanifest']);
  await Promise.all(['','ru/','en/','es/','de/','fr/'].map(async path=>{
    const index=await fetch(local(path),{cache:'reload'});
    if(!index.ok)throw Error('Missing guide '+path);
    const html=await index.clone().text();
    for(const [,name] of html.matchAll(/(?:src|href)="([^"]+)"/g))
      if(/^(?:js\/|[a-z-]+\.css|(?:site|app-[a-z]{2})\.webmanifest)/.test(name))start.add(name);
    await cache.put(local(path),index);
  }));
  await cache.addAll([...start].map(name=>new Request(local(name),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&![shell,images].includes(name))await caches.delete(name);
  await self.clients.claim();
})()));
async function documentPage(request){
 const cache=await caches.open(shell);
 try{
   const response=await fetch(request,{cache:'no-cache'});
   if(response.ok||response.status===404)return response;
 }catch{}
 const u=new URL(request.url);
 const lang=u.pathname.match(/^\/(ru|en|de|es|fr)(?:\/|$)/)?.[1];
 if(!lang&&u.pathname!=='/'&&u.pathname!=='/index.html')return Response.redirect(local('ru'+u.pathname+u.search),302);
 return (await cache.match(local(lang?lang+'/':'./')))||Response.error();
}
async function asset(request){
 const cache=await caches.open(shell);
 const hit=await cache.match(request);
 if(hit)return hit;
 if(request.destination!=='image')return fetch(request);
 const media=await caches.open(images);
 const saved=await media.match(request);
 if(saved)return saved;
 try{
   const file=await fetch(request,{cache:'no-cache'});
   if(file.ok && file.type==='basic'){
     try{
       await media.put(request,file.clone());
       const keys=await media.keys();
       if(keys.length>90)await Promise.all(keys.slice(0,keys.length-90).map(k=>media.delete(k)));
     }catch{}
   }
   return file;
 }catch{
   if(request.url.includes('/assets/photos/'))return Response.error();
   return (await cache.match(local('assets/brand/gt.webp')))||Response.error();
 }
}
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==appRoot.origin||!u.pathname.startsWith(appRoot.pathname))return;
 const path=u.pathname.slice(appRoot.pathname.length);
 const route=path.replace(/^(?:ru|en|es|de|fr)(?:\/|$)/,'');
 if(r.mode==='navigate'&&(route===''||route==='index.html'||/^(?:(?:catalog|install|about|collections|paper)|(?:city|place|routes|route|collection|category|paper)\/[^/]+)\/(?:index\.html)?$/.test(route)))event.respondWith(documentPage(r));
 else if(/^(?:assets\/|js\/|[a-z-]+\.css$|(?:site|app-[a-z]{2})\.webmanifest$)/.test(path))event.respondWith(asset(r));
});
