'use strict';
// Build public, crawlable pages from the same catalog and template as the SPA.
// node tools/seo.cjs --out path/to/public  (assets, CSS and JS copied separately).
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const createGuideSeo=require('../js/seo.js');
const venueInfo=require('../js/venue-info.js');
const cityIntro=require('../js/city-intro.js');
const createCuisines=require('../js/cuisines.js');
const {routeCount}=require('../js/ui.js');
const locales=['ru','en','es','de','fr'];
const nativeNames={ru:'Русский',en:'English',es:'Español',de:'Deutsch',fr:'Français'};
const origin='https://gastrotimes.site/';
const {englishGuide}=require('./english.cjs');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const data=f=>JSON.parse(read('js/'+f+'.js').replace(/^\s*window\.[A-Z]+\s*=\s*/,'').replace(/;\s*$/,''));
const emptyLayout='<header></header>\n<main class="wrap"></main>\n<footer></footer>';
function stripGenerated(html){
  return html.replace(/<!--gt-seo-head-->[\s\S]*?<!--\/gt-seo-head-->/g,'<title>Gastro Times</title>')
    .replace(/<!--gt-seo-body-->[\s\S]*?<!--\/gt-seo-body-->/g,()=>emptyLayout);
}
const escape=s=>String(s??'').replace(/[<>"'&]/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const safeJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c');
function loadPaper(){
  const file=process.env.GT_PAPER_FILE;
  if(!file)return [];
  assert(fs.existsSync(file),'Newspaper snapshot requested but missing');
  const entries=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  assert(Array.isArray(entries),'GT_PAPER_FILE must contain a JSON array');
  return entries.filter(p=>p&&!p.deleted&&!p.deleted_at&&!p.hidden)
    .sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)||String(b.id).localeCompare(String(a.id)));
}
function publishedPaper(){
  const news=loadPaper(),translations={},editions={};
  require('node:vm').runInNewContext(read('js/paper-en.js'),{window:translations});
  for(const post of news){
    const edition=post.edition||translations.GTPaperEnglish?.[post.id];
    if(edition&&edition.changed===post.changed&&edition.captions?.length===post.media?.length){
      assert(edition.title&&Array.isArray(edition.paragraphs),'Incomplete translation '+post.id);
      editions[post.id]=edition;
    }
  }
  // Never publish stale translations or a future edition prior to its public release.
  const localized={en:editions},articleLangs={};
  for(const lang of locales.slice(2)){
    const candidates=require('./paper-translations.cjs')(lang,news,editions);
    localized[lang]={};
    for(const post of news){
      const edition=candidates[post.id];
      if(!edition||edition.changed!==post.changed)continue;
      const {title,changed,paragraphs,captions}=edition;
      assert(title?.trim()&&Array.isArray(paragraphs)&&Array.isArray(captions)&&captions.length===post.media?.length,
        'Incomplete '+lang+' translation '+post.id);
      localized[lang][post.id]={title,changed,paragraphs,captions};
    }
  }
  // Bind editorial snippets to the same public revision as the article.
  const curated=require('./paper-search.json'),search={};
  for(const {id,changed} of news){
    articleLangs[id]=locales.filter(l=>l==='ru'||localized[l][id]);
    const entry=curated[id];
    if(!entry||entry.changed!==changed)continue;
    search[id]={changed};
    for(const lang of articleLangs[id]){
      if(!entry[lang])continue;
      const {title,description}=entry[lang];
      assert(typeof title==='string'&&title.trim()&&title.length<=70&&
        typeof description==='string'&&description.trim()&&description.length<=167&&
        !/…$/.test(description),'Invalid Journal snippet for '+lang+' '+id);
      search[id][lang]={title,description};
    }
  }
  const client="'use strict';\n(()=>{const editions="+safeJSON(localized)+";\n"+
    "window.GTPaperEnglish=editions.en;\n"+
    "window.GTPaperLanguages="+safeJSON(articleLangs)+";\n"+
    "window.GTPaperLocalized=editions[window.GTLang||window.GTPrefs?.lang]||{};\n})();\n";
  const webClient=client+"window.GTPaperSearch="+safeJSON(search)+";\n";
  return {news,editions,localized,articleLangs,search,client,webClient};
}
function compile(output,transform=html=>html,paper=publishedPaper()){
  const guide=data('config'),places=data('data/places'),editorial=data('data/editorial'),photos=data('data/photos');
  assert(guide.cities.length>0,'Missing cities');
  assert(places.length>=2500,'Guide requires at least 2500 venues');
  // Publishing requires complete city records, with no arbitrary global ceiling.
  const major=new Set('moscow petersburg almaty minsk novosibirsk ekaterinburg kazan krasnoyarsk nizhny chelyabinsk ufa krasnodar samara rostov yerevan omsk voronezh perm volgograd dushanbe shymkent tbilisi baku tashkent astana bishkek'.split(' '));
  const en=JSON.parse(read('js/data/english.js').replace(/^window\.GTEnglish\s*=\s*/,'').replace(/;\s*$/,''));
  assert.equal(new Set(places.map(p=>p.id)).size,places.length,'Duplicate venue ID');
  assert.equal(new Set(guide.cities.map(c=>c.key)).size,guide.cities.length,'Duplicate city ID');
  console.log('Venue information',require('./visit-check.cjs')(places));
  const publishedIds=new Set(places.map(p=>p.id));
  for(const p of places)if(p.slug){
    assert(/^[a-z0-9-]{1,70}$/.test(p.slug)&&!publishedIds.has(p.slug),'Invalid or duplicate venue address '+p.slug);
    publishedIds.add(p.slug);
  }
  const cityIds=new Set(guide.cities.map(c=>c.key));
  const active=new Map(places.map(p=>[p.id,p.city]));
  for(const p of places){
    assert(cityIds.has(p.city),'Unknown city for '+p.id);
    assert(/^[a-z0-9-]{1,60}$/.test(p.id),'Invalid review ID '+p.id);
    const translated=en.places[p.id];
    assert(translated&&['name','address','dish','cuisine','reason','review','note'].every(k=>translated[k]?.trim())&&Array.isArray(translated.features),'Missing English venue data for '+p.id);
    assert(fs.existsSync(path.join(root,'assets','venues',p.id+'.webp')),'Missing cover for '+p.id);
  }
  for(const r of editorial.routes)for(const id of r.days.flat()){
    assert(cityIds.has(r.city)&&active.get(id)===r.city,'Invalid stop '+id+' in '+r.id);
  }
  for(const id of Object.values(editorial.selections).flat())assert(active.has(id),'Unknown venue in selection '+id);
  for(const city of guide.cities){
    const n=places.filter(p=>p.city===city.key).length;
    assert(n>=(major.has(city.key)?50:30),'Check venue count for '+city.key);
    assert(en.cities[city.key]?.name&&en.cities[city.key]?.text,'Missing English city data for '+city.key);
    assert(fs.existsSync(path.join(root,'assets',city.art+'.webp')),'Missing illustration for '+city.key);
  }
  const cloudBase=read('js/cloud-settings.js').match(/"base"\s*:\s*"(https:\/\/[a-z0-9.-]+)"/i)?.[1];
  const destination=path.resolve(output);
  function write(file,text){
    const target=path.join(destination,file);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,file.endsWith('.html')?transform(text,file):text,'utf8');
  }
  const urls=new Set(),children=[],report=[],alternates=new Set();
  const encodeXML=(root,lines)=>['<?xml version="1.0" encoding="UTF-8"?>','<'+root+' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',...lines,'</'+root+'>',''].join('\n');
  for(const lang of locales){
    const dict=lang==='ru'?null:lang==='en'?en:require('../js/locales.js')(lang,en);
    const contents=dict?englishGuide(guide,places,editorial,photos,dict,lang):{guide,places,editorial,photos};
    const entries=[];
    const cuisines=createCuisines(contents.guide.cities,contents.places,en.places,lang);
    render(contents,lang,{cuisines,news:paper.news,entries,urls,alternates,titles:new Set(),descriptions:new Set(),articleLangs:paper.articleLangs,
      editions:paper.localized[lang]||{},search:paper.search,cloudBase,write});
    const xml=encodeXML('urlset',entries),file='sitemap-'+lang+'.xml';
    assert(entries.length<=50000&&Buffer.byteLength(xml)<50*1024*1024,'Split '+file+' into smaller files');
    write(file,xml);
    children.push('  <sitemap><loc>'+origin+file+'</loc></sitemap>');
    report.push([lang,entries.length,contents.guide.cities.length,cuisines.pages.size,contents.places.length,
      paper.news.filter(p=>paper.articleLangs[p.id].includes(lang)).length]);
    console.log(lang,entries.length,'URLs');
  }
  for(const href of alternates)assert(urls.has(href),'Missing alternate '+href);
  if(process.env.GITHUB_STEP_SUMMARY){
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,[
      '### Gastro Times · sitemap and language checks',
      'These are published URL counts, not search engine index counts.',
      '', '| Language | URLs | Cities | Cuisine pages | Places | Journal |',
      '| --- | ---: | ---: | ---: | ---: | ---: |',
      ...report.map(row=>'| '+row.join(' | ')+' |'),'',
      'Verified local canonicals, language counterparts and unique titles and descriptions.',''
    ].join('\n'));
  }
  write('sitemap.xml',encodeXML('sitemapindex',children));
  write('robots.txt','User-agent: *\nAllow: /\nDisallow: /downloads/\n\nSitemap: https://gastrotimes.site/sitemap.xml\n');
  console.log('SEO HTML',urls.size,'pages ('+locales.join(', ')+'),',paper.news.length,'posts,',places.length,'venues,',editorial.routes.length,'routes,',guide.cities.length,'cities, sitemap.xml, robots.txt and 404.html');
  return urls.size;
}
function render({guide,places,editorial,photos},lang,{cuisines,news,entries,urls,alternates,titles,descriptions,editions,articleLangs,search,cloudBase,write}){
  const t=(ru,en,es,de,fr)=>lang==='en'?en:lang==='es'?es:lang==='de'?de:lang==='fr'?fr:ru;
  const seo=createGuideSeo(guide,places,editorial,photos,cloudBase,lang,editions,articleLangs,cuisines,search);
  const {photoMarkup}=require('../js/paper.js').forLanguage(lang);
  const posts=news.map(post=>{
    assert(typeof post.id==='string'&&seo.isPost('paper/'+post.id),'Invalid post identifier');
    const meta=seo.paperPost(post);
    if(lang!=='ru'&&!meta)return null; // No alternate URL until its translation matches this revision.
    assert(meta&&meta.story,'Invalid publication date for '+post.id);
    assert(meta.story.media.length===(post.media?.length||0),'Invalid paper media for '+post.id);
    // Whitelist the public fields. Never put session-specific likes, permissions or tokens in HTML.
    const {id,title,body,media,created,changed}=post;
    meta.snapshot={id,title,body,created,changed,media:(media||[]).map(({key,type,caption})=>({key,type,caption}))};
    return meta;
  }).filter(Boolean);
  const {price,count,pathFor}=seo;
  const {cities,categories,selections,occasions}=guide;
  const {routes}=editorial;
  const byCity=new Map(cities.map(c=>[c.key,c]));
  const byId=new Map(places.map(p=>[p.id,p]));
  const byRoute=new Map(routes.map(r=>[r.id,r]));
  const byCollection=new Map(selections.map(s=>[s.id,s]));
  const groupedPlaces=new Map(cities.map(c=>[c.key,[]])),groupedRoutes=new Map(cities.map(c=>[c.key,[]]));
  for(const p of places)groupedPlaces.get(p.city).push(p);
  for(const r of routes)groupedRoutes.get(r.city).push(r);
  const cityPlaces=c=>groupedPlaces.get(c.key);
  const cityRoutes=c=>groupedRoutes.get(c.key);
  const walksIn=c=>routeCount(lang,cityRoutes(c).length);
  // Match the default order in js/core.js on every public city directory.
  const names=new Intl.Collator(lang,{sensitivity:'base'}),regions=new Intl.DisplayNames([lang],{type:'region'});
  const ordered=cities.slice().sort((a,b)=>cityPlaces(b).length-cityPlaces(a).length||names.compare(a.name,b.name));
  const link=(key,text,cl='')=>`<a href="${pathFor(key)}"${cl?' class="'+cl+'"':''}>${escape(text)}</a>`;
  const head=(label,h1,text='')=>`<div class="titlebar"><div><div class="eyebrow">${escape(label)}</div><h1>${escape(h1)}</h1>${text?'<p>'+escape(text)+'</p>':''}</div></div>`;
  const ext=(url,text,cl='')=>/^https?:\/\//.test(url)?`<a rel="noopener noreferrer" href="${escape(url)}" class="${cl}">${escape(text)}</a>`:'';
  const picture=(key,alt,cl='',lazy=true)=>`<img src="assets/${escape(key)}.webp" class="${cl}" alt="${escape(alt)}"${lazy?' loading="lazy"':''} decoding="async">`;
  const brand=`<a class="brand" href="${pathFor('')}"><img src="assets/brand/gastro-times.webp" class="logotype" width="656" height="61" alt="Gastro Times"></a>`;
  const placesLabel=t('Все места','All places','Todos los locales','Alle Lokale','Toutes les adresses'),paperLabel=t('Газета','Journal','Revista','Magazin','Journal'),groupsLabel=t('Подборки','Collections','Selecciones','Auswahl','Sélections');
  const routesLabel=t('Маршруты','Routes','Rutas','Routen','Itinéraires'),mapLabel=t('Карта','Map','Mapa','Karte','Carte');
  const mast=`<header><div class="wrap mast">${brand}<nav>${link('catalog',placesLabel)}${link('collections',groupsLabel)}${link('routes',routesLabel)}${link('map',mapLabel)}${link('paper',paperLabel,'gt-paper-tab')}</nav></div></header>`;
  const foot=`<footer><div class="wrap foot">${link('about',t('О гиде','About','Sobre la guía','Über den Guide','À propos'))}${link('install',t('Приложение','Get the app','Descargar la aplicación','App herunterladen','Télécharger l’application'))}</div></footer>`;
  const crumbbar=({crumbs})=>crumbs.length<2?'':`<nav class="crumbs" aria-label="${t('Разделы гида','Breadcrumbs','Ruta de navegación','Brotkrumennavigation','Fil d’Ariane')}">${crumbs.slice(0,-1).map(([k,label])=>link(k,label)).join(' / ')}</nav>`;
  const section=title=>`<div class="section-head"><h2>${escape(title)}</h2><i></i></div>`;
  const groups=()=>`<div class="collections">${selections.map(s=>`<a href="${pathFor('collection/'+s.id)}">${picture(s.art,'')}<div><h3>${escape(s.title)}</h3><p>${escape(s.text)}</p></div></a>`).join('')}</div>`;
  const categoriesNav=()=>`<section class="section">${section(t('По категориям','Browse by category','Explorar por categoría','Nach Kategorie suchen','Parcourir par catégorie'))}<div class="row">${categories.slice(1).map((name,i)=>link('category/'+(i+1),name,'textlink')).join('')}</div></section>`;
  const venueLink=p=>link('place/'+p.id,p.name,'textlink');
  function rows(list){
    return '<ul class="guide-index">'+list.map(p=>`<li>${venueLink(p)} · ${escape(byCity.get(p.city).name)} · ${escape(price(p))}</li>`).join('')+'</ul>';
  }
  function cuisineLinks(c){
    const choices=cuisines.byCity.get(c.key);
    if(!choices.length)return '';
    return '<section class="section">'+section(cuisines.label)+'<nav class="row">'+
      choices.map(g=>link(g.path,g.cuisine+' · '+g.items.length,'textlink')).join('')+'</nav></section>';
  }
  function cuisineList(entry){
    const {group,start,items}=entry;
    const pages=group.pages.length<2?'':'<nav class="row">'+group.pages.map(p=>p===entry?
      '<b aria-current="page">'+p.n+'</b>':link(p.path,cuisines.pageLabel+' '+p.n,'textlink')).join('')+'</nav>';
    return head(count(group.items.length),entry.title,entry.intro(price))+
      '<ol class="guide-index" start="'+(start+1)+'">'+items.map(p=>
        '<li>'+venueLink(p)+' · '+escape(price(p))+'<br>'+escape(p.address)+'<p>'+escape(p.reason)+'</p></li>'
      ).join('')+'</ol>'+pages;
  }
  const osm=ext('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors','textlink');
  const trip=(r,full=false)=>{
    const {stops,orders,distance,minutes}=seo.walk(r);
    const intro=full?'':`<div class="eyebrow">${escape(r.kind)}</div><h2>${link('route/'+r.id,r.title)}</h2>`;
    const plan=stops.map((p,i)=>{
      const dest=p.id?venueLink(p):ext(`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`,p.name,'textlink');
      return `<li><strong>${dest}</strong>${p.address?' · '+escape(p.address):''}<p>${escape(orders[i])}</p></li>`;
    }).join('');
    return `<article class="itinerary">${intro}<p>${distance} · ${minutes} ${t('мин пешком без остановок','minutes of walking, excluding stops','minutos a pie, sin contar las paradas','Minuten Gehzeit ohne Pausen','minutes de marche hors pauses')}${r.stairs?t(' · Есть ступени',' · Includes steps',' · Hay escaleras',' · Mit Treppen',' · Escaliers sur le parcours'):''}</p><ol>${plan}</ol>${osm}</article>`;
  };
  const walkOffers=new Map();
  for(const route of routes)for(const id of route.days.flat()){
    if(!walkOffers.has(id))walkOffers.set(id,[]);
    walkOffers.get(id).push(link('route/'+route.id,route.title,'textlink'));
  }
  const photosOf=p=>(photos[p.id]||[]).map(photo=>`<figure><img src="${escape(photo.file)}" alt="${escape(photo.kind)} · ${escape(p.name)}" loading="lazy" decoding="async"><figcaption>${ext(photo.source,t('Источник снимка','Photo source','Fuente de la foto','Bildquelle','Source de la photo'))}${photo.author?' · '+escape(photo.author):''}${photo.licenseUrl?' · '+ext(photo.licenseUrl,photo.license):''}</figcaption></figure>`).join('');
  function venue(p){
    const c=byCity.get(p.city);
    const group=cuisines.byVenue.get(p.id);
    const topic=group?link(group.path,p.cuisine,'textlink'):escape(p.cuisine);
    const heading=`<div class="opening"><div class="eyebrow">${escape(p.note)}</div><h1>${escape(p.name)}</h1><div class="info">${topic} · ${escape(price(p))}</div><p>${escape(c.name)}, ${escape(p.address)}</p>${link('category/'+p.cat,categories[p.cat],'textlink')}</div>`;
    const attrs=[[t('Зачем идти','Why go','Por qué ir','Warum es sich lohnt','Pourquoi y aller'),p.menuTip||p.dish===p.reason?'':p.reason],
      [p.menuTip?t('Как выбрать','How to choose','Cómo elegir','Tipps zur Auswahl','Comment choisir'):t('Что попробовать','What to try','Qué probar','Was sich zu probieren lohnt','À goûter'),p.dish],
      [t('Когда идти','When to go','Cuándo ir','Wann hingehen','Quand y aller'),p.occasions.map(i=>occasions[i]).join(' · ')],[t('Особенности','Features','Características','Besonderheiten','Particularités'),p.features.join(' · ')]];
    const article=`<div class="article"><p class="lead">${escape(p.review)}</p>${venueInfo.html(p,lang)}<dl>${attrs.filter(([,v])=>v).map(([k,v])=>`<dt>${k}</dt><dd>${escape(v)}</dd>`).join('')}</dl>${p.uncertain?'<p class="aside">'+escape(p.uncertain)+'</p>':''}</div>`;
    const gallery=photosOf(p);

    const map=ext(p.mapUrl,t('На карте','View map','Ver en el mapa','Auf der Karte ansehen','Voir la carte'),'btn');
    const walks=(walkOffers.get(p.id)||[]).join(' · ');
    const aside=`<aside>${p.site===p.mapUrl?'':ext(p.site,t('Страница заведения','Venue website','Web del local','Website des Lokals','Site de l’établissement'),'btn primary')}${map}${link('routes/'+c.key,t('Маршруты','Food walks','Rutas gastronómicas','Kulinarische Spaziergänge','Balades gourmandes'),'btn')}${walks}${p.sources.some(url=>url.includes('openstreetmap.org/'))?osm:''}</aside>`;
    return `<article class="detail">${heading}<figure>${picture('venues/'+p.id,t('Карандашный рисунок · ','Pencil sketch · ','Dibujo a lápiz · ','Bleistiftzeichnung · ','Dessin au crayon · ')+p.name,'venue-art',false)}</figure>${article}${aside}</article>`+
      (gallery?`<section class="section">${section(t('Фотографии','Photos','Fotos','Fotos','Photos'))}<div class="cards">${gallery}</div></section>`:'');
  }
  function directory(meta){
    const walks=meta.path==='routes';
    const directoryCities=walks?ordered.slice().sort((a,b)=>cityRoutes(b).length-cityRoutes(a).length):ordered;
    const items=directoryCities.map((c,i)=>{
      // Map views are interactive query URLs, never standalone sitemap entries.
      const href=meta.path==='map'?pathFor('')+'?'+new URLSearchParams({page:'map/'+c.key}):pathFor('routes/'+c.key);
      return `<a class="gt-directory-item" href="${href}">${picture(c.art,'','gt-city-mini',i>5)}<span class="gt-city-text"><b>${escape(c.name)}</b><small>${escape(regions.of(c.country))}</small></span><small class="gt-item-count">${walks?walksIn(c):count(cityPlaces(c).length)}</small></a>`;
    }).join('');
    const directory='<section class="cities gt-directory"><div class="gt-directory-list">'+items+'</div></section>';
    return head(guide.title,meta.name,meta.description)+(walks?directory:
      '<details><summary>'+t('Выберите город','Choose a city','Elige una ciudad','Stadt auswählen','Choisissez une ville')+'</summary>'+directory+'</details>');
  }
  function home(){
    return `<section class="hero"><div class="copy"><div class="eyebrow">${t('Ресторанный гид','Restaurant guide','Guía de restaurantes','Restaurantführer','Guide des restaurants')}</div><h1>${t('У каждого города<br><em>свой вкус</em>','Every city has<br><em>its own flavour</em>','Cada ciudad tiene<br><em>su propio sabor</em>','Jede Stadt<br><em>schmeckt anders</em>','Chaque ville a<br><em>sa propre saveur</em>')}</h1><p>${count(places.length)} ${t('в','in','en','in','dans')} ${seo.cityCount}. ${t('От завтрака до ужина.','From breakfast to dinner.','Del desayuno a la cena.','Vom Frühstück bis zum Abendessen.','Du petit déjeuner au dîner.')}</p><div class="row">${link('catalog',placesLabel,'btn primary')}${link('collections',groupsLabel,'btn')}</div></div><div class="scene">${picture('cafe',t('Летнее кафе с красным навесом','A pavement café with a red awning','Terraza de un café con toldo rojo','Straßencafé mit roter Markise','Terrasse de café avec un store rouge'),'',false)}</div></section>
<section class="cities" id="cities">${section(t('Выберите город','Choose a city','Elige una ciudad','Stadt auswählen','Choisissez une ville'))}<div class="postcards">${ordered.map(c=>`<a class="postcard" href="${pathFor('city/'+c.key)}"><div class="sketch">${picture(c.art,'')}</div><div class="caption"><h3>${escape(c.name)}</h3><span>${count(cityPlaces(c).length)}</span></div></a>`).join('')}</div></section>
<section class="section">${section(groupsLabel)}${groups()}</section>${categoriesNav()}`;
  }
  const paperByline=story=>`<div class="pp-byline"><strong>${escape(guide.title)}</strong><time datetime="${story.published}">${escape(story.date)}</time></div>`;
  const guideLinks=story=>story.links.length?'<div class="pp-guide-links">'+story.links.map(l=>link(l.path,l.label)).join('')+'</div>':'';
  function paperContents(meta){
    if(!meta.story){
      const entries=posts.map(entry=>`<article class="pp-story">${paperByline(entry.story)}
        <h2>${link(entry.path,entry.name)}</h2>${entry.name===entry.description?'':'<p class="pp-copy">'+escape(entry.description)+'</p>'}
        ${guideLinks(entry.story)}${link(entry.path,t('Читать публикацию','Read story','Leer el artículo','Beitrag lesen','Lire l’article'),'textlink')}</article>`).join('');
      return `<section class="pp">${head(guide.title,paperLabel,meta.description)}
        ${entries||'<noscript><p>'+t('Для загрузки свежих публикаций и комментариев включите JavaScript в браузере.','Enable JavaScript for new stories and comments.','Activa JavaScript para ver nuevos artículos y comentarios.','Aktiviere JavaScript für neue Beiträge und Kommentare.','Activez JavaScript pour lire les derniers articles et les commentaires.')+'</p></noscript>'}
        <p>${link('collections',groupsLabel,'textlink')}</p></section>`;
    }
    const {story}=meta;
    const paragraphs=(story.entity.articleBody||'').split(/\r?\n\s*\r?\n/).filter(Boolean)
      .map(s=>'<p class="pp-copy">'+escape(s).replace(/\r?\n/g,'<br>')+'</p>').join('');
    const media=story.media.map(m=>{
      const caption=m.photo?photoMarkup(m.photo,escape):escape(m.caption);
      const alt=escape(m.photo?.alt||m.caption||meta.name);
      const item=m.type==='video'
        ?`<video class="pp-play" src="${escape(m.url)}" controls playsinline preload="metadata" aria-label="${alt}"></video>`
        :`<img src="${escape(m.url)}" alt="${alt}" decoding="async" style="max-width:100%;height:auto">`;
      return `<figure class="pp-movie">${item}${caption?'<figcaption>'+caption+'</figcaption>':''}</figure>`;
    }).join('');
    return `<article class="pp pp-story">${paperByline(story)}
      <div class="titlebar"><div><h1>${escape(meta.name)}</h1></div></div>
      ${paragraphs}${guideLinks(story)}${media}<p class="pp-copy">${link('paper',t('Другие публикации газеты','More from the Journal','Más artículos de la revista','Mehr aus dem Magazin','Autres articles du journal'),'textlink')}</p></article>`;
  }
  function contents(meta){
    const [kind,key]=meta.path.split('/');
    const c=byCity.get(key);
    const cuisine=cuisines.pages.get(meta.path);
    if(cuisine)return cuisineList(cuisine);
    switch(kind){
      case '':return home();
      case 'catalog':return head(guide.title,placesLabel,meta.description)+
        `<div class="article prose">${ordered.map(city=>`<p>${link('city/'+city.key,city.name,'textlink')} · ${count(cityPlaces(city).length)} · ${link('routes/'+city.key,t('Маршруты','Food walks','Rutas gastronómicas','Kulinarische Spaziergänge','Balades gourmandes'),'textlink')}</p>`).join('')}</div>${categoriesNav()}`;
      case 'city':return `<section class="city-cover">${head(count(cityPlaces(c).length),c.name,c.text)}${picture(c.art,t('Городской набросок · ','City sketch · ','Boceto urbano · ','Stadtskizze · ','Croquis de la ville · ')+c.name,'',false)}</section>`+
        `<nav class="citytools">${link('routes/'+c.key,t('Маршруты ','Food walks ','Rutas gastronómicas ','Kulinarische Spaziergänge ','Balades gourmandes ')+c.in,'textlink')}${link('catalog',placesLabel,'textlink')}</nav>`+
        cityIntro.html(c,cityPlaces(c),cityRoutes(c),lang,link)+rows(cityPlaces(c))+cuisineLinks(c)+categoriesNav();
      case 'category':return head(t('Категория','Category','Categoría','Kategorie','Catégorie'),categories[key],guide.categoryIntro?.[key])+rows(places.filter(p=>p.cat===Number(key)));
      case 'place':return venue(byId.get(key));
      case 'collections':return head(guide.title,meta.name,meta.description)+groups();
      case 'paper':return paperContents(meta);
      case 'collection':return head(groupsLabel,meta.name,byCollection.get(key).text)+rows(seo.inCollection(key));
      case 'map':return directory(meta);
      case 'routes':return !key?directory(meta):head(guide.title+' · '+walksIn(c),meta.name,meta.description)+
        `<div class="itineraries">${cityRoutes(c).map(r=>trip(r)).join('')}</div>`;
      case 'route':{
        const r=byRoute.get(key);
        const town=byCity.get(r.city);
        return head(r.kind+' · '+town.name,r.title)+link('routes/'+r.city,town.name+' · '+walksIn(town),'textlink')+
          `<div class="itineraries single">${trip(r,true)}</div>`;
      }
      case 'about':{
        const intro=t('Gastro Times («Гастротаймс») — гастрономический гид по ресторанам, кафе и пекарням. В гиде '+count(places.length)+' в '+seo.cityCount+'.',
          'Gastro Times is a restaurant guide to '+count(places.length)+' in '+seo.cityCount+'. Find cafés, bakeries and restaurants, and explore local landmarks on a food walk.',
          'Gastro Times es una guía gastronómica con '+count(places.length)+' en '+seo.cityCount+'. Encuentra cafés, panaderías y restaurantes y recorre la ciudad a pie.',
          'Gastro Times ist ein Restaurantführer mit '+count(places.length)+' in '+seo.cityCount+'. Entdecke Cafés, Bäckereien und Restaurants auf einem Spaziergang.',
          'Gastro Times est un guide gourmand qui réunit '+count(places.length)+' dans '+seo.cityCount+'. Découvrez cafés, boulangeries et restaurants au fil de vos balades.');
        const blocks=[
          [t('Как собран гид','How we choose places','Cómo elegimos los locales','So wählen wir Lokale aus','Comment nous sélectionnons nos adresses'),t('Для карточек мы изучаем меню, сайты ресторанов, карты, гастрономические издания и отзывы. В галереях есть ссылки на источники снимков.',
            'We consult menus, venue websites, maps, food publications and reviews. The galleries link to the original photo sources.',
            'Consultamos cartas, webs de restaurantes, mapas, publicaciones gastronómicas y reseñas. En las galerías encontrarás enlaces a las fotos originales.',
            'Wir sichten Speisekarten, Websites, Stadtpläne, Fachzeitschriften und Bewertungen. In den Galerien sind die Quellen der Fotos verlinkt.',
            'Nous consultons les menus, les sites des restaurants, les cartes, la presse gastronomique et les avis. Les galeries indiquent les sources des photos.')],
          [t('Сколько стоит обед','Comparing prices','Cómo comparar precios','Preise vergleichen','Comparer les prix'),t('Четыре уровня цен помогают сравнить заведения в городе. Для России дополнительно указываем ориентир в рублях на человека. Расчётные диапазоны отмечены отдельно. Уточните цены и часы работы перед поездкой.',
            'Four price levels help you compare venues in a city. For Russia we also give a cost per person in roubles, with estimates labelled separately. Check menus and opening hours before visiting.',
            'Cuatro niveles de precio permiten comparar locales de una misma ciudad. En Rusia también se indica el gasto por persona en rublos, con las estimaciones señaladas aparte. Comprueba los precios y horarios antes de ir.',
            'Vier Preisstufen helfen, Lokale in einer Stadt zu vergleichen. Für Russland zeigen wir auch Preise pro Person in Rubel an. Schätzungen sind gekennzeichnet. Prüfe vor dem Besuch die Speisekarte und die Öffnungszeiten.',
            'Quatre niveaux de prix permettent de comparer les établissements d’une ville. En Russie, nous indiquons aussi le prix par personne en roubles et précisons s’il s’agit d’une estimation. Vérifiez le menu et les horaires avant de partir.')],
          [t('Гастрономический паспорт','Food passport','Pasaporte gastronómico','Kulinarischer Reisepass','Passeport gourmand'),t('Включите JavaScript, чтобы отмечать посещения и писать отзывы. Читать гид можно без регистрации.',
            'Enable JavaScript to record visits and write reviews. You can read the guide without an account.',
            'Activa JavaScript para registrar tus visitas y escribir reseñas. Puedes consultar la guía sin crear una cuenta.',
            'Aktiviere JavaScript, um Besuche zu speichern und Bewertungen zu schreiben. Den Guide kannst du ohne Konto lesen.',
            'Activez JavaScript pour noter vos visites et rédiger des avis. La consultation du guide est libre, même sans compte.')]];
        return head(guide.title,meta.name,intro)+`<div class="article prose">${blocks.map(([h,p])=>'<h2>'+h+'</h2><p>'+p+'</p>').join('')}${link('catalog',placesLabel,'textlink')}</div>`;
      }
      case 'install':{
        const apk=read('js/install.js').match(/downloads\/[A-Za-z0-9._-]+\.apk/)?.[0];
        return head(guide.title,meta.name,meta.description)+
          `<div class="article prose"><h2>Android</h2><p>${t('Скачайте и откройте файл приложения на Android или добавьте сайт на главный экран через меню Chrome.','Download and open the APK on Android or use the Chrome menu to add the site to your Home screen.','Descarga y abre el archivo APK en Android o utiliza el menú de Chrome para añadir la web a la pantalla de inicio.','Lade die APK für Android herunter und öffne sie. Im Chrome-Menü kannst du die Website auch zum Startbildschirm hinzufügen.','Téléchargez et ouvrez le fichier APK sur Android ou ajoutez le site à votre écran d’accueil depuis le menu de Chrome.')}</p>${apk?'<noscript><p><a class="btn primary" href="'+apk+'" download>'+t('Скачать APK для Android','Download Android APK','Descargar APK para Android','APK für Android herunterladen','Télécharger l’APK pour Android')+'</a></p></noscript>':''}<h2>iPhone ${t('и','and','y','und','et')} iPad</h2><p>${t('Откройте гид в Safari. Нажмите «Поделиться», выберите «На экран „Домой“» и нажмите «Добавить».','Open the guide in Safari. Tap Share, choose Add to Home Screen, then tap Add.','Abre la guía en Safari. Pulsa «Compartir», selecciona «Añadir a pantalla de inicio» y pulsa «Añadir».','Öffne den Guide in Safari. Tippe auf „Teilen“, wähle „Zum Home-Bildschirm“ und tippe auf „Hinzufügen“.','Ouvrez le guide dans Safari. Touchez « Partager », puis « Sur l’écran d’accueil » et enfin « Ajouter ».')}</p></div>`;
      }
      default:throw Error('Missing layout for '+meta.path);
    }
  }

  const template=stripGenerated(read('index.html')).replace('<html lang="ru">','<html lang="'+seo.lang+'">');
  const oldHead=/<title>[\s\S]*?<\/title>\s*<meta name="description"[^>]*>|<title>[\s\S]*?<\/title>/;
  const oldBody=/<header><\/header>\s*<main class="wrap"><\/main>\s*<footer><\/footer>/;
  assert(oldHead.test(template)&&oldBody.test(template),'Missing page template in index.html');
  function pageHTML(meta){
    const items=Object.entries(seo.tags(meta)).map(([k,v])=>`<meta ${seo.attrFor(k)}="${k}" content="${escape(v)}">`);
    const headHtml=['<!--gt-seo-head-->','<base href="/">','<title>'+escape(meta.title)+'</title>',
      '<link rel="canonical" href="'+escape(meta.url)+'">',...items,
      ...(meta.alternates?Object.entries(meta.alternates).map(([lang,href])=>
        '<link rel="alternate" hreflang="'+lang+'" href="'+escape(href)+'">'):[]),
      '<script type="application/ld+json" id="gt-seo-json">'+safeJSON(meta.schema)+'</script>',
      ...(meta.snapshot?['<script type="application/json" id="gt-paper-snapshot">'+safeJSON(meta.snapshot)+'</script>']:[]),
      '<!--/gt-seo-head-->'].join('\n');
    const switcher=locales.filter(l=>l!==lang&&meta.alternates?.[l]).map(l=>
      `<a href="${pathFor(meta.path,l)}" lang="${l}">${nativeNames[l]}</a>`).join(' ');
    const bodyHtml=['<!--gt-seo-body-->',mast,'<main class="wrap">'+crumbbar(meta)+contents(meta)+'</main>',
      foot.replace('</div>',()=>switcher+'</div>'),'<!--/gt-seo-body-->'].join('\n');
    return template.replace(oldHead,()=>headHtml).replace(oldBody,()=>bodyHtml);
  }
  const routeKeys=['','catalog','about','install','collections','paper','routes','map',
    ...cuisines.pages.keys(),
    ...cities.flatMap(c=>['city/'+c.key,'routes/'+c.key]),
    ...categories.slice(1).map((_,i)=>'category/'+(i+1)),
    ...selections.map(s=>'collection/'+s.id),...routes.map(r=>'route/'+r.id),...places.map(p=>'place/'+p.id)];
  assert.equal(new Set(routeKeys).size,routeKeys.length,'Duplicate URL');
  for(const key of routeKeys)assert(/^(?:[a-z][a-z0-9-]*(?:\/[a-z0-9_-]+)?|city\/[a-z0-9_-]+\/[a-z0-9-]+(?:\/[1-9]\d*)?)?$/.test(key),'Invalid URL slug '+key);
  for(const p of places){
    assert(byCity.has(p.city)&&categories[p.cat]&&Number.isInteger(p.cat)&&p.cat>0,'Missing category or city for '+p.id);
    assert(fs.existsSync(path.join(root,'assets/venues',p.id+'.webp')),'Missing artwork for '+p.id);
  }
  for(const route of routes){
    assert(byCity.has(route.city),'Missing city for '+route.id);
    for(const id of route.days.flat())assert(byId.has(id),'Unknown stop '+id);
  }
  function emitPage(meta){
    assert(meta&&meta.url,'Missing metadata');
    assert.equal(meta.url,origin.slice(0,-1)+pathFor(meta.path),meta.url);
    assert.equal(meta.alternates?.[lang],meta.url,'Missing self-reference for '+meta.url);
    const editions=meta.story?articleLangs[meta.path.slice(6)]:locales;
    for(const code of editions){
      const href=meta.alternates[code];
      assert.equal(href,origin.slice(0,-1)+pathFor(meta.path,code),'Incorrect alternate for '+meta.url);
      alternates.add(href);
    }
    assert.equal(meta.alternates['x-default'],meta.path?(meta.alternates.en||meta.alternates.ru):origin,meta.url);
    assert(!urls.has(meta.url),'Duplicate canonical URL '+meta.url);
    assert(!titles.has(meta.title),'Duplicate title '+meta.title);
    assert(!descriptions.has(meta.description),'Duplicate description '+meta.description);
    titles.add(meta.title);descriptions.add(meta.description);urls.add(meta.url);
    write(pathFor(meta.path).slice(1)+'index.html',pageHTML(meta));
    entries.push('  <url><loc>'+escape(meta.url)+'</loc>'+(meta.story?'<lastmod>'+meta.story.modified+'</lastmod>':'')+'</url>');
  }
  for(const key of routeKeys)emitPage(seo.forPath(key));
  for(const entry of posts){
    // Image-only posts can share titles or captions on the same day.
    const stamp=entry.story.published.slice(0,19).replace('T',' ')+' UTC';
    const unique=(set,value)=>{
      if(!set.has(value))return value;
      const dated=value+' · '+stamp;
      return set.has(dated)?dated+' · '+entry.path.slice(6):dated;
    };
    entry.title=unique(titles,entry.title);
    entry.description=unique(descriptions,entry.description);
    const page=entry.schema['@graph'].find(node=>node['@type']==='WebPage');
    page.name=entry.title;page.description=entry.description;
    emitPage(entry);
  }
  for(const p of places)if(p.slug){
    const target=pathFor('place/'+p.id);
    // Keep saved links from earlier releases valid. A script preserves filters and anchors.
    const redirect=`<!doctype html><html lang="${seo.lang}"><head><meta charset="utf-8"><title>${escape(p.name)}</title><link rel="canonical" href="${seo.url('place/'+p.id)}"><meta http-equiv="refresh" content="0;url=${target}"><script>location.replace("${target}"+location.search+location.hash)</script></head><body><a href="${target}">${escape(p.name)}</a></body></html>`;
    write(lang+'/'+'place/'+p.id+'/index.html',redirect);
  }
  if(lang!=='ru')return;
  // A new article may be visible through the API before the next static deployment.
  // Route only well-formed story identifiers to the matching localized app shell.
  const missing='<title>404 | Gastro Times</title><base href="/"><meta name="robots" content="noindex,follow">';
  const fallback=`<script>
(() => {
  const match=location.pathname.match(/^\\/(?:(ru|en|es|de|fr)\\/)?(paper\\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\\/?$/i);
  if(match){
    const dest=new URL('/'+(match[1]||'ru').toLowerCase()+'/',location.origin);
    dest.search=location.search;
    dest.searchParams.set('page',match[2].toLowerCase());
    dest.hash=location.hash;
    location.replace(dest.href);
    return;
  }
  const lang=location.pathname.split('/')[1];
  const msg={ru:'Страница не найдена',en:'Page not found',es:'Página no encontrada',de:'Seite nicht gefunden',fr:'Page introuvable'};
  if(Object.prototype.hasOwnProperty.call(msg,lang)){
    document.documentElement.lang=lang;
    document.querySelector('h1').textContent=msg[lang];
    document.title=msg[lang]+' | Gastro Times';
    document.querySelector('.brand').href='/'+lang+'/';
  }
})();
</script>`;
  const links=locales.map(code=>'<a class="textlink" lang="'+code+'" href="/'+code+'/">'+nativeNames[code]+'</a>').join(' · ');
  write('404.html',template.replace(oldHead,()=>missing)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>\s*/g,'')
    .replace(oldBody,()=>'<header><div class="wrap mast">'+brand+'</div></header><main class="wrap">'+
      head('404','Страница не найдена')+'<div class="row">'+links+'</div></main>')
    .replace('</body>',()=>fallback+'\n</body>'));
}
if(require.main===module){
  const args=process.argv.slice(2);
  if(args.length&&!(args.length===2&&args[0]==='--out'&&args[1]))throw Error('Usage: node tools/seo.cjs [--out path]');
  compile(args[1]||root);
}
module.exports={compile,stripGenerated,publishedPaper};
