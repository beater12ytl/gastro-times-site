'use strict';
// Run with node tools/photo-check.cjs. Checks the catalogue without fetching images.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const resolve=require('../js/photo-links.js');
const read=file=>JSON.parse(fs.readFileSync(path.join(__dirname,'..','js',file+'.js'),'utf8').split(/window\.\w+\s*=\s*/).at(-1).replace(/;\s*$/,''));
const places=read('data/places'),targets=read('photo-targets'),ids=new Set(places.map(p=>p.id));
const links=new Map(),listings=new Set(),counts={};
for(const id of Object.keys(targets))assert(ids.has(id),'Unknown photo target '+id);
for(const p of places){
 const photo=resolve(p,targets);
 assert(photo,'Missing photo destination for '+p.id);
 const {provider,url}=photo,u=new URL(url);
 if(Array.isArray(targets[p.id])){
  assert.equal(provider,'google',p.id+' missing primary gallery');
  assert.equal(typeof photo.guide,'string',p.id+' missing alternate');
  assert.equal(resolve(p,{[p.id]:photo.guide})?.provider,'MICHELIN Guide');
 }
 if(photo.guide||provider==='MICHELIN Guide'){
  const alternate=photo.guide||url;
  assert(!listings.has(alternate),p.id+' repeated guide page');
  listings.add(alternate);
 }
 assert(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash,p.id+' invalid link');
 assert(!u.pathname.includes('/maps/search/'),p.id+' search in place of photos');
 if(provider==='google')assert.match(url,/^https:\/\/www\.google\.com\/maps\/place\/\/data=!4m3!3m2!1s0x[0-9a-f]+:0x[0-9a-f]+!10e5$/);
 if(provider==='yandex')assert.match(u.pathname,/\/\d+\/gallery\/$/);
 if(provider==='Tabelog')assert(u.pathname.endsWith('/dtlphotolst/'));
 if(provider==='MICHELIN Guide')assert.equal(u.hostname,'guide.michelin.com');
 if(provider==='venue')assert.equal(u.hostname.replace(/^www\./,''),new URL(p.site).hostname.replace(/^www\./,''));
 const id=provider==='google'?url.split(':0x').pop():provider==='yandex'?u.pathname.split('/').at(-3):u.href;
 assert(!links.has(id),'Repeated link for '+links.get(id)+' and '+p.id);
 links.set(id,p.id);counts[provider]=(counts[provider]||0)+1;
}
const sample={id:'test',site:'https://restaurant.example/',sources:[],mapUrl:'https://www.google.com/maps/search/?api=1&query=1,2'};
for(const value of ['','javascript:alert(1)','https://example.org/photos','https://restaurant.example/user?query=1','https://restaurant.example.evil.org/gallery/']){
 assert.equal(resolve(sample,{test:value}),null);
}
const pair=['0x1:0x123abc',true],listing='https://guide.michelin.com/en/region/city/restaurant/name';
assert.equal(resolve({...sample,sources:[listing]},{test:pair}).guide,listing);
for(const value of ['javascript:alert(1)','https://guide.michelin.com.example.org/en/a/b/restaurant/c','https://guide.michelin.com/en/a/b/restaurant/c?q=1']){
 assert.equal(resolve(sample,{test:[pair[0],value]}).guide,undefined);
}
console.log('Photo destinations',links.size,counts);
