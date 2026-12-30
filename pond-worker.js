'use strict';
// Limit storage and control to this game's published files. No API responses or player IDs.
const version='ae4e5aa4f40d',prefix='pondking-web-';
const base=new URL(self.registration.scope),files=new Set(['','index.html','rank.html','pond-detail-9c0749edb7a4.json','look-02ef1b0f3b29.json','look-7385709b338b.json','look-f0093f720eae.json','look-efb71e9f57a5.json','look-7c4ad665abaf.json','look-8210fac8f319.json','look-c67811ebec0d.json','look-0814e2d4e775.json','look-79eeaf98fd57.json','look-a38742ffa832.json']);
const name=prefix+version;
function key(u){
 if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return '';
 const f=u.pathname.slice(base.pathname.length);
 return files.has(f)?new URL(f||'index.html',base).href:'';
}
const accept=(r,k)=>r?.ok&&r.status===200&&r.type==='basic'&&!r.redirected&&
 (r.headers.get('Content-Type')||'').toLowerCase().includes(k.endsWith('.json')?'application/json':'text/html');
// When a prior release is cached, stage the new game before retiring the old
// worker. Never copy an older index into the new cache. Offline users keep
// their functioning installation until the update has actually arrived.
const indexKey=new URL('index.html',base).href;
const current=async r=>accept(r,indexKey)&&(await r.clone().text()).includes('window.POND_ART.build="'+version+'"');
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const names=await caches.keys();
 for(const n of names){
   if(n===name||!n.startsWith(prefix))continue;
   const old=await (await caches.open(n)).match(indexKey);
   if(!old)continue;
   let r=old;
   if(!await current(r)){
     const u=new URL('./?v=4.3.0',base);
     r=await fetch(u,{cache:'no-cache',credentials:'same-origin'});
     if(!await current(r))throw Error('Game and worker builds differ');
   }
   await (await caches.open(name)).put(indexKey,r);
   break;
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const next=await caches.open(name);
 for(const n of await caches.keys()){
   if(n===name||!n.startsWith(prefix))continue;
   // The image pack uses a content hash. Keep it across code-only releases.
   const prev=await caches.open(n);
   for(const file of ['pond-detail-9c0749edb7a4.json','look-02ef1b0f3b29.json','look-7385709b338b.json','look-f0093f720eae.json','look-efb71e9f57a5.json','look-7c4ad665abaf.json','look-8210fac8f319.json','look-c67811ebec0d.json','look-0814e2d4e775.json','look-79eeaf98fd57.json','look-a38742ffa832.json']){
     const k=new URL(file,base).href;
     const r=await prev.match(k);
     if(r&&!(await next.match(k)))await next.put(k,r);
   }
   await caches.delete(n);
 }
 await self.clients.claim();
})()));
self.addEventListener('message',e=>{
 if(e.data?.type!=='played'||e.data.build!==version||!e.source?.url)return;
 const u=new URL(e.source.url),k=key(u);
 if(!k||!k.endsWith('/index.html'))return;
 e.waitUntil((async()=>{
   const c=await caches.open(name);
   if(await c.match(k))return;
   // Use the browser's cached document for the first visit; avoid a second download.
   const r=await fetch(u.href,{cache:'force-cache',credentials:'same-origin'});
   if(await current(r))await c.put(k,r);
 })().catch(()=>{}));
});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const u=new URL(e.request.url),k=key(u);
 if(!k)return;
 const html=k.endsWith('.html');
 if(html&&e.request.mode!=='navigate')return;
 if(!html&&u.search)return;
 // Serve cached gameplay immediately. Periodically check for a new version in the background.
 const c=caches.open(name).catch(()=>null);
 const hit=c.then(store=>store?.match(k)).catch(()=>null);
 const task=hit.then(async cached=>{
   if(cached&&!html)return cached;
   if(cached&&Date.now()-Date.parse(cached.headers.get('date')||'')<300000&&
      new URL(cached.url).search===u.search)return cached;
   try{
     const r=await fetch(e.request,html&&cached?{cache:'no-cache'}:undefined);
     if(!accept(r,k))return cached||r;
     if(k===indexKey&&cached&&!await current(r))return cached;
     const store=await c;
     if(store)await store.put(k,r.clone()).catch(()=>{});
     return r;
   }catch(err){if(cached)return cached;throw err}
 });
 e.waitUntil(task.then(()=>{},()=>{}));
 e.respondWith(hit.then(cached=>{
   if(!cached)return task;
   if(u.searchParams.has('v')&&new URL(cached.url).search!==u.search)
     return Promise.race([task,new Promise(resolve=>setTimeout(()=>resolve(cached),850))]);
   return cached;
 }));
});