'use strict';
// Static pages, live catalogue and Android share the same local edition.
// Food stops, examples, distances and prices follow the published data.
(function(factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else window.GTGuideCopy=factory();
})(function(){
  const local=lang=>(ru,en,es,de,fr)=>({ru,en,es,de,fr})[lang];
  const clean=s=>s.replace(/\s+/g,' ').replace(/\.\.(?=\s|$)/g,'.').replace(/([!?])\.(?=\s|$)/g,'$1').trim();
  const cap=s=>s[0].toUpperCase()+s.slice(1);
  const cityIn=(c,lang)=>lang==='ru'&&c.key==='petersburg'?'в Санкт-Петербурге':c.in;
  const quote=s=>'«'+s.replaceAll('«','„').replaceAll('»','“')+'»';
  const label=(s,lang)=>lang==='ru'?quote(s):s;
  function seed(key){
    let h=0;
    for(const c of key)h=(Math.imul(h,31)+c.codePointAt(0))>>>0;
    return h;
  }
  // Prefer complete thoughts, even if a single name takes most of the space.
  function fit(choices,limit=166){
    const lines=choices.filter(Boolean).map(clean);
    return lines.find(s=>s.length<=limit)||lines.reduce((a,b)=>a.length<=b.length?a:b);
  }
  function options(key,list){
    const entries=list.filter(Boolean),pivot=seed(key)%entries.length;
    return entries.slice(pivot).concat(entries.slice(0,pivot));
  }
  function sentences(text){
    const lines=[];
    let start=0;
    for(const boundary of text.matchAll(/[.!?]\s+(?=[\p{Lu}«¿¡])/gu)){
      const line=text.slice(start,boundary.index+1);
      if(/(?:\b(?:St|Jr|Dr|Mr|Ave|Str|Nr|Bd|Pl)|\d)\.$/.test(line))continue;
      lines.push(line);
      start=boundary.index+boundary[0].length;
    }
    return [...lines,text.slice(start)];
  }
  function city(c,count,feature,lang){
    if(c.searchDescription)return c.searchDescription;
    const t=local(lang),where=cityIn(c,lang);
    const heading=count+t(' ',' to eat ',' para comer ',' ',' ')+where+'. ';
    const text=feature?.text||c.text;
    const details=sentences(text);
    const title=c.name+' — '+count+'. ';
    const question=t('Где поесть ','Where to eat ','¿Dónde comer ','Wo essen ','Où manger ')+where+t('? ','? ','? ','? ',' ? ');
    const fragments=details.filter(s=>s.length>=33&&!/^(?:Then|Afterwards|Après cela|Ensuite|También|Затем|Потом|Здесь|Dort|Dann|Después) /i.test(s));
    const compact=(fragments.length?fragments:details).filter(s=>!/^\d+$/.test(s)).sort((a,b)=>b.length-a.length);
    const pairs=details.slice(1).map((_,i)=>details.slice(0,i+2).join(' ')).reverse();
    return fit([
      heading+text,title+text,c.name+'. '+text,
      ...pairs.flatMap(s=>[heading+s,title+s,c.name+'. '+s]),
      ...compact.flatMap(s=>[heading+s,question+s,title+s,c.name+'. '+s]),heading.trim()
    ]);
  }
  const km=(m,lang)=>(m/1000).toLocaleString(lang,{maximumFractionDigits:1})+(lang==='ru'?' км':' km');
  function walks(c,rows,lang){
    const t=local(lang),location=cityIn(c,lang),name=c.name;
    const trips=rows.map(r=>{
      const metres=r.metres[0]+r.metres[1];
      return {title:r.title,name:label(r.title,lang),time:Math.round(metres/75),metres,km:km(metres,lang)};
    }).sort((a,b)=>a.metres-b.metres);
    if(!trips.length)return '';
    const minutes=t(' мин',' min',' min',' Min.',' min');
    const list=trips.map(r=>r.title+' ('+r.km+')').join(', ');
    const details=trips.map(r=>r.title+' ('+r.time+minutes+')').join(', ');
    const food=t('Гастропрогулки ','Food walks ','Paseos gastronómicos ','Kulinarische Spaziergänge ','Balades gourmandes ')+location;
    const walk=t('Пешие маршруты ','Walking routes ','Rutas a pie ','Spaziergänge ','Itinéraires à pied ')+location;
    const a=trips[0],z=trips[trips.length-1],A=a.name,Z=z.name;
    const choices=[`${food} — ${list}.`,`${walk} — ${details}.`];
    if(a.time<z.time){
      const U=a.time,V=z.time;
      choices.push(...t([
        `${name} пешком. На маршрут ${A} уйдёт около ${U} мин, на ${Z} — ${V} мин без остановок.`,
        `${food}. Время в пути по маршруту ${A} — ${U} мин, по маршруту ${Z} — ${V} мин.`,
        `${cap(location)} на прогулку ${A} стоит отвести ${U} мин ходьбы, на ${Z} — ${V} мин.`,
        `${cap(location)} самый короткий маршрут — ${A} (${a.km}), самый длинный — ${Z} (${z.km}).`
      ],[
        `${name} on foot. Allow ${U} min for ${A} or ${V} min for ${Z}, plus meal breaks.`,
        `Choosing a food walk ${location}? ${A} is ${U} min on foot, ${Z} about ${V} min, excluding stops.`,
        `${A} or ${Z}? Walk times ${location} are ${U} and ${V} min respectively.`,
        `The shortest food walk ${location} is ${A} (${a.km}), the longest ${Z} (${z.km}).`
      ],[
        `${name} a pie. Calcula ${U} min para «${A}» y ${V} min para «${Z}».`,
        `¿Qué ruta elegir ${location}? «${A}» lleva ${U} min y «${Z}», unos ${V} min a pie.`,
        `«${A}» o «${Z}». En estos paseos ${location} caminarás unos ${U} y ${V} minutos, respectivamente.`,
        `${name} a pie. El itinerario corto «${A}» suma ${a.km}, el largo «${Z}», ${z.km}.`
      ],[
        `${name} zu Fuß. Für „${A}“ brauchen Sie rund ${U} Minuten, für „${Z}“ etwa ${V} Minuten.`,
        `Wie lange dauert der Spaziergang ${location}? Bei „${A}“ sind es ${U} Gehminuten, bei „${Z}“ rund ${V}.`,
        `Beim Spaziergang ${location} dauert „${A}“ etwa ${U} Minuten und „${Z}“ rund ${V} Minuten.`,
        `Die kürzeste Tour ${location} ist „${A}“ (${a.km}), die längste „${Z}“ (${z.km}).`
      ],[
        `${name} à pied. Comptez ${U} min pour « ${A} » et ${V} min pour « ${Z} », hors pauses.`,
        `Quelle balade choisir ${location} ? Le circuit « ${A} » demande ${U} minutes de marche et « ${Z} » environ ${V}, hors pauses.`,
        `« ${A} » ou « ${Z} » ? Pour ces balades ${location}, comptez ${U} et ${V} min de marche.`,
        `Le parcours le plus court ${location} est « ${A} » (${a.km}), le plus long « ${Z} » (${z.km}).`
      ]));
    }
    if(a.km===z.km&&choices.length>2)choices.pop();
    const names=trips.map(r=>r.title).join(', ');
    return fit([...options(c.key,choices),`${food} — ${names}.`,`${walk} — ${A} (${a.km}), ${Z} (${z.km}).`,`${food} · ${A} (${a.km}).`]);
  }

  function pricing(lang){
    const t=local(lang),locale={ru:'ru-RU',en:'en-GB',es:'es-ES',de:'de-DE',fr:'fr-FR'}[lang];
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
    return {price,number};
  }

  function route(r,c,plan,lang){
    const t=local(lang),where=cityIn(c,lang),name=c.name;
    const A=label(plan.stops[0].name,lang),B=label(plan.stops[2].name,lang),L=r.title;
    const m=plan.minutes,d=plan.distance;
    const time=t(`${m} мин ходьбы`,`${m} min on foot`,`${m} min a pie`,`${m} Min. Gehzeit`,`${m} min à pied`);
    const food=t('Гастромаршрут','Food walk','Ruta gastronómica','Kulinarischer Spaziergang','Balade gourmande');
    const sight=sentences(r.text)[0],point=label(L,lang);
    const line=t([
      `${name}, ${L}. От старта в ${A} до финиша в ${B} около ${d}.`,
      `${point} ${where}. Старт в ${A}, финиш в ${B} после ${m} мин ходьбы.`,
      `${name} · ${L} · ${d}. Начните в ${A} и завершите прогулку в ${B}.`,
      `${L}, ${name}. Длина маршрута от ${A} до ${B} — ${d}.`,
      `${food} ${where} «${L.replaceAll('«','„').replaceAll('»','“')}» (${d}). Первая остановка — ${A}, последняя — ${B}.`
    ],[
      `${name} · ${L}. Walk ${d} from ${A} to ${B}.`,
      `${L}, ${name}. Start at ${A} and finish at ${B} after about ${m} minutes of walking.`,
      `${food} ${where} — ${L}. This ${d} walk links ${A} and ${B}.`,
      `${L} ${where} · ${d}. From ${A} to ${B}, allow ${time}.`,
      `${name} on foot · ${L}. The route from ${A} to ${B} covers ${d}.`
    ],[
      `${name} · ${L}. Recorre ${d} desde ${A} hasta ${B}.`,
      `${L}, ${name}. De ${A} a ${B} son unos ${time}.`,
      `${food} ${where} — ${L}. Un paseo de ${d} entre ${A} y ${B}.`,
      `${L} ${where} · ${d}. Desde ${A} hasta ${B} hay unos ${time}.`,
      `${name} a pie · ${L}. La ruta de ${A} a ${B} suma ${d}.`
    ],[
      `${name} · ${L}. Der Weg von ${A} bis ${B} ist ${d} lang.`,
      `${L}, ${name}. Von ${A} geht es ${d} weit bis ${B}.`,
      `${food} ${where} – ${L}. Für die ${d} von ${A} bis ${B} brauchen Sie etwa ${m} Minuten.`,
      `${L} ${where} · ${d}. Von ${A} bis ${B} sind es etwa ${m} Gehminuten.`,
      `${name} zu Fuß · ${L}. Die Route verbindet ${A} und ${B} auf ${d}.`
    ],[
      `${name} · ${L}. Parcourez ${d} entre ${A} et ${B}.`,
      `${L}, ${name}. Étapes gourmandes sur ${d} — ${A} et ${B}.`,
      `${food} ${where} — ${L}. Les ${d} du parcours relient ${A} et ${B}.`,
      `${L} ${where} · ${d}. Entre ${A} et ${B}, prévoyez ${time}.`,
      `${name} à pied · ${L}. Prévoyez ${m} minutes de marche entre ${A} et ${B}.`
    ]);
    const active=options(r.id,line.map(s=>lang==='es'?s.replace(/\bde El /g,'del ').replace(/\ba El /g,'al '):s));
    // A concrete detail about the landmark when one fits, otherwise both stops.
    const short=`${L}, ${name} · ${time} · ${d}.`;
    const detail=sight&&sight.length>=31&&!/^(\d|M\. |St\. |Dr\. |ул\. )/.test(sight)&&!sight.includes('…');
    return fit([
      ...(detail?active.map(s=>`${s} ${sight}`):[]),
      detail&&seed(r.id)%4===1&&`${short} ${sight}`,
      ...active,
      `${short} ${A} → ${B}.`,short
    ]);
  }

  // Prefer a cuisine's recognisable dishes where they are actually listed.
  // The shared data gives all five languages the same two venues.
  const signals=[
    [/Georgian/,/khinkali|khachapuri|lobio|pkhali|chashushuli|chakhokhbili|chakapuli|suluguni|kubdari|chkmeruli|satsivi|kharcho/i],
    [/Russian|Siberian/,/shchi|borsch|pelmeni|blini|syrniki|pirog|kulebyaka|olivier|stroganoff|okroshka|stroganina|solyanka|ukha|sturgeon|fish soup|buckwheat/i],
    [/Italian|Roman|Neapolitan|Piedmontese|Pizza/,/pizza|gnocchi|burrata|linguine|spaghetti|raviol|risotto|pasta|lasagn|carbonara|tiramisu|ragù|cacio|tagliatelle|pappardell|vitello|ossobuco|tortellini|fettuccine|focaccia/i],
    [/French|Lyonnaise/,/tarte|tartin|escargot|souffl|onion soup|foie gras|crêpe|crepe|bouillabaisse|confit|sole|quenelle|pâté|tarte tatin|mille[- ]?feuille|île flottante|ratatouille|bourguignon/i],
    [/Japanese|Izakaya|Sushi|Soba|Yakitori|Unagi|Ramen|Tonkatsu|Tempura/,/tuna|tempura|soba|ramen|udon|sushi|sashimi|omakase|kaiseki|wagyu|yakitori|nigiri|miso|tonkatsu|unagi|eel|okonomiyaki|teppanyaki/i],
    [/Tatar|Belarusian|Buryat/,/echpochmak|kystyby|chak.chak|draniki|potato pancake|buuz|buuzy/i],
    [/Uzbek|Tajik|Bukharan|Kazakh/,/plov|pilaf|samsa|lagm[ao]n|beshbarmak|manti|baursak|manty|kazy|shashlik|shurpa/i],
    [/Caucasus|Armenian|Azerbaijani|Turkish|Middle Eastern|Lebanese/,/dolma|keb[ao]b|baklava|lahma|shashlik|mezz?e|hummus|imam bayildi|qutab|pide|menemen|khorovats|falafel/i],
    [/Fish and Seafood/,/fish|salmon|halibut|trout|crab|prawn|shrimp|lobster|octopus|oyster|scallop|mussel|tuna|squid|sardine|bass|cod|turbot|anchov|swordfish|sashimi|seafood/i],
    [/Grill|Meat|Steakhouse|Argentinian/,/steak|beef|lamb|rib|brisket|asado|pork|chop|barbecue|grill/i],
    [/American|British|Southern/,/burger|steak|rib|barbecue|brisket|pie|roast beef|fried chicken|fish and chips|wellington|pudding/i],
    [/Mexican/,/taco|tortilla|mole|pozole|tostada|tamale|enchilada|chilaquiles/i],
    [/Korean/,/kimchi|mandu|bibimbap|bulgogi|galbi|barbecue|tteokbokki|noodle/i],
    [/Thai|Vietnamese|Malaysian|Singaporean/,/noodle|bún|banh|bánh|pho|phở|tom yum|satay|curry|nasi|laksa|pad thai|soup|sticky rice/i],
    [/Chinese|Sichuan|Cantonese|Beijing|Dim Sum|Noodles/,/dumpling|sichuan|peking duck|mapo|wonton|dim sum|noodle|char siu|siu mai|congee|xiaolongbao/i],
    [/Indian/,/curry|tandoor|paneer|masala|biryani|dal |dosa|tikka|naan|korma/i],
    [/Spanish|Catalan|Valencian/,/paella|prawn|tortilla|croquet|iberian|jamón|gazpacho|bravas|tapas|calamari|anchov/i]
  ];
  // The full glossary stays on each restaurant card. Use dish names in lists.
  function shortDish(p,base,lang){
    const t=local(lang),ref=base.dish,original=clean(p.dish).replace(/[.;]+$/,'');
    if(ref==='Lamb shank biryani')return t('Бирьяни с бараньей голяшкой',ref,'Biryani de jarrete de cordero','Biryani mit Lammhaxe','Biryani au jarret d’agneau');
    if(ref==='Lunch of sablefish marinated in white miso')return t('Чёрная треска в белом мисо из обеденного меню','Sablefish in white miso at lunch','Bacalao negro con miso blanco al mediodía','Kohlenfisch in weißem Miso zum Mittagessen','Morue charbonnière au miso blanc à midi');
    if(ref==='Eel with fresh green sansho pepper')return t('Угорь со свежим зелёным перцем сансё',ref,'Anguila con pimienta sansho verde fresca','Aal mit frischem grünem Sansho-Pfeffer','Anguille au poivre sansho vert frais');
    if(/^(?:Dim sum|Tempura|Sashimi|Har gow|Xiaolongbao|Ramen|Pâté en croûte|Nasi lemak|Mandu|Omakase|Khao soi|Soba|Yakitori|Unagi|Udon|Tonkatsu|Bibimbap|Phở|Phở gà|Pho ga|Bánh mì), /i.test(ref)&&!/(?:truffle|grilled chicken|banana leaf|advance|seasonal|nigiri)/i.test(ref)){
      const term=original.split(', ')[0];
      if(term.length>=3&&term.split(' ').length<=4)return term;
    }
    return original;
  }
  function examples(items,lang,shared){
    const norm=s=>s.toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
    const seen=new Set(),pool=[];
    const match=signals.find(([topic])=>topic.test(shared?.topic))?.[1];
    for(const p of items){
      const base=shared?.english[p.id]||p;
      if(!p.name||!p.dish||seen.has(norm(base.name)))continue;
      seen.add(norm(base.name));
      const n=label(p.name,lang),d=shortDish(p,base,lang);
      const reference=base.dish,food=norm(shortDish(base,base,'en'));
      const cost=base.name.length+reference.length+Math.max(0,14-reference.length)*2
        +(/[,·]| — /.test(reference)?9:0)+(/(?:tasting menu|menu of the day|degustation menu|menu chosen|assortment|selection of)/i.test(reference)?24:0)
        -(match?.test(reference)?42:0)+(shared?.chains.has(base.name)?17:0);
      pool.push({p,n,d,food,cost});
    }
    const [x]=pool.sort((a,b)=>a.cost-b.cost);
    if(!x)return [];
    const others=pool.filter(y=>y!==x);
    const score=y=>y.cost+(x.food===y.food?500:0)-(x.p.priceLevel!==y.p.priceLevel?16:0);
    const [y]=others.sort((u,v)=>score(u)-score(v));
    return y&&y.p.priceLevel<x.p.priceLevel?[y,x]:[x,y].filter(Boolean);
  }

  function dishName(s,lang){
    if(lang==='de'||/^(?:[A-Z]\w*[A-Z]|[A-ZÀ-Ü]{2}|[A-Z]\d|«|“|[A-Z][a-z]+’s )/.test(s))return s;
    if(lang==='en'&&/^(?:Napoleon|Adjarian|American|Atlantic|Basque|British|Burgundian|Cajun|Caesar|Canadian|Cantonese|Catalan|Chinese|Danish|Dover|English|European|French|Georgian|Greek|Indian|Italian|Japanese|Korean|Mexican|Neapolitan|New |Peking|Portuguese|Roman|Russian|Sichuan|Spanish|Swiss|Thai|Venetian|Vietnamese|Wagyu)/.test(s))return s;
    if(lang==='ru'&&/^[A-Z]/.test(s))return s;
    return s[0].toLowerCase()+s.slice(1);
  }
  function cuisine(key,title,items,lang,format,search=false,shared){
    const picks=examples(items,lang,shared),t=local(lang);
    const lead=search?title+'. ':'';
    if(!picks.length)return title;
    const [a,b]=picks,A=a.n,X=dishName(a.d,lang);
    const single=`${A} — ${X}.`;
    if(!b)return lead+single;
    const B=b.n,Y=dishName(b.d,lang);
    const same=X.toLowerCase()===Y.toLowerCase();
    const tier=p=>format(p).split(' · ')[0];
    const cost=p=>lang==='de'?tier(p):tier(p).toLocaleLowerCase(lang);
    const first=`${A} (${cost(a.p)})`,last=`${B} (${cost(b.p)})`;
    const price=`${first} — ${X}, ${last} — ${Y}.`;
    const compare=t(
      `В меню ${A} — ${X}, а в ${B} — ${Y}.`,
      `${A} serves ${X}, while ${B} offers ${Y}.`,
      `${A} ofrece ${X} y ${B} sirve ${Y}.`,
      `Bei ${A} gibt es ${X}, bei ${B} ${Y}.`,
      `${A} et ${B} — ${X} chez le premier, ${Y} chez le second.`);
    const focus=t([
      `${a.d} в ${A} или ${Y} в ${B}?`,
      `В ${A} наш выбор — ${X}, в ${B} — ${Y}.`,
      `В ${A} есть ${X}, а в ${B} — ${Y}.`,
      `${a.d} в ${A} и ${Y} в ${B}.`
    ],[
      `${a.d} at ${A} or ${Y} at ${B}?`,
      `Try ${X} at ${A} or ${Y} at ${B}.`,
      `Our picks include ${X} at ${A} and ${Y} at ${B}.`,
      `Look for ${X} at ${A} and ${Y} at ${B}.`
    ],[
      `¿${a.d} en ${A} o ${Y} en ${B}?`,
      `${A} y ${B} — ¿${X} o ${Y}?`,
      `En ${A} puedes probar ${X} y en ${B}, ${Y}.`,
      `En ${A} sirven ${X} y en ${B}, ${Y}.`
    ],[
      `${a.d} bei ${A} oder ${Y} bei ${B}?`,
      `Zwei Empfehlungen – ${X} bei ${A} und ${Y} bei ${B}.`,
      `${A} und ${B} im Vergleich – ${X} oder ${Y}?`,
      `Unsere Auswahl – ${X} bei ${A} und ${Y} bei ${B}.`
    ],[
      `${a.d} chez ${A} ou ${Y} chez ${B} ?`,
      `Deux suggestions — ${X} chez ${A} et ${Y} chez ${B}.`,
      `Au menu chez ${A} — ${X}, chez ${B} — ${Y}.`,
      `À goûter — ${X} chez ${A} et ${Y} chez ${B}.`
    ]);
    const pair=`${A} — ${X}, ${B} — ${Y}.`;
    const joint=t(' и ',' and ',' y ',' und ',' et ');
    const twin=t(`${a.d} есть в меню ${A} и ${B}.`,`${a.d} is on the menu at both ${A} and ${B}.`,
      `${a.d} en las cartas de ${A} y ${B}.`,`${a.d} – bei ${A} und bei ${B}.`,`${a.d} chez ${A} et chez ${B}.`);
    const compact=`${a.d} — ${A}, ${Y} — ${B}.`;
    const fallback=`${A}${joint}${B}.`;
    const natural=s=>!/(chez|de) (?:Le |Les |L’|L'|La |Au |Aux )| de El | a El |[,.] (?:y|and|und) (?:y|and|und) |\.{2}|^.+\?.+\?$/.test(s);
    const full=same?[twin,`${a.d} — ${first}${joint}${last}.`]:[
      ...options(key,[compare,...focus,pair,compact,...(a.p.priceLevel!==b.p.priceLevel?[price]:[])]),
      `${A} — ${X}, ${B} — ${Y}.`
    ];
    const lines=full.filter(natural);
    if(!search&&!same&&a.p.priceLevel!==b.p.priceLevel){
      // The cost belongs to the venue, not to the named dish.
      const band=p=>p.price&&format(p).includes(' · ')?format(p).split(' · ').slice(1).join(' · '):tier(p);
      const priceA=band(a.p),priceB=band(b.p);
      if(a.p.price||b.p.price){
        const fullPrice=`${A} (${priceA}) — ${X}, ${B} (${priceB}) — ${Y}.`;
        if(fullPrice.length<=190)return clean(fullPrice);
      }
      const left=`${a.d} — ${first}`,right=`${Y} — ${last}`;
      const priced=[`${left}, ${right}.`,price,t(
        `В меню ${first} — ${X}, у ${last} — ${Y}.`,
        `Look for ${X} at ${first} and ${Y} at ${last}.`,
        `En ${first} hay ${X} y en ${last}, ${Y}.`,
        `Auf der Karte bei ${first} – ${X}, bei ${last} – ${Y}.`,
        `Au menu chez ${first} — ${X}, chez ${last} — ${Y}.`
      )];
      if(lang==='es'||lang==='fr')return fit([priced[0],...lines],196);
      return fit([...options(key,priced.filter(natural)),...lines],196);
    }
    const short=[single,`${B} — ${Y}.`,fallback,A+'.'];
    return fit([...lines,...short].map(x=>lead+x),search?166:210);
  }
  return {city,route,walks,cuisine,pricing};
});
