/* The site provides one locale. Android ships every locale for offline use.
   The same Latin-script index provides restaurant names, addresses and IDs. */
(function(root,factory){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  function localize(lang,en){
    if(!['es','fr','de'].includes(lang))throw Error('Unsupported catalogue locale '+lang);
    const data=node ? require('./data/dict-'+lang+'.js') : root.GTDictionaries?.[lang]||root.GTDictionary;
    if(data?.lang!==lang)throw Error('Missing catalogue for '+lang);
    return factory(data,en||root.GTEnglish);
  }
  if(node)module.exports=localize;
  else root.GTLocalize=localize;
})(typeof window==='undefined'?globalThis:window,function(data,en){
  'use strict';
  const {lang,categories,categoryIntro,occasions,selections,cities,routes,features,cuisines,tips}=data;
  const places={};
  for(const [id,p] of Object.entries(en.places)){
    const row=data.places[id];
    if(!row)throw Error('Missing '+lang+' venue '+id);
    const [dish,note,reason,description,tip,uncertain,searchDescription]=row;
    const {name,address}=p;
    const review=typeof description==='string'?description:
      data.starts[description].replace('{name}',()=>name).replace('{dish}',()=>dish)+
      (tip>=0?' '+tips[tip]:'');
    places[id]={name,address,cuisine:cuisines[p.cuisine],features:p.features.map(f=>features[f]),dish,note:typeof note==='number'?data.labels[note]:note,
      reason:reason||dish,review,...('uncertain' in p?{uncertain:uncertain||''}:{}),
      ...(searchDescription?{searchDescription}:{})};
  }
  return {places,categories,occasions,categoryIntro,cities,selections,routes};
});
