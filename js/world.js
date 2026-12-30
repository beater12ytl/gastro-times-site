"use strict";
// The map uses the same catalogue, filters and deep links as a city list.
const WorldGuide=(()=>{
 const words={
  ru:['Весь мир','Города','Страны','Страна','Показать все города','Нажмите на число, чтобы приблизить карту.','Карта мира','Места на карте'],
  en:['World','Cities','Countries','Country','Show all cities','Select a number to zoom in.','World map','Places on the map'],
  es:['Todo el mundo','Ciudades','Países','País','Ver todas las ciudades','Pulsa un número para acercar el mapa.','Mapa mundial','Lugares en el mapa'],
  de:['Weltweit','Städte','Länder','Land','Alle Städte anzeigen','Tippe auf eine Zahl, um die Karte zu vergrößern.','Weltkarte','Orte auf der Karte'],
  fr:['Monde entier','Villes','Pays','Pays','Voir toutes les villes','Touchez un nombre pour agrandir la carte.','Carte du monde','Adresses sur la carte']
 }[GTLang];
 const globe='<svg class="icon" aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M2.5 12h19"/></svg>';
 const regions=new Map();
 for(const c of cities){
   let r=regions.get(c.country);
   if(!r){
     r={code:c.country,name:regionOf(c),keys:new Set(),terms:new Set(regionNames.map(lang=>normalize(lang?.of(c.country)||c.country))),total:0};
     regions.set(c.country,r);
   }
   r.keys.add(c.key);
 }
 // Keep HK and Macao available on their own and as part of the China view.
 for(const code of ['HK','MO'])for(const key of regions.get(code)?.keys||[])regions.get('CN')?.keys.add(key);
 for(const r of regions.values()){
   r.terms.add(normalize(r.code));
   for(const [term,keys] of countryTerms)if(keys.size===r.keys.size&&[...keys].every(k=>r.keys.has(k)))r.terms.add(term);
   for(const key of r.keys)r.total+=cityCounts.get(key)||0;
 }
 const listRegions=Array.from(regions.values());
 const scope=(source,code)=>regions.has(code)?source.filter(p=>regions.get(code).keys.has(p.city)):source;
 const filterKeys=['q','cat','tag','cuisine','mood','budget','area'];
 const worldFacets=new Map();
 const validFilters=()=>Object.fromEntries(filterKeys.filter(k=>params.get(k)).map(k=>[k,params.get(k)]));
 let controller,cancelLocation,view;
 function destroy(){
   controller?.abort();controller=null;
   cancelLocation?.();cancelLocation=null;view=null;
 }
 function historyView(){return view?.position?{atlasView:view.position()}:{}}
 function explore(city,country,changed){
   view={world:!city&&!country,country,view:changed?null:history.state?.atlasView};
   return view;
 }
 function page(city){
   const f=params,c=cityOf(city),r=!c&&regions.get(f.get('country'));
   const list=c?places.filter(p=>p.city===city):scope(places,r?.code);
   const name=c?.name||r?.name||words[6];
   // The unfiltered worldwide options are constant for this catalogue and
   // language. A selected value still needs facetOptions to resolve old URLs.
   const options=field=>{
     if(list!==places||f.get(field))return facetOptions(list,field,f);
     if(!worldFacets.has(field))worldFacets.set(field,facetOptions(list,field,f));
     return worldFacets.get(field);
   };
   const before=f.toString(),cuisine=options('cuisine'),tags=options('tag');
   if(f.toString()!==before)history.replaceState(history.state,'',linkURL(current,Object.fromEntries(f)));
   const value=k=>f.get(k)||'';
   const search=gtL('Город или страна','City or country');
   const world=c||r?link('map',globe+words[0],'gt-all-world textlink',{world:1}):'';
   const area=city==='sochi'?'<nav class="coast">'+[['',gtL('Все места','All places')],['coast',gtL('Побережье','Coast')],['mountain',gtL('Красная Поляна','Krasnaya Polyana')]].map(([key,title])=>link(current,title,value('area')===key?'on':'',{...validFilters(),area:key})).join('')+'</nav>':'';
   const kinds=[words[1],words[2]];
   return '<section id="gt-atlas"><div class="gt-atlas-title"><h1>'+safe(name)+'</h1>'+world+'</div>'+
    '<div class="gt-atlas-bar"><div class="gt-atlas-find ym-hide-content ym-disable-keys"><label class="searchbar">'+icon('search',20)+
    '<input type="search" autocomplete="off" placeholder="'+safe(search)+'" aria-label="'+safe(search)+'" role="combobox" aria-controls="atlas-options" aria-expanded="false" aria-autocomplete="list"></label>'+
    '<div class="gt-atlas-panel" hidden><div class="gt-atlas-tabs">'+kinds.map((k,i)=>'<button type="button" data-kind="'+i+'" aria-pressed="'+(i===0)+'">'+k+'</button>').join('')+
    '<button type="button" class="ico" data-dismiss aria-label="'+safe(gtL('Закрыть','Close'))+'">'+icon('close',18)+'</button></div>'+
    '<div class="gt-city-order" role="group" aria-label="'+safe(gtL('Сортировка городов','Sort cities'))+'"><button type="button" data-by="count">'+gtL('По числу мест','Most places')+'</button>'+
    '<button type="button" data-by="name">'+gtL('По алфавиту','Alphabetical')+'</button></div>'+
    '<div id="atlas-options" role="listbox" aria-label="'+safe(search)+'"></div><small role="status" hidden>'+gtL('Совпадений нет','No matches')+'</small></div></div>'+
    '<button class="btn gt-atlas-filter" type="button" aria-controls="filters" aria-expanded="false" aria-label="'+safe(gtL('Фильтры','Filters'))+'">'+icon('filters',19)+'<span>'+gtL('Фильтры','Filters')+'</span></button>'+
    btn('switch',icon('list',20)+'<span>'+gtL('Список','List')+'</span>','btn gt-atlas-list','',gtL('Список','List'))+'</div>'+
    area+'<form id="filters" class="gt-atlas-filters expanded ym-hide-content ym-disable-submit" data-fixed="'+safe(city)+'" hidden>'+
    (r?'<input type="hidden" name="country" value="'+r.code+'">':!c&&f.get('world')==='1'?'<input type="hidden" name="world" value="1">':'')+
    (city==='sochi'&&['coast','mountain'].includes(value('area'))?'<input type="hidden" name="area" value="'+value('area')+'">':'')+
    input(value('q'))+'<div class="fields">'+factor('cat',gtL('Категория','Category'),numbered(categories),value('cat'))+
    factor('budget',budgetLabel(city),budgetOptions(city),value('budget'))+
    factor('cuisine',gtL('Кухня','Cuisine'),cuisine,value('cuisine'))+
    factor('mood',gtL('Повод','Occasion'),numbered(occasions),value('mood'))+
    factor('tag',gtL('Особенности','Features'),tags,value('tag'))+'</div></form>'+
    '<div class="results-bar"><span id="total" role="status"></span><span class="gt-zoom-help">'+words[5]+'</span>'+btn('clear',gtL('Сбросить фильтры','Clear filters'),'textlink')+'</div>'+
    '<div id="results"></div></section>';
 }
 function update(f,changed){
   if(changed)history.replaceState({...history.state,atlasView:null},'');
   const filtering=filterKeys.some(k=>f[k]);
   $('#gt-atlas .gt-atlas-filter').classList.toggle('has-filter',filtering);
   $('#gt-atlas .results-bar [data-action=clear]').hidden=!filtering;
   $('#gt-atlas .gt-zoom-help').hidden=filtering||!viewPlaces.length;
 }
 function clear(){
   const country=params.get('country');
   navigate(current,activeCity?{}:regions.has(country)?{country}:{world:1});
 }
 function list(){
   const target=$('#maplist')||$('#results');
   target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'});
 }
 function afterRefresh(){
   const hint=$('#results .hint');
   if(hint&&!activeCity)hint.remove();
   const mapList=$('#maplist');
   if(mapList){
     const top=document.createElement('div');top.className='gt-atlas-links';
     top.innerHTML=nearButton()+(activeCity?link('routes/'+activeCity,icon('route',19)+gtL('Маршруты','Routes'),'textlink'):'')+shareBtn(current);
     mapList.before(top);
   }
 }
 function mount(){
   const box=$('.gt-atlas-find'),input=$('input',box),panel=$('.gt-atlas-panel',box),options=$('#atlas-options'),toggle=$('.gt-atlas-filter');
   const signal=(controller=new AbortController()).signal;
   const listen=(where,event,cb,opt={})=>where.addEventListener(event,cb,{signal,...opt});
   let mode=0,index=-1,order=cityOrder,open=false;
   const country=params.get('country');
   function close(){
     open=false;panel.hidden=true;input.setAttribute('aria-expanded','false');
     input.removeAttribute('aria-activedescendant');index=-1;
   }
   function resultRows(){
     const q=normalize(input.value),parts=q.split(' ').filter(Boolean);
     const exactCity=q&&cityTerms.get(q);
     const regionsFound=listRegions.filter(r=>r.terms.has(q));
     const exactRegions=regionsFound.filter(r=>q.length>2||!exactCity);
     const found=exactRegions.length?exactRegions:listRegions.filter(r=>[...r.terms].some(name=>parts.every(part=>name.includes(part))));
     const visible=exactCity&&!exactRegions.length?cities.filter(c=>c.key===exactCity):cities.filter(c=>parts.every(part=>cityIndex.get(c.key).includes(part)));
     const rows=[];
     if((q||mode===1)&&(!exactCity||exactRegions.length))for(const r of found)rows.push({name:r.name,total:r.total,detail:words[3],country:r.code});
     if(q||mode===0)for(const c of visible)rows.push({name:c.name,total:cityCounts.get(c.key),detail:regionOf(c),key:c.key});
     const rank=x=>q?(x.country&&exactRegions.some(r=>r.code===x.country)||x.key===exactCity?0:normalize(x.name).startsWith(q)?1:2):0;
     rows.sort((a,b)=>rank(a)-rank(b)||(order==='count'?b.total-a.total:0)||a.name.localeCompare(b.name,GTLocale));
     return rows;
   }
   function draw(){
     const rows=resultRows(),f=validFilters();
     delete f.area;
     if(!f.budget?.startsWith('tier'))delete f.budget;
     options.innerHTML=rows.map(({key,name,detail,total,country},i)=>{
       const href=key?linkURL('map/'+key,f):linkURL('map',{country,...f});
       return '<a data-nav id="atlas-row-'+i+'" role="option" aria-selected="false" href="'+safe(href)+'" '+(key?'data-city="'+key+'"':'data-country="'+country+'"')+'>'+
        (key?icon('pin',17):globe)+'<span><b>'+safe(name)+'</b><small>'+safe(detail)+'</small></span><small>'+count(total)+'</small></a>';
     }).join('');
     index=-1;input.removeAttribute('aria-activedescendant');options.scrollTop=0;
     $('small[role=status]',panel).hidden=!!rows.length;
     for(const b of $$('[data-kind]',panel))b.setAttribute('aria-pressed',!input.value&&+b.dataset.kind===mode);
     for(const b of $$('[data-by]',panel))b.setAttribute('aria-pressed',b.dataset.by===order);
   }
   function show(){if(!open){panel.hidden=false;open=true;input.setAttribute('aria-expanded','true');draw()}}
   listen(input,'focus',show);listen(input,'click',show);
   listen(input,'input',()=>{if(!open)show();else draw()});
   listen(panel,'click',e=>{
     const b=e.target.closest('button');
     if(!b)return;
     if(b.hasAttribute('data-dismiss')){close();return}
     if(b.dataset.kind){mode=+b.dataset.kind;input.value=''}
     if(b.dataset.by){order=b.dataset.by;sortCities(order)}
     draw();
   });
   listen(box,'keydown',e=>{
     if(e.isComposing)return;
     if(e.key==='Escape'){e.preventDefault();close();return}
     if(e.target!==input||!['ArrowDown','ArrowUp','Enter'].includes(e.key))return;
     e.preventDefault();show();
     const items=options.children;if(!items.length)return;
     if(e.key==='Enter'){items[Math.max(index,0)].click();return}
     if(index>=0)items[index].setAttribute('aria-selected','false');
     index=(index+(e.key==='ArrowDown'?1:index<0?0:-1)+items.length)%items.length;
     const a=items[index];a.setAttribute('aria-selected','true');input.setAttribute('aria-activedescendant',a.id);
     a.scrollIntoView({block:'nearest'});
   });
   listen(document,'pointerdown',e=>{if(!box.contains(e.target))close()},{capture:true});
   listen(document,'focusin',e=>{if(!box.contains(e.target))close()});
   listen(toggle,'click',()=>{
     const form=$('#filters');form.hidden=!form.hidden;toggle.setAttribute('aria-expanded',!form.hidden);
   });
   if(!activeCity&&!country&&!params.has('world')&&!history.state?.atlasView&&!Object.keys(validFilters()).length){
     const stop=()=>{cancelLocation?.();cancelLocation=null};
     cancelLocation=Geo.mapCity(key=>{
       if(signal.aborted||current!=='map'||!cityOf(key)||!cancelLocation)return;
       history.replaceState({scroll:0},'',linkURL('map/'+key));render();
     });
     for(const event of ['pointerdown','keydown','wheel','input'])listen(document,event,stop,{capture:true,once:true,passive:true});
   }
 }
 return {page,mount,afterRefresh,historyView,destroy,scope,update,explore,clear,list};
})();
