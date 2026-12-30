"use strict";
// City lists share the catalogue search terms and sort order. A field keeps its real
// form control, so keyboard navigation and a change of city follow the same path.
const GuideChoice=(()=>{
 const cityField=k=>k==='city'||k==='chooseCity';
 const walksIn=key=>GTUI.routeCount(GTLang,routeCounts.get(key));
 let panel;
 function close(){
  if(!panel?.open)return false;
  panel.close();panel.remove();panel=null;
  return true;
 }
 function sync(select){
  const field=select.closest('.gt-choice-field');
  if(!field)return;
  const label=select.selectedOptions[0]?.textContent||'';
  $('.gt-choice-value',field).textContent=label;
  const number=$('.gt-item-count',field);
  if(number)number.textContent=walksIn(select.value);
  field.classList.toggle('set',!!select.value);
  $('button',field).setAttribute('aria-label',$('.gt-choice-caption',field).textContent+' · '+label+(number?' · '+number.textContent:''));
 }
 function field(k,title,options,value,markup){
  if(!cityField(k)&&k!=='geoAddress'&&(!['cuisine','tag'].includes(k)||options.length<10))
   return '<label class="field '+(value?'set':'')+'"><span>'+title+'</span>'+markup+icon('down',15)+'</label>';
  const text=options.find(([id])=>String(id)===String(value))?.[1]||options[0][1];
  const control=markup.replace('<select ','<select hidden ');
  const number=k==='chooseCity'&&/^routes?\//.test(current)&&routeCounts.has(value)?walksIn(value):'';
  return '<div class="field gt-choice-field'+(value?' set':'')+'"><span class="gt-choice-caption">'+title+'</span>'+control+
    '<button type="button" class="gt-choice-open" data-action="pick-field" aria-haspopup="dialog" aria-label="'+safe(title+' · '+text+(number?' · '+number:''))+'">'+
    icon('search',17)+'<b class="gt-choice-value">'+safe(text)+'</b>'+(number?'<small class="gt-item-count">'+number+'</small>':'')+icon('down',15)+'</button></div>';
 }
 function row(c,totals){
  const number=totals===routeCounts?walksIn(c.key):count((totals||cityCounts).get(c.key));
  return '<span class="gt-city-text"><b>'+safe(c.name)+'</b><small>'+safe(regionOf(c))+'</small></span><small class="gt-item-count">'+number+'</small>';
 }
 function options(current,all,quizStep=false,totals=null){
  const choice=(value,body)=>'<button type="button" class="gt-choice-item" '+(value?'data-city-key="'+safe(value)+'"':'data-city-all')+
    (value===current?' aria-current="true"':'')+(quizStep?' data-action="answer"':' data-pick')+' data-value="'+safe(value)+'">'+body+'</button>';
  const order=orderedCities(cityOrder,totals);
  return (all?choice('',safe(all)):'')+order.map(c=>choice(c.key,row(c,totals))).join('');
 }
 function quizCities(current){
  return '<div class="gt-quiz-cities">'+citySearch()+'<div class="gt-choice-list" data-city-list>'+options(current,gtL('Все города','All cities'),true)+'</div></div>';
 }
 function directory(section){
  const map=section==='map',filters={};
  if(map)for(const k of ['q','cat','tag','cuisine','mood','budget'])if(params.get(k))filters[k]=params.get(k);
  const title=map?gtL('Карта заведений','Restaurant map'):gtL('Гастрономические маршруты','Food walks');
  const lead=map?gtL('Выберите город, чтобы посмотреть заведения на карте.','Choose a city to see places on the map.'):
    gtL('Выберите город для прогулки с остановками в кафе и ресторанах.','Choose a city for a walk with stops at cafés and restaurants.');
  const walks=section==='routes',totals=walks?routeCounts:cityCounts;
  return heading(G.title,title,lead)+'<section class="cities gt-directory">'+citySearch(true,walks)+
    '<div class="gt-directory-list" data-city-list>'+orderedCities(cityOrder,totals).map((c,i)=>{
      const label=picture(c.art,'gt-city-mini','',i>5)+row(c,totals)+icon('down',15);
      return link(section+'/'+c.key,label,'gt-directory-item',filters).replace('<a ','<a data-city-key="'+c.key+'" ');
    }).join('')+'</div></section>';
 }
 function open(button){
  close();
  const field=button.closest('.gt-choice-field'),select=$('select',field);
  const city=cityField(select.name);
  const walks=city&&!!select.closest('.city-jump[data-path="routes"]');
  const title=city?gtL('Выберите город','Choose a city'):$('.gt-choice-caption',field).textContent;
  const search=city?citySearch(true,walks):'<div class="gt-option-search"><label>'+icon('search',18)+
    '<input type="search" autocomplete="off" class="ym-disable-keys" placeholder="'+safe(gtL('Поиск','Search'))+'" aria-label="'+safe(title)+'"></label>'+
    '<small role="status" hidden>'+gtL('Совпадений нет','No matches')+'</small></div>';
  const all=select.options[0]?.value===''?select.options[0].textContent:'';
  let totals=walks?routeCounts:null;
  const collection=select.closest('[data-collection="1"]');
  if(collection){
   totals=new Map(cities.map(c=>[c.key,0]));
   for(const p of selection(collection.dataset.path.split('/')[1]))totals.set(p.city,totals.get(p.city)+1);
  }
  const rows=city?options(select.value,all,false,totals):Array.from(select.options).map(o=>
   '<button class="gt-choice-item" type="button" data-pick data-value="'+safe(o.value)+'"'+
   (o.selected?' aria-current="true"':'')+'>'+safe(o.textContent)+'</button>').join('');
  const d=panel=document.createElement('dialog');
  d.className='gt-choice-popup ym-hide-content ym-disable-clickmap';
  d.setAttribute('aria-labelledby','choice-title');
  d.innerHTML='<button class="ico x" type="button" aria-label="'+safe(gtL('Закрыть','Close'))+'">'+icon('close')+'</button>'+
   '<h2 id="choice-title">'+safe(title)+'</h2>'+search+'<div class="gt-choice-list" '+(city?'data-city-list':'')+'>'+rows+'</div>';
  const list=$('.gt-choice-list',d),input=$('input',d);
  if(totals)list.cityTotals=totals;
  if(!city){
   input.oninput=()=>{
    const terms=normalize(input.value).split(' ').filter(Boolean);
    let shown=0;
    for(const item of list.children){
      const tokens=normalize(item.textContent+' '+item.dataset.value);
      item.hidden=!!terms.length&&(!item.dataset.value||!terms.every(t=>tokens.includes(t)));
      if(!item.hidden)shown++;
    }
    $('small',d).hidden=shown>0;list.scrollTop=0;
   };
  }
  d.addEventListener('click',e=>{
   const item=e.target.closest('[data-pick]');
   const bounds=d.getBoundingClientRect();
   const outside=e.target===d&&(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom);
   if(e.target.closest('.x')||outside){close();return}
   if(!item)return;
   const value=item.dataset.value;
   close();
   if(value===select.value)return;
   select.value=value;sync(select);
   select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  d.addEventListener('close',()=>{d.remove();if(panel===d)panel=null},{once:true});
  document.body.append(d);
  d.showModal();
  input.focus({preventScroll:true});
 }
 // Search stays local to the list, including inside the mood quiz and phone menu.
 document.addEventListener('keydown',e=>{
  if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||!['Enter','ArrowDown','ArrowUp'].includes(e.key))return;
  const search=e.target.closest('.gt-city-search,.gt-option-search');
  const box=search?.parentElement||e.target.closest('.gt-choice-popup,.gt-quiz-cities,.gt-directory');
  if(!box||search&&e.target.tagName!=='INPUT')return;
  const matches=$$('button[data-pick],button[data-action="answer"],a[data-city-key],details[data-city-key]',box)
    .filter(x=>!x.hidden&&(!x.hasAttribute('data-city-all')||!e.target.value));
  if(!matches.length)return;
  if(e.key==='Enter'){
    if(search&&matches.length===1&&matches[0].tagName!=='DETAILS'){e.preventDefault();matches[0].click()}
    return;
  }
  const i=matches.indexOf(e.target);
  if(!search&&i<0)return;
  e.preventDefault();
  if(e.key==='ArrowUp'&&i===0){$('input',box)?.focus();return}
  matches[search?(e.key==='ArrowDown'?0:matches.length-1):Math.min(i+(e.key==='ArrowDown'?1:-1),matches.length-1)]?.focus();
 });
 return {field,open,close,sync,directory,quizCities};
})();
