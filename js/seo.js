'use strict';
// This is the single source of metadata for the HTML generator and in-app navigation.
(function(factory){
  if(typeof module==='object'&&module.exports)module.exports=factory;
  else window.GTSeo=factory(window.GUIDE,window.PLACES,window.EDITORIAL,window.PHOTOS,window.GT_CLOUD?.base,
    window.GTLang||window.GTPrefs?.lang||window.GTEN===true,window.GTPaperLocalized||window.GTPaperEnglish,window.GTPaperLanguages,window.GTCuisines);
})(function createGuideSeo(guide,places,editorial,photos,cloudBase,language='ru',editions={},articleLangs={},cuisines){
  const venueInfo=typeof module==='object'&&module.exports?require('./venue-info.js'):window.GTVenueInfo;
  const cityIntro=typeof module==='object'&&module.exports?require('./city-intro.js'):window.GTCityIntro;
  const codes=['ru','en','es','de','fr'],lang=language===true?'en':codes.includes(language)?language:'ru';
  const foreign=lang!=='ru',locale={ru:'ru-RU',en:'en-GB',es:'es-ES',de:'de-DE',fr:'fr-FR'}[lang];
  const t=(ru,en,es,de,fr)=>lang==='en'?en:lang==='es'?es:lang==='de'?de:lang==='fr'?fr:ru;
  const origin='https://gastrotimes.site/';
  const brand=guide.title;
  const {cities,categories,selections}=guide;
  const {routes}=editorial;
  const cityByKey=new Map(cities.map(c=>[c.key,c]));
  const placeById=new Map(places.map(p=>[p.id,p]));
  const branches=new Set(),names=new Set();
  for(const p of places){
    const key=p.city+'/'+p.name;
    if(names.has(key))branches.add(key);
    names.add(key);
  }
  const routeById=new Map(routes.map(r=>[r.id,r]));
  const collections=new Map(selections.map(s=>[s.id,s]));
  const numbers=new Intl.NumberFormat(locale,{useGrouping:'always'});
  const number=n=>numbers.format(n);
  const tiers=t(['','Недорого','Средние цены','Выше среднего','Дорого'],['','Inexpensive','Moderate','Above average','Expensive'],
    ['','Económico','Precio medio','Por encima de la media','Caro'],
    ['','Günstig','Mittlere Preislage','Gehobene Preislage','Teuer'],
    ['','Bon marché','Prix moyens','Au-dessus de la moyenne','Cher']);
  const tier=p=>tiers[p.priceLevel]||'';
  function price(p){
    let label=tier(p);
    if(!p.price)return label;
    const [lo,hi]=p.priceBand||[p.price,0];
    const v=!lo?t('до ','up to ','hasta ','bis ','jusqu’à ')+number(hi):hi===-1?t('от ','from ','desde ','ab ','à partir de ')+number(lo):hi?number(lo)+'–'+number(hi):number(lo);
    const unit=({set:t('сет','set menu','menú','Menü','menu'),hour:t('за час','per hour','por hora','pro Stunde','par heure'),
      ticket:t('программа','ticket','entrada','Eintritt','entrée'),dish:t('блюдо','dish','plato','Gericht','plat')})[p.priceKind];
    return label+' · '+(unit?unit+' ':p.estimate?t('оценка ','estimate ','aprox. ','ca. ','env. '):hi?'':'≈ ')+v+' ₽';
  }
  const plural=(n,one,few,many)=>n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many;
  const count=n=>number(n)+' '+t(plural(n,'место','места','мест'),n===1?'place':'places',n===1?'local':'locales',n===1?'Lokal':'Lokale',n===1?'adresse':'adresses');
  const cityCount=number(cities.length)+' '+t(plural(cities.length,'городе','городах','городах'),cities.length===1?'city':'cities',
    cities.length===1?'ciudad':'ciudades',cities.length===1?'Stadt':'Städten',cities.length===1?'ville':'villes');
  const normalizePath=key=>String(key||'').replace(/^\/+|\/+$/g,'').replace(/^(?:ru|en|de|es|fr)(?:\/|$)/,'');
  const aliases=new Map(places.filter(p=>p.slug).map(p=>['place/'+p.slug,'place/'+p.id]));
  function pathFor(key,code=lang){
    const normalized=normalizePath(key);
    const slug=normalized.startsWith('place/')&&placeById.get(normalized.slice(6))?.slug;
    const path=slug?'place/'+slug:normalized;
    return '/'+(codes.includes(code)?code:lang)+'/'+(path?path+'/':'');
  }
  const url=(key,code=lang)=>origin+pathFor(key,code).slice(1);
  function languages(key){
    const path=normalizePath(key);
    const available=path.startsWith('paper/')?articleLangs[path.slice(6)]||codes:codes;
    const variants=Object.fromEntries(available.map(code=>[code,url(path,code)]));
    variants['x-default']=path?variants.en||variants.ru:origin;
    return variants;
  }
  const cityPath=c=>'city/'+c.key;
  const cityIn=c=>lang==='ru'&&c.key==='petersburg'?'в Санкт-Петербурге':c.in||t('в ','in ','en ','in ','à ')+c.name;
  function walk(r){
    const listed=r.days[0].map(id=>placeById.get(id));
    const light=r.pause||listed[r.lightFirst?0:1],meal=listed[r.lightFirst?listed.length-1:0];
    const sight={name:r.title,lat:r.via[0],lng:r.via[1]};
    const stops=r.lightFirst?[light,sight,meal]:[meal,sight,light];
    const metres=r.metres[0]+r.metres[1],distance=(metres/1000).toLocaleString(locale,{maximumFractionDigits:1})+t(' км',' km',' km',' km',' km');
    return {stops,distance,minutes:Math.round(metres/75),orders:[r.lightFirst?r.bite:r.meal,r.text,r.lightFirst?r.meal:r.bite]};
  }
  const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
  const trim=(text,limit=167)=>{
    const s=clean(text);
    if(s.length<=limit)return s;
    const cut=s.slice(0,limit-1);
    const stop=cut.lastIndexOf('. ');
    if(stop>=88)return cut.slice(0,stop+1);
    return cut.replace(/\s+\S*$/,'').replace(/[,.\s·—]+$/,'')+'…';
  };
  const website={'@type':'WebSite','@id':origin+'#site',name:brand,url:origin,inLanguage:codes};
  const aboutLanguages=languages('about');
  const categoryTitles={
    1:'Рестораны высокой кухни и дегустационные сеты',
    2:'Необычные рестораны и кафе',
    3:'Куда пойти на свидание или праздничный ужин',
    4:'Где позавтракать — кафе и рестораны',
    5:'Где вкусно и недорого поесть',
    6:'Кухни мира — рестораны и кафе',
    7:'Местная кухня — что попробовать в поездке',
    8:'Где выпить кофе и попробовать десерты',
    9:'Малоизвестные кафе и рестораны',
    10:'Рестораны с красивым видом или интерьером'
  };
  const enTitles=['','Fine dining and tasting menus','Unusual restaurants and cafés','Restaurants for a date or celebration','Where to go for breakfast','Where to eat on a budget','Restaurants by world cuisine','Local specialities to try on a trip','Coffee shops, bakeries and desserts','Hidden gems and neighbourhood restaurants','Restaurants with views and distinctive interiors'];
  const localTitles=t(categoryTitles,enTitles,
    ['','Alta cocina y menús degustación','Restaurantes y cafés originales','Restaurantes para una cita o una celebración','Dónde desayunar','Dónde comer bien y barato','Restaurantes de cocina internacional','Especialidades locales para probar en un viaje','Cafeterías, panaderías y pastelerías','Restaurantes de barrio poco conocidos','Restaurantes con vistas o con un interior especial'],
    ['','Spitzenküche und Degustationsmenüs','Außergewöhnliche Restaurants und Cafés','Restaurants für ein Date oder eine Feier','Cafés und Restaurants zum Frühstücken','Günstige Restaurants und Cafés','Restaurants mit internationaler Küche','Regionale Spezialitäten für unterwegs','Cafés, Bäckereien und Desserts','Geheimtipps und kleine Restaurants im Viertel','Restaurants mit Aussicht oder besonderer Einrichtung'],
    ['','Cuisine gastronomique et menus dégustation','Restaurants et cafés insolites','Restaurants pour un dîner en amoureux ou une fête','Où prendre le petit déjeuner','Où bien manger pour un petit budget','Restaurants et cuisines du monde','Spécialités locales à goûter en voyage','Cafés, boulangeries et pâtisseries','Bonnes adresses de quartier peu connues','Restaurants avec vue ou cadre original']);
  function venueSummary(p,c,cost){
    if(p.searchDescription)return clean(p.searchDescription);
    const address=clean(p.address).replace(/[.]+$/,'');
    const intro=p.name+(address.toLowerCase().includes(c.name.toLowerCase())?'':(' '+cityIn(c)))+', '+address+'.';
    const dish=clean(p.menuTip?p.reason:p.dish).replace(/[.]+$/,'');
    const order=(p.cat===4?t('Что выбрать на завтрак? ','What to order for breakfast? ','¿Qué desayunar? ','Was gibt es zum Frühstück? ','Que choisir au petit déjeuner ? '):
      t('Что попробовать? ','What to order? ','¿Qué pedir? ','Unsere Empfehlung – ','Que commander ? '))+dish+'.';
    const costNote=cost?cost+'.':'';
    const short=p.name+' '+cityIn(c)+'.';
    const versions=[[intro,order,costNote],[intro,order],[short,order,costNote],[short,order]];
    const choices=versions.map(row=>row.filter(Boolean).join(' '));
    return choices.find(s=>s.length<=174)||trim(choices.at(-1),178);
  }
  const paperRoute=/^paper\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const paper=typeof module==='object'&&module.exports?require('./paper.js').forLanguage(lang):
    typeof Paper!=='undefined'?Paper:null;
  const isPost=key=>paperRoute.test(normalizePath(key));
  const asISO=stamp=>stamp&&Number.isFinite(Date.parse(stamp))?new Date(stamp).toISOString():'';
  const shortDate=stamp=>new Date(stamp).toLocaleDateString(locale,{year:'numeric',month:'long',day:'numeric',timeZone:'Europe/Moscow'});
  const postMedia=post=>{
    if(!Array.isArray(post.media)||!/^https:\/\/[a-z0-9.-]+$/i.test(cloudBase))return [];
    return post.media.filter(m=>m&&(m.type==='image'?/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(m.key):
      m.type==='video'&&/^[a-f0-9]{32}\.(mp4|webm)$/.test(m.key))).map(m=>{
        const photo=m.type==='image'?paper?.parsePhoto?.(m.caption,post.title):null;
        return {
          type:m.type,url:cloudBase+'/storage/v1/object/public/paper-media/'+m.key,
          photo,caption:photo?.caption??clean(m.caption),mime:m.type==='video'?'video/'+m.key.split('.').pop():''
        };
      });
  };
  function article(post,urlHere){
    const published=asISO(post.created);
    if(!published)return null;
    const changed=asISO(post.changed);
    const modified=changed&&changed>published?changed:published;
    const date=shortDate(published);
    const media=postMedia(post);
    const photos=media.filter(m=>m.type==='image');
    const video=media.find(m=>m.type==='video');
    const raw=String(post.body||'');
    const {text,links}=paper?.splitBody?.(raw,places,routes,categories)||{text:raw,links:[]};
    const body=text.trim();
    const heading=clean(post.title);
    const label=video?t('Видео','Video','Vídeo','Video','Vidéo'):photos.length?t('Фотографии','Photos','Fotos','Fotos','Photos'):t('Заметка','Story','Artículo','Beitrag','Article');
    const paragraphs=body.split(/\n+/).map(clean).filter(Boolean);
    if(heading&&paragraphs.length>1&&paragraphs[0]===heading)paragraphs.shift();
    const summary=paragraphs.join(' ')||media.map(m=>m.caption).filter(Boolean).join(' · ');
    const firstSentence=summary.match(/^(.{12,72}?[.!?…])(?:\s|$)/u)?.[1];
    const name=heading||firstSentence?.replace(/\.$/,'')||trim(summary,82)||label+t(' от ',' from ',' del ',' vom ',' du ')+date;
    const description=trim(summary&&summary!==heading&&summary.length>=65?summary:
      [summary||heading,label+t(' в газете ',' in ',' en ',' in ',' dans ')+brand+t(' за ',' on ',' del ',' vom ',' du ')+date+'.'].filter(Boolean).join(' · '));
    const image=photos[0]?.url||origin+'assets/brand/app-512.png';
    const alt=photos[0]?.photo?.alt||photos[0]?.caption||name;
    const entity={
      '@type':'Article','@id':urlHere+'#article',url:urlHere,mainEntityOfPage:{'@id':urlHere+'#page'},
      headline:name,description,articleSection:t('Газета','Journal','Revista','Magazin','Journal'),inLanguage:lang,
      datePublished:published,dateModified:modified,
      author:{'@type':'Organization',name:brand,url:url('paper')},
      publisher:{'@type':'Organization',name:brand,url:origin,logo:{'@type':'ImageObject',url:origin+'assets/brand/app-512.png'}}
    };
    if(body)entity.articleBody=body;
    if(photos.length)entity.image=photos.map(m=>m.url);
    if(video)entity.video={'@type':'VideoObject',name:video.caption||name,description,contentUrl:video.url,
      encodingFormat:video.mime,uploadDate:published};
    return {name,title:trim(name,72),description,entity,image,alt,media,video,published,modified,date,links};
  }
  function inCollection(id){
    if(editorial.selections[id])return editorial.selections[id].map(k=>placeById.get(k)).filter(Boolean);
    return places.filter(p=>({value:p.priceLevel===1,unexpected:p.cat===2,evening:p.cat===3||p.cat===10})[id]);
  }
  function forPath(rawPath,post){
    const path=aliases.get(normalizePath(rawPath))||normalizePath(rawPath);
    const [kind,key,extra]=path.split('/');
    const listing=kind==='city'&&extra?cuisines?.pages.get(path):null;
    if(extra!==undefined&&!listing)return null;
    const urlHere=url(path);
    let name,title,description,entity,story;
    let type='WebPage',image='assets/cafe.webp',alt=t('Летнее кафе в гиде ','A street café in ','Terraza de un café en ','Straßencafé bei ','Terrasse de café dans ')+brand;
    const crumbs=[['',t('Главная','Home','Inicio','Startseite','Accueil')]];
    const cityCrumb=city=>crumbs.push([cityPath(city),city.name]);
    const art=(c)=>{image='assets/'+c.art+'.webp';alt=t('Городской набросок · ','City sketch · ','Boceto urbano · ','Stadtskizze · ','Croquis de la ville · ')+c.name};
    const edition=post&&editions?.[post.id];
    const translated=!!edition&&edition.changed===post.changed&&edition.captions?.length===post.media?.length;
    if(!path){
      name=t('Ресторанный гид','Restaurant guide','Guía de restaurantes','Restaurantführer','Guide des restaurants');
      title=brand+t(' — ресторанный гид по '+number(cities.length)+' '+plural(cities.length,'городу','городам','городам'),' — a restaurant guide to '+cityCount,
        ' — guía de restaurantes en '+cityCount,' — Restauranttipps in '+cityCount,' — guide des restaurants dans '+cityCount);
      description=t(`Где поесть и что заказать? В гиде «Гастротаймс» ${count(places.length)} в ${cityCount}. Сравните цены, выберите кафе для завтрака или прогулку на выходные.`,
        `Explore ${count(places.length)} to eat in ${cityCount} with Gastro Times. Find a local breakfast, compare prices and follow a food walk from lunch to dessert.`,
        `Descubre ${count(places.length)} en ${cityCount} con Gastro Times. Compara precios, elige dónde desayunar y sigue una ruta gastronómica por la ciudad.`,
        `Entdecke ${count(places.length)} in ${cityCount} mit Gastro Times. Finde ein Frühstückscafé, vergleiche Preise und plane einen kulinarischen Spaziergang.`,
        `Découvrez ${count(places.length)} dans ${cityCount} avec Gastro Times. Comparez les prix, choisissez un café pour le matin et partez en balade gourmande.`);
    }else if(path==='catalog'){
      type='CollectionPage';
      name=t('Все места','All places','Todos los locales','Alle Lokale','Toutes les adresses');
      title=t('Каталог ресторанов, кафе и пекарен','Restaurants, cafés and bakeries by city','Restaurantes, cafeterías y panaderías por ciudad','Restaurants, Cafés und Bäckereien nach Stadt','Restaurants, cafés et boulangeries par ville');
      description=t(`${count(places.length)} в ${cityCount} с адресами и картой. Найдите заведение по названию, типу кухни, бюджету или поводу.`,
        `Search ${count(places.length)} in ${cityCount} by name, cuisine, dish, budget or occasion. See addresses, prices and recommendations from the guide.`,
        `Busca entre ${count(places.length)} en ${cityCount} por nombre, cocina, plato, presupuesto u ocasión. Consulta direcciones, precios y recomendaciones.`,
        `Durchsuche ${count(places.length)} in ${cityCount} nach Name, Küche, Gericht, Budget oder Anlass. Mit Adressen, Preisen und Tipps zur Speisekarte.`,
        `Trouvez votre table parmi ${count(places.length)} dans ${cityCount}. Cherchez par nom, cuisine, spécialité, budget ou occasion et comparez les prix.`);
    }else if(path==='map'){
      type='CollectionPage';
      name=t('Карта заведений','Restaurant map','Mapa de restaurantes','Restaurantkarte','Carte des restaurants');
      title=t('Карта ресторанов и кафе в ','Map of restaurants and cafés in ','Mapa de restaurantes y cafés en ',
        'Karte mit Restaurants und Cafés in ','Carte des restaurants et cafés dans ')+cityCount;
      description=t('Найдите рестораны и кафе на карте мира. Приблизьте страну или город, выберите кухню и цены, посмотрите адреса и блюда рядом с вами.',
        'Explore restaurants and cafés on the world map. Zoom in on a country or city, filter by cuisine and price, and find places to eat near you.',
        'Explora restaurantes y cafeterías en el mapa mundial. Elige un país o una ciudad y filtra por precio y tipo de cocina para comer cerca de ti.',
        'Entdecke Restaurants und Cafés auf der Weltkarte. Wähle ein Land oder eine Stadt und filtere nach Küche und Preis, um Lokale in der Nähe zu finden.',
        'Explorez les restaurants et cafés sur la carte du monde. Choisissez un pays ou une ville, puis filtrez par cuisine et par prix pour trouver une table à proximité.');
    }else if(path==='routes'){
      type='CollectionPage';
      name=t('Гастрономические маршруты','Food walks','Paseos gastronómicos','Kulinarische Spaziergänge','Balades gourmandes');
      title=(lang==='es'?'Rutas gastronómicas':name)+t(' в ',' in ',' en ',' in ',' dans ')+cityCount;
      description=t('Выберите город и пройдите от одного заведения до другого через интересное место. В каждом маршруте есть расстояние, время пешком и подсказки, что заказать.',
        'Choose a city and walk between two food stops with a landmark on the way. See the distance, walking time and what to order at each stop.',
        'Elige una ciudad y camina entre dos paradas para comer con un lugar de interés en el camino. Consulta la distancia, el tiempo a pie y qué pedir.',
        'Wähle eine Stadt und spaziere von einem Lokal zum nächsten. Jede Route zeigt eine Sehenswürdigkeit, die Entfernung, die Gehzeit und Tipps zur Speisekarte.',
        'Choisissez une ville et reliez deux bonnes adresses en passant par un site à découvrir. Consultez la distance, le temps de marche et les plats à goûter.');
    }else if(listing){
      type='CollectionPage';
      const {items,group,n}=listing;
      name=title=listing.title;
      description=listing.title+'. '+listing.intro(price);
      if(description.length>167)description=listing.title+'. '+listing.short;
      cityCrumb(cityByKey.get(key));
      if(n>1)crumbs.push([group.path,group.subject]);
      image='assets/venues/'+items[0].id+'.webp';alt=items[0].name+' · '+group.name;
      entity={'@type':'ItemList','@id':urlHere+'#places',numberOfItems:items.length,
        itemListElement:items.map((p,i)=>({'@type':'ListItem',position:i+1,url:url('place/'+p.id)}))};
    }else if(kind==='city'&&cityByKey.has(key)){
      type='CollectionPage';
      const c=cityByKey.get(key);
      name=c.name;
      title=t(`Где поесть ${cityIn(c)} — рестораны и кафе`,`Where to eat ${cityIn(c)} — restaurants and cafés`,
        `Dónde comer ${cityIn(c)} — restaurantes y cafeterías`,`Essen gehen ${cityIn(c)} — Restaurants und Cafés`,`Où manger ${cityIn(c)} — restaurants et cafés`);
      const list=places.filter(p=>p.city===key),{picks,special}=cityIntro.select(c,list,lang);
      description=special?.text||count(list.length)+t(' ',' to eat ',' para comer ',' ',' ')+cityIn(c)+'. '+c.text;
      if(picks.length)entity={'@type':'ItemList','@id':urlHere+'#recommendations',numberOfItems:picks.length,
        itemListElement:picks.map((p,i)=>({'@type':'ListItem',position:i+1,name:p.name,url:url('place/'+p.id)}))};
      art(c);
    }else if(kind==='place'&&placeById.has(key)){
      const p=placeById.get(key), c=cityByKey.get(p.city);
      const cost=price(p);
      name=p.name;
      const topic=clean(p.cuisine);
      const tail=p.price&&!p.priceKind?t('адрес и чек','dishes and cost','dirección y precio medio','Adresse und Preise','adresse et prix moyens'):
        t('что заказать и цены','what to order and prices','qué pedir y precios','Empfehlungen und Preise','plats à goûter et prix');
      title=p.name+', '+(branches.has(p.city+'/'+p.name)?p.address+', ':'')+c.name;
      const compact=t('цены','prices','precios','Preise','prix');
      // Keep venue names and branch addresses intact. Shorten the generic tail first.
      const visit=venueInfo.get(p),options=[];
      if(visit?.menu)options.push(t('меню','menu','carta','Speisekarte','carte'));
      if(visit?.hours)options.push(t('часы работы','hours','horarios','Öffnungszeiten','horaires'));
      if(visit?.booking||visit?.phone)options.push(t('бронь','reservations','reservas','Reservierung','réservation'));
      const practical=options.length?new Intl.ListFormat(lang,{type:'conjunction'}).format(options):'';
      const suffix=[practical,options[0],tail,compact].filter(Boolean).find(s=>title.length+s.length+brand.length+6<=70);
      if(suffix)title+=' — '+suffix;
      description=venueSummary(p,c,cost);
      cityCrumb(c);
      const photo=photos?.[key]?.[0];
      image=photo?.file||'assets/venues/'+key+'.webp';
      alt=(photo?.kind||t('Карандашный рисунок','Pencil sketch','Dibujo a lápiz','Bleistiftzeichnung','Dessin au crayon'))+' · '+p.name;
      entity={'@type':'FoodEstablishment',name:p.name,url:urlHere,
        image:origin+image,description:p.review||p.reason,
        address:{'@type':'PostalAddress',streetAddress:p.address,addressLocality:c.name,addressCountry:c.country},
        ...(p.mapUrl?{hasMap:p.mapUrl}:{}),
        ...(p.priceLevel?{priceRange:'$'.repeat(p.priceLevel)}:{}),
        ...(/^\+[1-9]\d{6,14}$/.test(p.phone)?{telephone:p.phone}:{}),
        ...(topic?{servesCuisine:topic}:{}),
        ...venueInfo.schema(p),
        ...(Number.isFinite(p.lat)&&Number.isFinite(p.lng)?{geo:{'@type':'GeoCoordinates',latitude:p.lat,longitude:p.lng}}:{})};
    }else if(kind==='category'&&/^[1-9]\d*$/.test(key)&&categories[key]){
      type='CollectionPage';
      name=categories[key];
      const list=places.filter(p=>p.cat===Number(key));
      title=localTitles[key]||name;
      description=count(list.length)+t(' в подборке. ',' in this collection. ',' en esta selección. ',' in dieser Auswahl. ',' dans cette sélection. ')+(guide.categoryIntro?.[key]||name+' · '+brand+'.');
      crumbs.push(['catalog',t('Все места','All places','Todos los locales','Alle Lokale','Toutes les adresses')]);
      if(list[0]){image='assets/venues/'+list[0].id+'.webp';alt=t('Карандашный рисунок · ','Pencil sketch · ','Dibujo a lápiz · ','Bleistiftzeichnung · ','Dessin au crayon · ')+list[0].name}
    }else if(path==='collections'){
      type='CollectionPage';name=t('Подборки редакции','Editors’ collections','Selecciones de la redacción','Auswahl der Redaktion','Sélections de la rédaction');
      title=t('Где поесть — подборки редакции','Where to eat — editors’ collections','Dónde comer — selecciones de la redacción','Wo essen? Empfehlungen der Redaktion','Où manger — sélections de la rédaction');
      description=t('Куда заглянуть во время поездки, где попробовать необычные блюда и как выбрать место для особенного вечера. Идеи для прогулок в '+cityCount+'.',
        'Find a restaurant worth a detour, a local favourite for a quiet evening or an unusual dish. Browse the editors’ picks across '+cityCount+'.',
        'Desde un restaurante que merece un desvío hasta un café de barrio para una tarde tranquila. Descubre nuestra selección en '+cityCount+'.',
        'Vom Restaurant, für das sich ein Umweg lohnt, bis zum kleinen Lieblingscafé im Viertel. Entdecke die Empfehlungen der Redaktion in '+cityCount+'.',
        'Une table qui vaut le détour, un café de quartier au calme ou une spécialité inattendue. Découvrez nos coups de cœur dans '+cityCount+'.');
    }else if(kind==='collection'&&collections.has(key)){
      type='CollectionPage';
      const s=collections.get(key);
      name=s.title;
      title=foreign?s.title:({editors:'Выбор редакции — где поесть в поездке',travel:'Рестораны и кафе, ради которых стоит путешествовать'})[key]||s.title;
      description=s.text+t(' В подборке ',' Explore ',' Explora ',' Entdecke ',' Découvrez ')+count(inCollection(key).length)+t(' с адресами, фотографиями и заметками о блюдах.',' with addresses, photos and tasting notes.',' con direcciones, fotos y platos recomendados.',' mit Adressen, Fotos und Tipps zur Speisekarte.',' avec photos, itinéraires et conseils pour commander.');
      crumbs.push(['collections',t('Подборки редакции','Editors’ collections','Selecciones de la redacción','Auswahl der Redaktion','Sélections de la rédaction')]);
      image='assets/'+s.art+'.webp';alt=s.title;
    }else if(kind==='routes'&&cityByKey.has(key)){
      type='CollectionPage';
      const c=cityByKey.get(key);
      name=t('Гастрономические маршруты ','Food walks ','Rutas gastronómicas ','Kulinarische Spaziergänge ','Balades gourmandes ')+cityIn(c);
      title=name;
      const trips=routes.filter(r=>r.city===key);
      const landmarks=trips.map(r=>r.title).join(', ');
      description=t(`Прогулки ${cityIn(c)} с остановками на обед, кофе и десерт. На пути — ${landmarks}. Карты, расстояния и время пешком.`,
        `Food walks ${cityIn(c)} with stops for lunch, coffee and dessert. Discover ${landmarks}. Maps, distances and walking times.`,
        `Rutas gastronómicas ${cityIn(c)} con paradas para comer, tomar café y probar un postre. Descubre ${landmarks}. Mapas, distancias y tiempos a pie.`,
        `Kulinarische Spaziergänge ${cityIn(c)} mit Pausen für Mittagessen, Kaffee und Kuchen. Unterwegs siehst du ${landmarks}. Mit Karten, Entfernungen und Gehzeiten.`,
        `Balades gourmandes ${cityIn(c)} avec des pauses pour le déjeuner, le café et le dessert. Découvrez ${landmarks}. Cartes, distances et temps de marche.`);
      crumbs.push(['routes',t('Маршруты','Routes','Rutas','Routen','Itinéraires')]);art(c);
    }else if(kind==='route'&&routeById.has(key)){
      const r=routeById.get(key),c=cityByKey.get(r.city),plan=walk(r);
      name=r.title;
      title=r.title+t(' — пеший маршрут ',' — food walk ',' — ruta gastronómica ',' — kulinarischer Spaziergang ',' — balade gourmande ')+cityIn(c);
      if(title.length+brand.length+3>70){
        const label=t('Маршрут','Walk','Ruta','Route','Balade');
        title=label+' · '+r.title+', '+c.name;
      }
      description=t(`${c.name} · ${r.title}. От «${plan.stops[0].name}» до «${plan.stops[2].name}» пешком ${plan.distance}, около ${plan.minutes} мин. ${r.text}`,
        `${r.title}, ${c.name}. Walk ${plan.distance} from ${plan.stops[0].name} to ${plan.stops[2].name} in about ${plan.minutes} minutes. ${r.text}`,
        `${r.title}, ${c.name}. Camina ${plan.distance} desde ${plan.stops[0].name} hasta ${plan.stops[2].name} en unos ${plan.minutes} minutos. ${r.text}`,
        `${r.title}, ${c.name}. Von ${plan.stops[0].name} bis ${plan.stops[2].name} sind es ${plan.distance}, etwa ${plan.minutes} Minuten zu Fuß. ${r.text}`,
        `${r.title}, ${c.name}. De ${plan.stops[0].name} à ${plan.stops[2].name}, comptez environ ${plan.minutes} minutes à pied pour ${plan.distance}. ${r.text}`);
      crumbs.push(['routes',t('Маршруты','Routes','Rutas','Routen','Itinéraires')],['routes/'+c.key,c.name]);art(c);
      entity={'@type':'ItemList','@id':urlHere+'#stops',name:r.title,numberOfItems:plan.stops.length,
        itemListElement:plan.stops.map((p,i)=>({'@type':'ListItem',position:i+1,name:p.name,
          ...(p.id?{url:url('place/'+p.id)}:{item:{'@type':'Place',name:p.name,geo:{'@type':'GeoCoordinates',latitude:p.lat,longitude:p.lng}}})}))};
    }else if(path==='paper'){
      type='CollectionPage';name=t('Газета','Journal','Revista','Magazin','Journal');
      title=t('Газета — рестораны, местная кухня и рецепты','Food journal — restaurants, local dishes and recipes',
        'Revista gastronómica — restaurantes y recetas','Genussmagazin — Restaurants und Rezepte','Journal gourmand — restaurants et recettes');
      description=t('Читайте газету Gastro Times. Где позавтракать в поездке, какие блюда попробовать в ресторанах и что приготовить дома. Фотографии и советы редакции.',
        'Read the Gastro Times Journal for breakfast spots, local dishes to order and recipes to try at home. See photos and tips from our editors.',
        'Lee la revista de Gastro Times. Descubre dónde desayunar, qué platos locales pedir y qué cocinar en casa con las fotos y los consejos de la redacción.',
        'Im Magazin von Gastro Times findest du Frühstückscafés, regionale Spezialitäten und Rezepte zum Nachkochen. Mit Fotos und Tipps aus der Redaktion.',
        'Dans le journal de Gastro Times, découvrez où prendre le petit déjeuner, quelles spécialités goûter et quoi cuisiner chez vous. Photos et conseils de la rédaction.');
      image='assets/brand/app-512.png';alt=t('Газета Gastro Times','Gastro Times Journal','Revista Gastro Times','Gastro Times Magazin','Journal Gastro Times');
    }else if(isPost(path)&&post?.id===key){
      if(foreign&&!translated)return null;
      story=article(foreign?paper.localized(post,editions,places,routes,categories):post,urlHere);
      if(!story)return null;
      ({name,title,description,entity,image,alt}=story);
      crumbs.push(['paper',t('Газета','Journal','Revista','Magazin','Journal')]);
    }else if(path==='about'){
      type='AboutPage';name=t('О гиде','About the guide','Sobre la guía','Über den Guide','À propos du guide');
      title=t('О гиде «Гастротаймс» — как мы выбираем заведения','About the guide — how we choose restaurants','Sobre la guía — cómo elegimos los restaurantes','Über den Guide — wie wir Restaurants auswählen','Le guide — comment nous choisissons les restaurants');
      description=t('Как редакция Gastro Times подбирает места, проверяет адреса и оценивает цены. Источники, гастрономический паспорт и поиск заведений поблизости.',
        'How Gastro Times selects restaurants, checks addresses and compares prices. Learn how to find places nearby and record visits in your food passport.',
        'Cómo selecciona Gastro Times los restaurantes, verifica las direcciones y compara los precios. Busca locales cercanos y registra tus visitas en el pasaporte.',
        'So wählt Gastro Times Restaurants aus, prüft Adressen und vergleicht Preise. Finde Lokale in der Nähe und halte Besuche im kulinarischen Reisepass fest.',
        'Comment Gastro Times choisit ses adresses et compare les prix. Repérez les restaurants à proximité et notez vos visites dans votre passeport gourmand.');
    }else if(path==='install'){
      name=t('Гид на телефоне','Get the guide','La guía en tu móvil','Der Guide fürs Smartphone','Le guide sur mobile');
      title=t('Приложение для Android и установка на iPhone','Gastro Times for Android and iPhone','Gastro Times para Android y iPhone','Gastro Times für Android und iPhone','Gastro Times pour Android et iPhone');
      description=t('Скачайте APK Gastro Times для Android или добавьте гид на экран «Домой» на iPhone. Каталог заведений и описания доступны без интернета.',
        'Download the Gastro Times APK for Android or add the guide to your iPhone Home Screen. Browse restaurant listings and food walks offline.',
        'Descarga la aplicación de Gastro Times en formato APK para Android o añade la guía a la pantalla de inicio del iPhone. Consulta el catálogo sin conexión.',
        'Lade die Gastro Times APK für Android herunter oder füge den Guide auf dem iPhone zum Home-Bildschirm hinzu. Der Restaurantkatalog ist auch offline verfügbar.',
        'Téléchargez le fichier APK de Gastro Times pour Android ou ajoutez le guide à l’écran d’accueil de votre iPhone. Consultez le catalogue hors connexion.');
      image='assets/brand/app-512.png';alt=t('Значок приложения Gastro Times','Gastro Times app icon','Icono de la aplicación Gastro Times','App-Symbol von Gastro Times','Icône de l’application Gastro Times');
    }else return null;

    if(path)crumbs.push([path,name]);
    description=kind==='place'?clean(description):trim(description);
    title=clean(title);
    if(path&&!title.toLowerCase().includes(brand.toLowerCase())&&title.length+brand.length+3<=70)title+=' | '+brand;
    const imageURL=story?image:origin+image;
    // On venue pages the FoodEstablishment entity already carries the image and review.
    // The restaurant is embedded in mainEntity. Only referenced nodes need a separate graph ID.
    const page={'@type':type,...(kind==='place'?{}:{'@id':urlHere+'#page'}),name:title,url:urlHere,
      inLanguage:lang,isPartOf:{'@id':website['@id']},...(kind==='place'?{}:{description,image:imageURL})};
    const graph=[website,page];
    if(!path){
      const publisher={'@type':'Organization','@id':origin+'#publisher',name:brand,url:origin,
        alternateName:['GastroTimes','Гастротаймс','Гастро Таймс'],logo:origin+'assets/brand/app-512.png',
        description:t('Редакция гастрономического гида по ресторанам, кафе и пекарням.','The editorial team behind the Gastro Times restaurant guide.',
          'Redacción de la guía gastronómica Gastro Times.','Redaktion des Restaurantführers Gastro Times.','Rédaction du guide des restaurants Gastro Times.')};
      graph[0]={...website,alternateName:publisher.alternateName,publisher:{'@id':publisher['@id']}};
      graph.push(publisher);
    }
    if(path){
      page.breadcrumb={'@type':'BreadcrumbList',
        itemListElement:crumbs.map(([k,label],i)=>({'@type':'ListItem',position:i+1,name:label,...(i+1<crumbs.length?{item:url(k)}:{})}))};
    }
    if(entity&&kind==='place')page.mainEntity=entity;
    else if(entity){page.mainEntity={'@id':entity['@id']};graph.push(entity)}
    return {path,lang,alternates:!story||translated||articleLangs[post.id]?languages(path):null,name,title,description,url:urlHere,image:imageURL,alt,crumbs,story,
      schema:{'@context':'https://schema.org','@graph':graph}};
  }
  function tags(meta,indexable=true){
    const story=meta.story;
    return {
      description:meta.description,
      robots:indexable?'index,follow,max-image-preview:large':'noindex,follow',
      'og:title':meta.title,'og:description':meta.description,'og:url':meta.url,
      'og:type':story?'article':'website','og:locale':locale.replace('-','_'),'og:site_name':brand,

      'og:image':meta.image,'og:image:alt':meta.alt,
      ...(story?{author:brand,'article:published_time':story.published,'article:modified_time':story.modified,
          'article:author':url('paper'),'article:section':t('Газета','Journal','Revista','Magazin','Journal')}:{}),
      ...(story?.video?{'og:video':story.video.url,'og:video:secure_url':story.video.url,'og:video:type':story.video.mime}:{}),
      // Social previews share the Open Graph title, description, image and alt text.
      'twitter:card':'summary_large_image'
    };
  }
  const attrFor=key=>/^(?:og|article):/.test(key)?'property':'name';
  const isVariant=params=>Array.from(params.keys()).some(k=>!/^(page|utm_[a-z0-9_]+|gclid|yclid|ysclid|fbclid|igshid)$/i.test(k));
  let activePath='',activeVariant=false;
  function update(route,params=new URLSearchParams(location.search)){
    if(location.protocol!=='https:'&&location.protocol!=='http:')return;
    activePath=normalizePath(route);
    activeVariant=isVariant(params);
    if(isPost(activePath)){
      // Keep the published article while a fresh copy is loading, including on slow connections.
      if(document.head.querySelector('link[rel="canonical"]')?.href===url(activePath)&&document.getElementById('gt-seo-json')){
        document.title=document.head.querySelector('meta[property="og:title"]')?.content||document.title;
        const robots=document.head.querySelector('meta[name="robots"]');
        if(robots)robots.content=tags({},!activeVariant).robots;
        return;
      }
      document.title=t('Публикация газеты | ','Journal story | ','Artículo | ','Magazinbeitrag | ','Article | ')+brand;
    }
    apply(forPath(activePath),activeVariant);
  }
  function paperPost(post){
    const meta=post?forPath('paper/'+post.id,post):null;
    if(typeof document==='undefined')return meta;
    if(!isPost(activePath)||(post&&'paper/'+post.id!==activePath))return;
    if(!post)document.title=t('Публикация недоступна | ','Story unavailable | ','Artículo no disponible | ','Beitrag nicht verfügbar | ','Article indisponible | ')+brand;
    apply(meta,activeVariant);
  }
  function apply(meta,variants){
    for(const node of document.querySelectorAll('head link[rel="alternate"][hreflang]'))node.remove();
    if(meta?.alternates)for(const [lang,href] of Object.entries(meta.alternates)){
      const node=document.createElement('link');
      node.rel='alternate';node.hreflang=lang;node.href=href;document.head.append(node);
    }
    const canonical=document.head.querySelector('link[rel="canonical"]');
    const json=document.getElementById('gt-seo-json');
    if(meta){
      document.title=meta.title;
      const link=canonical||document.createElement('link');
      link.rel='canonical';link.href=meta.url;if(!canonical)document.head.append(link);
      const data=json||document.createElement('script');
      data.type='application/ld+json';data.id='gt-seo-json';
      data.textContent=JSON.stringify(meta.schema).replace(/</g,'\\u003c');
      if(!json)document.head.append(data);
    }else{
      canonical?.remove();json?.remove();
    }
    const fields=meta?tags(meta,!variants):{robots:'noindex,follow',description:t('Гастрономический гид ','Restaurant guide ','Guía de restaurantes ','Restaurantführer ','Guide des restaurants ')+brand};
    for(const el of document.head.querySelectorAll('meta[property^="article:"],meta[property^="og:video"],meta[name="author"]'))el.remove();
    for(const key of new Set([...Object.keys(tags({alternates:true})),...Object.keys(fields)])){
      const attr=attrFor(key);
      const previous=document.head.querySelector('meta['+attr+'="'+key+'"]');
      if(!(key in fields)){previous?.remove();continue}
      const el=previous||document.createElement('meta');
      el.setAttribute(attr,key);el.content=fields[key];
      if(!previous)document.head.append(el);
    }
  }
  return {forPath,tags,attrFor,update,paperPost,isPost,normalizePath,pathFor,url,price,count,cityCount,inCollection,aboutLanguages,walk,languages,lang};
});
