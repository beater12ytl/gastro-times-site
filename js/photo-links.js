'use strict';
// A known branch can have a photo tab, its own gallery, or a guide page
// opening on a strip of photos. Never send a photo button to a map search.
(function(){
 const guide=/^https:\/\/guide\.michelin\.com\/en\/[^/?#\\\s]+\/[^/?#\\\s]+\/restaurant\/[^/?#\\\s]+$/;
 const domain=url=>new URL(url).hostname.replace(/^www\./,'');
 const pages={
  'restaurantji.com':'Restaurantji',
  'la.eater.com':'Eater LA','mytglvdk.com':'MYT+GLVDK'
 };
 function resolve(place,targets){
  const key=targets?.[place.id]||'';
  const map=/^[\w-]+\/\d+$/.test(key)?'https://yandex.ru/maps/org/'+key+'/':place.mapUrl||'';
  if(/^https:\/\/yandex\.(?:ru|kz|by|com|uz|tj)\/maps\/(?:[a-z]{2}\/)?org\/(?:[\w-]+\/)?\d+\/?$/.test(map)){
   return {provider:'yandex',url:map.replace('yandex.tj/','yandex.ru/').replace(/\/?$/,'/gallery/')};
  }
  if(/^[a-z-]+\/A\d+\/A\d+\/\d+\/$/.test(key)){
   return {provider:'Tabelog',url:'https://tabelog.com/en/'+key+'dtlphotolst/'};
  }
  if(/^0x[0-9a-f]{1,16}:0x[0-9a-f]{6,16}$/.test(key)){
   return {provider:'google',url:'https://www.google.com/maps/place//data=!4m3!3m2!1s'+key+'!10e5'};
  }
  if(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[a-z0-9_~./%-]+$/i.test(key)){
   const host=domain(key);
   if(pages[host])return {provider:pages[host],url:key,archive:host==='la.eater.com'||host==='mytglvdk.com'};
   if(host!=='guide.michelin.com'&&/^https?:\/\//.test(place.site)&&host===domain(place.site))return {provider:'venue',url:key};
  }
  // These listings are language-independent in the catalogue. Explicit
  // overrides cover renamed paths without changing the editorial sources.
  const url=key||place.sources?.find(x=>guide.test(x));
  if(guide.test(url))return {provider:'MICHELIN Guide',url};
  return null;
 }
 if(typeof module==='object'&&module.exports)module.exports=resolve;
 else window.GTPhotoSource=place=>resolve(place,window.GTPhotoTargets);
})();
