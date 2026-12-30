'use strict';
// A single selection for the static page, structured data and the offline guide.
(function(factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else window.GTCityIntro=factory();
})(function(){
  const escape=s=>String(s??'').replace(/[<>"'&]/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  const local=lang=>(ru,en,es,de,fr)=>({ru,en,es,de,fr})[lang]||ru;
  function feature(key,lang){
    const t=local(lang);
    switch(key){
      case 'shymkent':return {
        ids:['shymkent-kamshat-family','shymkent-jeti-tandir','shymkent-madlen-ilyaeva'],
        walk:'shymkent-1',
        text:t('За пловом загляните в «Камшат Family» на проспекте Кунаева. Для прогулки с десертом пройдите через Центральный парк к «Мадлен» на Иляева.',
          'Try plov at Kamshat Family on Kunaev Avenue. For a walk with a sweet finish, cross Central Park to Madlen on Ilyaeva Street.',
          'Prueba el plov en Kamshat Family, en la avenida Kunaev. Para acabar el paseo con un postre, cruza el Parque Central hasta Madlen, en la calle Ilyaeva.',
          'Im Kamshat Family an der Kunaev-Allee gibt es Plow. Für einen Spaziergang mit Dessert geht es durch den Zentralpark zum Madlen in der Ilyaeva-Straße.',
          'Goûtez le plov chez Kamshat Family, avenue Kounaïev. Pour finir la balade sur une note sucrée, traversez le parc central jusqu’au Madlen, rue Iliaïeva.')};
      case 'novosibirsk':return {
        ids:['novosibirsk-03','novosibirsk-36','novosibirsk-14'],walk:'novosibirsk-1',
        text:t('В «СибирьСибирь» на Ленина готовят жарёху с олениной и белыми грибами. Для прогулки возьмите сибирский раф в «Академии кофе» и загляните в сквер Крячкова.',
          'Try pan-fried venison with porcini at SiberiaSiberia on Lenina Street. Pick up a Siberian raf coffee at Akademia Kofe for a walk through Kryachkov Square.',
          'Prueba el venado con boletus en SiberiaSiberia, en la calle Lenina. Pide un café raf siberiano en Akademia Kofe antes de pasear por la plaza Kryachkov.',
          'Im SiberiaSiberia in der Lenina-Straße gibt es gebratenes Rentier mit Steinpilzen. Hol dir einen sibirischen Raf-Kaffee bei Akademia Kofe für den Spaziergang zum Kryachkov-Platz.',
          'Goûtez le renne poêlé aux cèpes chez SiberiaSiberia, rue Lénine. Prenez un café raf sibérien chez Akademia Kofe avant de rejoindre le square Kriatchkov.')};
      case 'bishkek':return {
        ids:['bishkek-frunze','bishkek-faiza-mederova','bishkek-bublik-kievskaya'],walk:'bishkek-1',
        text:t('За бешбармаком отправляйтесь во «Фрунзе» на улице Абдымомунова. Если хочется начать день с прогулки по парку Панфилова, загляните на сырники в «Бублик» на Киевской.',
          'Try beshbarmak at Frunze on Abdymomunov Street. For a morning in Panfilov Park, start with syrniki at Bublik on Kievskaya Street.',
          'Prueba el beshbarmak en Frunze, en la calle Abdymomunov. Antes de pasear por el parque Panfilov, desayuna unos syrniki en Bublik, en la calle Kievskaya.',
          'Probier Beschbarmak bei Frunze in der Abdymomunov-Straße. Starte vor dem Spaziergang durch den Panfilov-Park mit Syrniki bei Bublik in der Kievskaya-Straße.',
          'Goûtez le bechbarmak chez Frunze, rue Abdymomounov. Avant une promenade au parc Panfilov, prenez des syrniki chez Bublik, rue Kievskaïa.')};
    }
  }
  function select(c,list,lang){
    const special=feature(c.key,lang);
    const picks=[];
    // Use real categories. A venue serving breakfast may recommend a dinner dish.
    const add=predicate=>{
      if(picks.length===3)return;
      const p=list.find(p=>predicate(p)&&!picks.some(q=>q.id===p.id||q.name===p.name));
      if(p)picks.push(p);
    };
    if(special)for(const id of special.ids)add(p=>p.id===id);
    for(const category of [7,4,5,8,3,1])add(p=>p.cat===category);
    for(let i=0;i<3&&picks.length<3;i++)add(()=>true);
    return {picks,special:special?.ids.every(id=>picks.some(p=>p.id===id))?special:null};
  }
  function html(c,list,walks,lang,link){
    const {picks,special}=select(c,list,lang),t=local(lang);
    if(!picks.length)return '';
    const city=lang==='ru'&&c.key==='petersburg'?'в Санкт-Петербурге':c.in;
    const heading=t('Где поесть ','Where to eat ','Dónde comer ','Essen gehen ','Où manger ')+city;
    const r=walks.find(r=>r.id===special?.walk)||walks[0];
    const distance=r&&(r.metres[0]+r.metres[1])/1000;
    const foot=r?'<div class="gt-city-walk">'+t('Прогулка','Food walk','Paseo','Spaziergang','Balade')+' · '+
      link('route/'+r.id,r.title,'textlink')+' · '+distance.toLocaleString(lang,{maximumFractionDigits:1})+t(' км',' km',' km',' km',' km')+'</div>':'';
    return '<details class="gt-city-notes"><summary><h2>'+escape(heading)+'</h2></summary>'+
      (special?'<p>'+escape(special.text)+'</p>':'')+'<ul>'+picks.map(p=>'<li>'+link('place/'+p.id,p.name,'textlink')+
      '<span>'+escape(p.dish||p.cuisine)+'</span><small>'+escape(p.address)+'</small></li>').join('')+'</ul>'+foot+'</details>';
  }
  return {html,select};
});
