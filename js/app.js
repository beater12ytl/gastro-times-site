"use strict";
history.scrollRestoration='manual';
function pathOf(url){
 if(url.searchParams.has('page'))return internalPath(url.searchParams.get('page'));
 if(window.GTPhone||url.protocol==='file:')return window.START_PATH||'';
 const path=url.pathname.slice(rootURL.pathname.length).replace(/(?:index\.html)?\/?$/,'').replace(/\/$/,'');
 try{return internalPath(decodeURIComponent(path).replace(/^(?:ru|en|es|de|fr)(?:\/|$)/,''))}catch{return path}
}
const startPath=()=>pathOf(new URL(location.href));
if(!window.GTPhone&&qs.has('page')&&isPublicPath(qs.get('page'))){
 const pretty=linkURL(qs.get('page'),Object.fromEntries(qs));
 history.replaceState(history.state,'',pretty+location.hash);
}
function navigate(path='',query={}){go(linkURL(path,query))}
function go(href){
 if(dialog.open)dialog.close();
 const cityQuery=$('.gt-city-search input',main)?.value||'';
 history.replaceState({...history.state,cityQuery,scroll:window.scrollY,...WorldGuide.historyView()},'');
 try{history.pushState({scroll:0},'',href)}catch{location.assign(href);return}
 render();
 if(!dialog.open){main.tabIndex=-1;main.focus({preventScroll:true})}
}
function render(scroll=0){
 WorldGuide.destroy();
 GuideChoice.close();
 Paper.destroy();
 Gallery.destroy();
 if(dialog.open)dialog.close();
 if(destroyMap){destroyMap();destroyMap=null}
 pageLimit=Math.max(12,history.state?.limit||12);params=new URLSearchParams(location.search);current=startPath();
 if(isPaperPost(current))current=current.toLowerCase();
 // Keep old filtered links working without duplicates in the public URL.
 if(current.startsWith('city/')&&params.has('cuisine')&&
   (GTCuisines.pages.has(current)||GTCuisines.choice(current.slice(5),params.get('cuisine')))){
  history.replaceState(history.state,'',linkURL(current,Object.fromEntries(params))+location.hash);
  current=startPath();params=new URLSearchParams(location.search);
 }
 Geo.prepare();
 let [kind,id]=current.split('/'),content,route=routes.find(r=>r.id===id),s=G.selections.find(c=>c.id===id),place=find(id);
 activeCity=kind==='near'?Geo.city():cityOf(id)?.key||place?.city||route?.city||cityOf(params.get('city'))?.key||'';
 header();
 if(!kind)content=home();
 else if(kind==='place'&&place)content=detail(place);
 else if(kind==='city'&&cityOf(id)&&isPublicPath(current))content=catPage(id);
 else if(kind==='catalog')content=catPage('');
 else if(kind==='category'&&+id>0&&categories[id])content=catPage('',+id);
 else if(kind==='routes'&&!id)content=GuideChoice.directory(kind);
 else if(kind==='map'&&(!id||cityOf(id)))content=WorldGuide.page(id||'');
 else if(kind==='routes'&&cityOf(id)||kind==='route'&&route)content=routesPage(kind==='route'?route.city:id,kind==='route'?route:null);
 else if(kind==='collections')content=heading(gtL('Идеи для прогулки',"Ideas for a walk"),gtL('Подборки редакции',"Editors’ collections"))+collectionGrid();
 else if(kind==='collection'&&s)content=collectionPage(s);
 else if(kind==='about')content=about();
 else if(kind==='passport')content=passport();
 else if(kind==='achievements')content=heading(G.title,gtL('Мои штампы',"My stamps"),gtL('Достижения зависят от отметок в паспорте.',"Your passport stamps unlock achievements."),link('passport',gtL('Мой паспорт',"My passport"),'textlink'))+Awards.list();
 else if(kind==='install')content=Install.page();
 else if(kind==='paper')content=Paper.page(current);
 else if(kind==='favorites')content=Account.favorites();
 else if(kind==='profile')content=Account.page();
 else if(kind==='near')content=Geo.page();
 else content=heading(G.title,gtL('Страница не найдена',"Page not found"))+link('',gtL('На главную',"Go home"),'btn');
 const personal = ['profile','passport','favorites','achievements','near'].includes(kind)||kind==='map'&&!!id;
 if(personal)main.classList.add('ym-hide-content','ym-disable-clickmap');
 main.classList.remove('arrive');main.innerHTML=content;main.dataset.page=kind||'home';
 const citySearchInput=$('.gt-city-search input',main);
 if(citySearchInput&&history.state?.cityQuery){citySearchInput.value=history.state.cityQuery;filterCities(citySearchInput)}
 if(!personal)main.classList.remove('ym-hide-content','ym-disable-clickmap');
 if(kind==='place'&&place)Gallery.mount(place);
 if(kind==='route'&&route)mountWalk(route);
 Reviews.mount();
 refresh();updateBadges();
 if(kind==='map'&&$('#gt-atlas'))WorldGuide.mount();
 const headingText=kind==='profile'?gtL('Профиль','Profile'):$('h1',main)?.textContent;
 document.title=(kind&&headingText?headingText:gtL('Гастрономический гид',"Restaurant guide"))+' · '+G.title;
 if(window.GTSeo)GTSeo.update(current,params);
 if(kind==='paper')Paper.mount(current,scroll);
 window.GTPageView?.();
 main.getBoundingClientRect();main.classList.add('arrive');window.scrollTo(0,scroll)
}
window.addEventListener('popstate',e=>render(e.state?.scroll||0));
function hideMenu(){
 const t=$('[data-action="cities"]');if(t){t.setAttribute('aria-expanded','false');t.nextElementSibling.hidden=true}
}
function switchPage(){
 const f=filterValues(),map=current.startsWith('map/');
 const city=activeCity||f.city;delete f.city;
 if(city||map)navigate((map?'city/':'map/')+city,f);
 else navigate('map',f);
}
function handleAction(b){
 const v=b.dataset.value,action=b.dataset.action;
 if(action.startsWith('vp-'))return VenuePhotos.action(b);
 if(action.startsWith('geo-'))return Geo.action(action,v);
 if(['account','auth-login','auth-register','reveal','logout','account-avatar','account-sync'].includes(action))return Account.action(action);
 if(action.startsWith('review-'))return Reviews.action(action,v,b);
 if(action.startsWith('install-'))return Install.action(action);
 switch(action){
  case 'pick-field':GuideChoice.open(b);break;
  case 'city-sort':sortCities(v);break;
  case 'cities': {let list=b.nextElementSibling;list.hidden=!list.hidden;b.setAttribute('aria-expanded',!list.hidden);break}
  case 'close':dialog.close();break;
  case 'menu':{
    const shortcut=(path,pic,title)=>link(path,icon(pic,19)+'<span>'+title+'</span>');
    popup('<nav class="phone">'+brand()+
      '<div class="gt-phone-tools">'+nearButton()+btn('account',Account.logged()?gtL('Мой профиль',"My profile"):gtL('Войти',"Sign in"),'textlink')+'</div>'+
      '<div class="gt-phone-sections">'+
       shortcut('map','map',gtL('Карта',"Map"))+shortcut('routes','route',gtL('Маршруты',"Routes"))+
       shortcut('catalog','guideList',gtL('Места',"Places"))+shortcut('collections','star',gtL('Подборки',"Collections"))+
      '</div>'+link('paper',icon('paper',20)+gtL('Газета',"Journal"),'gt-install-link')+
      '<div class="phone-cities">'+cityLinks()+'</div>'+
      GTPrefs.button('phone')+Install.link()+link('passport',gtL('Гастрономический паспорт',"Food passport"))+
      link('about',gtL('О гиде',"About the guide"))+telegram()+'</nav>');
    break;
  }
  case 'prefs':GTPrefs.open();break;
  case 'search':search();break;
  case 'filters':$('#filters').classList.toggle('expanded');b.setAttribute('aria-expanded',$('#filters').classList.contains('expanded'));break;
  case 'switch':if(current==='map')WorldGuide.list();else switchPage();break;
  case 'clear':if($('#gt-atlas')){WorldGuide.clear();break}navigate($('#filters').dataset.fixed?(current.startsWith('map/')?'map/':'city/')+$('#filters').dataset.fixed:'catalog');break;
  case 'more':pageLimit+=12;history.replaceState({...history.state,limit:pageLimit},'');displayMore();break;
  case 'visit':case 'save':Account.change(b,action,v);break;
  case 'share':share(v);break;
  case 'copy':{const copy=$('#shareurl');copy.select();const done=()=>{b.textContent=copy.tagName==='TEXTAREA'?gtL('Текст скопирован',"Text copied"):gtL('Ссылка скопирована',"Link copied")};
   const fallback=()=>{try{if(document.execCommand('copy'))return done()}catch{}b.textContent=gtL('Скопируйте выделенную ссылку',"Copy the selected link")};
   if(navigator.clipboard)navigator.clipboard.writeText(copy.value).then(done,fallback);else fallback();break}
  case 'native':navigator.share({title:document.title,[$('#shareurl').tagName==='TEXTAREA'?'text':'url']:$('#shareurl').value}).catch(()=>{});break;
  case 'roll':roulette(true);break;
  case 'again':roulette(false);roll();break;
  case 'adjust':roulette(false);break;
  case 'quiz':quiz={};step=0;ask();break;
  case 'answer':quiz[questions[step][0]]=v;if(++step===questions.length)answers();else ask();break;
  case 'previous':if(step>0)step--;ask();break
 }
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[data-nav]'),b=e.target.closest('button[data-action]');
 if(!e.target.closest('.city-menu'))hideMenu();
 if(a&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
  e.preventDefault();
  if(current==='near'&&a.closest('.city-menu,.phone-cities')){
   const path=pathOf(new URL(a.href));
   if(path?.startsWith('city/')){
    if(dialog.open)dialog.close();
    return Geo.select(path.slice(5));
   }
  }
  go(a.href)
 }
 else if(b)handleAction(b)
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideMenu()});
document.addEventListener('submit',e=>{
 e.preventDefault();
 if(e.target.id==='gt-review-form')return Reviews.submit(e.target);
 if(e.target.id==='gt-auth')return Account.submit(e.target);
 if(e.target.id==='roll')roll();
 if(e.target.id==='global')navigate('catalog',{q:$('#global input').value})
});
document.addEventListener('input',e=>{
 if(e.target.matches('.gt-city-search input'))filterCities(e.target);
 if(e.target.closest('#global'))searchResults();
 if(e.target.matches('#filters input'))refresh(true)
});
document.addEventListener('change',e=>{
 const jump=e.target.closest('.city-jump');
 if(jump){
  const key=e.target.value,{path,all,collection}=jump.dataset;
  if(jump.hasAttribute('data-geo-city'))return key?Geo.select(key):Geo.action('geo-clear');
  if(collection==='1')navigate(path,{city:key});
  else if(['map','city'].includes(path)&&$('#filters')){
   const {q,cat,mood,budget}=filterValues();
   const sameCurrency=cityOf(key)?.currency===cityOf(activeCity)?.currency;
   const next={q,cat,mood,budget:sameCurrency||budget?.startsWith('tier')?budget:''};
   navigate(key?path+'/'+key:all,next);
  }else navigate(key?path+'/'+key:all);
  return;
 }
 if(e.target.matches('#filters select')){
  const fixed=$('#filters').dataset.fixed;
  if(!$('#gt-atlas')&&(e.target.name==='city'||!fixed&&e.target.name==='cat'||fixed&&e.target.name==='cuisine')){
    const f=filterValues(),path=fixed?'city/'+fixed:f.cat?'category/'+f.cat:'catalog';
    if(!fixed)delete f.cat;
    if(e.target.name==='city'){
      f.cuisine='';f.tag='';
      if(!f.budget?.startsWith('tier')&&cityOf(f.city)?.currency!=='RUB')f.budget='';
    }
    const previous=$('#filters').getBoundingClientRect().top;
    navigate(path,f);
    $('#filters').classList.add('expanded');
    $('#filters .more-filters').setAttribute('aria-expanded','true');
    const control=$('#filters [name="'+e.target.name+'"]');
    (control.hidden?control.nextElementSibling:control).focus({preventScroll:true});
    window.scrollBy(0,$('#filters').getBoundingClientRect().top-previous);
  }else refresh(true)
 }
 if(e.target.matches('#roll select')){
   if(e.target.name==='city')$('#roll select[name=budget]').closest('.field').outerHTML=factor('budget',budgetLabel(e.target.value),budgetOptions(e.target.value));
   pool()
 }
});
dialog.addEventListener('click',e=>{if(e.target===dialog&&!Account.locked()&&!Reviews.locked()&&!VenuePhotos.locked()){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}});
dialog.addEventListener('close',()=>{if(!dialog.open){clearTimeout(timer);dialog.replaceChildren()}});
Account.boot().then(()=>render());
