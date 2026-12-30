'use strict';
// Share the same groups, paths and page boundaries between the site builder,
// interactive catalogue and offline WebView. Menu text never determines a group.
(function(factory){
  if(typeof module==='object'&&module.exports)module.exports=factory;
  else window.GTCuisines=factory(window.GUIDE.cities,window.PLACES,window.GTEnglish.places,window.GTLang);
})(function cuisineGuide(cities,places,english,lang){
  const t=(ru,en,es,de,fr)=>({ru,en,es,de,fr})[lang];
  const label=t('По кухне','Browse by cuisine','Por tipo de cocina','Nach Küche','Par cuisine');
  const home=t('Главная','Home','Inicio','Startseite','Accueil');
  const pageLabel=t('Страница','Page','Página','Seite','Page');
  // Only single, specific categories. Broad styles, venue types and mixed
  // labels stay available as ordinary filters, without their own public URLs.
  const generic=new Set(['Restaurant','Café','Coffee shop','Contemporary','Creative','Innovative',
    'Farm to table','Classic Cuisine','Traditional Cuisine','Regional Cuisine','International',
    'Regional','Home cooking','Small eats','Modern Cuisine','Seasonal Cuisine']);
  const aliases=new Map([['Mediterranean Cuisine','Mediterranean'],['Chiu Chow','Chao Zhou'],
    ['Modern French','French Contemporary'],['British Contemporary','Modern British'],['Seafood','Fish and Seafood']]);
  const slug=s=>s.toLowerCase().replace(/ø/g,'o').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const identity=s=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'');
  const buckets=new Map(),pages=new Map(),byVenue=new Map(),byChoice=new Map(),byCity=new Map(cities.map(c=>[c.key,[]]));
  for(const p of places){
    const key=english[p.id]?.cuisine;
    if(!key||generic.has(key)||key.includes(','))continue;
    const topic=aliases.get(key)||key,id=p.city+'/'+topic;
    if(!buckets.has(id))buckets.set(id,{topic,items:[],keys:new Set()});
    const b=buckets.get(id);
    b.items.push(p);b.keys.add(key);
  }
  const overrides={
    'Fish and Seafood':t('Рыба и морепродукты','Fish and seafood','Pescado y marisco','Fisch und Meeresfrüchte','Poissons et fruits de mer'),
    'Asian':t('Азиатская','Asian','Cocina asiática','Asiatisch','Cuisine asiatique'),
    'Modern Kazakh':t('Современная казахская','Modern Kazakh','Cocina kazaja moderna','Modern-kasachisch','Cuisine kazakhe moderne'),
    'Unagi / Freshwater Eel':t('Угорь унаги','Unagi','Anguila unagi','Unagi','Anguille unagi')
  };
  const regions=new Set(['Caucasus region','Middle Eastern','Pan-Asian','Latin American','New Zealand','Russian Far East','Southern','Sichuan','Chao Zhou','Jiangzhe','Fujian','Taizhou','Shandong','Ningbo','Shun Tak','Zhejiang','Hang Zhou','Cantonese','African','Peranakan']);
  const styles=new Set(['Vegan','Vegetarian','Fusion','Buryat','Huaiyang','Lyonnaise','Creole']);
  const englishTitles={'Caucasus region':'Caucasian cuisine','Russian Far East':'Cuisine of the Russian Far East',
    'Sushi bar':'Sushi bars',Patisserie:'Patisseries',Pizzeria:'Pizzerias',Izakaya:'Izakayas',
    'Chao Zhou':'Chaozhou cuisine','Hang Zhou':'Hangzhou cuisine','Shun Tak':'Shunde cuisine',
    Steakhouse:'Steakhouses',Bakery:'Bakeries',Deli:'Delis',Southern:'Southern US food'};
  const pluralTitles={
    Patisserie:t('Кондитерские','Patisseries','Pastelerías','Konditoreien','Pâtisseries'),
    Pizzeria:t('Пиццерии','Pizzerias','Pizzerías','Pizzerien','Pizzerias'),
    'Sushi bar':t('Суши-бары','Sushi bars','Barras de sushi','Sushibars','Bars à sushis'),
    Steakhouse:t('Стейк-хаусы','Steakhouses','Asadores','Steakhäuser','Restaurants de grillades'),
    Bakery:t('Пекарни','Bakeries','Panaderías','Bäckereien','Boulangeries'),
    Deli:t('Деликатесы','Delis','Tiendas de delicatessen','Feinkost','Épiceries fines'),
    Izakaya:t('Идзакая','Izakayas','Izakayas','Izakayas','Izakayas')
  };
  const names=new Intl.Collator(lang,{sensitivity:'base'}),cityByKey=new Map(cities.map(c=>[c.key,c]));
  for(const {topic,items,keys} of buckets.values()){
    if(items.length<3||items.some(p=>!p.address||!p.checked||!p.sources?.length))continue;
    // Branches alone do not qualify. Check both name and address in a stable
    // reference language so the same editions exist in every locale.
    const distinct=field=>new Set(items.map(p=>identity(english[p.id][field])).filter(Boolean)).size;
    if(distinct('name')<3||distinct('address')<3)continue;
    const city=cityByKey.get(items[0].city);
    const path='city/'+city.key+'/'+slug(topic);
    const primary=items.find(p=>english[p.id].cuisine===topic)||items[0];
    const cuisine=overrides[topic]||primary.cuisine;
    let subject=cuisine;
    if(lang==='ru'&&/(?:ая|яя)$/u.test(cuisine))subject+=' кухня';
    if(lang==='en'&&(regions.has(topic)||styles.has(topic)||/(?:an|ish|ese|ic|French|Greek|Uzbek|Thai|Czech|Tatar|Kazakh|Tajik|Swiss|Azerbaijani|Emirati|Filipino|Israeli)$/i.test(topic)))subject+=' food';
    if(lang==='ru'&&topic==='Southern')subject='Кухня юга США';
    if(lang==='en'&&englishTitles[topic])subject=englishTitles[topic];
    if(lang==='en'&&/ contemporary$/i.test(topic))subject='Contemporary '+topic.split(' ')[0]+' food';
    if(lang==='de'&&/(?:isch|an|ch)$/i.test(cuisine)&&!cuisine.includes(' '))subject+=' essen';
    if(pluralTitles[topic])subject=pluralTitles[topic];
    const where=lang==='ru'&&city.key==='petersburg'?'в Санкт-Петербурге':city.in;
    const name=subject+' '+where;
    const value=keys.size===1?[...keys][0]:JSON.stringify([...keys].sort());
    const group={city:city.key,path,topic,cuisine,subject,name,items,value,pages:[]};
    byCity.get(city.key).push(group);
    byChoice.set(city.key+'/'+value,group);
    for(const p of items)byVenue.set(p.id,group);
    // A one- or two-result remainder belongs on the previous page.
    for(let start=0;start<items.length;){
      const slice=items.slice(start,items.length-start<=26?items.length:start+24);
      const n=group.pages.length+1,key=n===1?path:path+'/'+n;
      const title=name+(n>1?' · '+pageLabel+' '+n:'');
      const sorted=slice.slice().sort((a,b)=>a.priceLevel-b.priceLevel||(a.price||0)-(b.price||0));
      const low=sorted[0],high=sorted.reverse().find(p=>p.name!==low.name)||low;
      const join=t(' и ',' and ',' y ',' und ',' et ');
      const picks=low.name+join+high.name;
      const short=t('В подборке — ','The selection includes ','La selección incluye ','Mit dabei sind ','Parmi nos adresses, ')+picks+'.';
      const intro=format=>{
        const cost=p=>lang==='de'?format(p):format(p).toLocaleLowerCase(lang);
        if(low===high||cost(low)===cost(high)){
          return short+' '+t('В карточках — адреса, цены и советы по выбору блюд.',
            'Check addresses, prices and tips on what to order.',
            'Consulta direcciones, precios y sugerencias para pedir.',
            'Hier findest du Adressen, Preise und Tipps zur Speisekarte.',
            'Retrouvez les adresses, les prix et les conseils pour choisir un plat.');
        }
        const sample=p=>p.name+' ('+cost(p)+')';
        return t('Сравните цены в ','Compare local prices at ','Compara los precios de ','Vergleiche die Preise von ','Comparez les prix de ')+sample(low)+join+sample(high)+'.';
      };
      const page={path:key,title,intro,short,items:slice,group,start,n};
      pages.set(key,page);group.pages.push(page);
      start+=slice.length;
    }
  }
  for(const list of byCity.values())list.sort((a,b)=>b.items.length-a.items.length||names.compare(a.cuisine,b.cuisine));
  const choice=(city,value)=>value&&byChoice.get(city+'/'+value);
  return {pages,byCity,byVenue,choice,label,pageLabel,home};
});
