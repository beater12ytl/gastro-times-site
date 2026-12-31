'use strict';
const fs=require('node:fs'),path=require('node:path');
const origin='https://gastrotimes.site';
const languages={
  ru:['Русский','Гид по ресторанам, кафе и пекарням в городах мира.','Все места','Мой паспорт','Избранное'],
  en:['English','A guide to restaurants, cafés and bakeries around the world.','All places','My passport','Favourites'],
  es:['Español','Guía de restaurantes, cafeterías y panaderías de todo el mundo.','Todos los lugares','Mi pasaporte','Favoritos'],
  de:['Deutsch','Restaurants, Cafés und Bäckereien in aller Welt entdecken.','Alle Lokale','Mein Reisepass','Favoriten'],
  fr:['Français','Un guide des restaurants, cafés et boulangeries du monde entier.','Toutes les adresses','Mon passeport','Favoris']
};
function choose(){
  const supported=['ru','en','es','de','fr'];
  let choice;
  try { choice=localStorage.getItem('gt.lang') }catch{}
  const url=new URL(location.href);
  const launch=url.searchParams.get('gt-launch');
  if(supported.includes(launch)){
    if(!supported.includes(choice))choice=launch;
    url.searchParams.delete('gt-launch');
  }
  if(!supported.includes(choice)){
    choice=[...(navigator.languages||[]),navigator.language||''].map(l=>l.toLowerCase().split(/[-_]/)[0]).find(l=>supported.includes(l))||'en';
  }
  location.replace('/'+choice+'/'+url.search+url.hash);
}
function landing(out,noScriptCounter){
  const emit=(f,s)=>fs.writeFileSync(path.join(out,f),s);
  const items=Object.entries(languages);
  const title='Gastro Times · International restaurant guide';
  const description='Explore restaurant guides, local dishes and food walks by city. Read Gastro Times in English, Spanish, French, German and Russian.';
  const website={'@context':'https://schema.org','@type':'WebSite','@id':origin+'/#site',url:origin+'/',
    name:'Gastro Times',alternateName:['GastroTimes','Гастротаймс','Гастро Таймс'],inLanguage:Object.keys(languages),
    description,publisher:{'@type':'Organization','@id':origin+'/#publisher',name:'Gastro Times',url:origin+'/',logo:origin+'/assets/brand/app-512.png'}};
  const manifest=JSON.parse(fs.readFileSync(path.join(out,'site.webmanifest'),'utf8'));
  for(const [lang,[name,description,...labels]] of items){
    const clone={...manifest,lang,description,start_url:'/?gt-launch='+lang,shortcuts:manifest.shortcuts.map((shortcut,i)=>({
      ...shortcut,name:labels[i],url:'/?gt-launch='+lang+'&'+shortcut.url.slice(3)
    }))};
    emit('app-'+lang+'.webmanifest',JSON.stringify(clone));
  }
  emit('index.html',[
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>'+title+'</title>',
    '<meta name="description" content="'+description+'">',
    '<meta property="og:url" content="'+origin+'/"><meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Gastro Times"><meta property="og:title" content="'+title+'">',
    '<meta property="og:description" content="'+description+'">',
    '<meta property="og:image" content="'+origin+'/assets/cafe.webp"><meta property="og:image:alt" content="A street café in the Gastro Times restaurant guide">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<script type="application/ld+json">'+JSON.stringify(website)+'</script>',
    '<link rel="canonical" href="'+origin+'/"><link rel="alternate" hreflang="x-default" href="'+origin+'/">',
    ...items.map(([l])=>'<link rel="alternate" hreflang="'+l+'" href="'+origin+'/'+l+'/">'),
    '<link rel="icon" href="/favicon.ico"><link rel="icon" href="/favicon.png" sizes="120x120" type="image/png"><link rel="apple-touch-icon" href="/assets/brand/touch-180.png"><link rel="manifest" href="/site.webmanifest">',
    '<script>('+choose.toString()+')()</script>',
    '<style>body{display:grid;place-items:center;min-height:90vh;background:#f9f6ec;color:#29241d;text-align:center}main{width:min(90vw,540px)}h1{font:italic 3.2rem Georgia,serif}nav{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}a{color:inherit;border:1px solid #aa9880;border-radius:4px;padding:.9em;font:1rem system-ui}a:hover,a:focus{color:white;background:#9c3627}</style></head>',
    '<body>'+noScriptCounter+'<main><h1>Gastro Times</h1><p>'+description+'</p><nav aria-label="Choose a language">',
    ...items.map(([l,[n]])=>'<a lang="'+l+'" hreflang="'+l+'" href="/'+l+'/">'+n+'</a>'),
    '</nav></main></body></html>'
  ].join('\n'));
  // Serve the ownership tag in the initial HTML, before the language redirect.
  const mitgo='<meta name="mitgo-verification" content="b9e790ea-fb98-48be-aa78-e00044f9c77b" />';
  for(const file of ['index.html',...items.map(([lang])=>lang+'/index.html')]){
    const html=fs.readFileSync(path.join(out,file),'utf8');
    const page=html.replace(/(<head>\s*<meta charset="utf-8"\s*\/?>)/i,'$1\n'+mitgo);
    if(!page.split('</head>')[0].includes(mitgo)||page.split(mitgo).length!==2)
      throw Error('Invalid Mitgo verification tag in '+file);
    emit(file,page);
  }
  // Old shared .site links and incoming references to the original Russian pages.
  const xml=fs.readFileSync(path.join(out,'sitemap-ru.xml'),'utf8');
  for(const [,url] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)){
    const u=new URL(url);
    if(u.origin!==origin||!/^\/ru\/(?:[a-z0-9_-]+\/)*$/.test(u.pathname))throw Error('Unsafe old path');
    const old=u.pathname.slice(4);
    if(!old)continue;
    const dir=path.join(out,old);
    fs.mkdirSync(dir,{recursive:true});
    emit(old+'index.html',redirect(u.pathname,url));
  }
  const places=JSON.parse(fs.readFileSync(path.join(__dirname,'..','js/data/places.js'),'utf8').replace(/^\s*window.PLACES\s*=\s*/,'').replace(/;\s*$/,''));
  for(const p of places)if(p.slug){
    const target='/ru/place/'+p.slug+'/';
    const old='place/'+p.id+'/';fs.mkdirSync(path.join(out,old),{recursive:true});
    emit(old+'index.html',redirect(target,origin+target));
  }
}
function redirect(to,url){
 return '<!doctype html><meta charset=utf-8><title>Gastro Times</title><link rel="canonical" href="'+url+'"><script>location.replace("'+to+'"+location.search+location.hash)</script><meta http-equiv="refresh" content="0;url='+to+'"><a href="'+to+'">Gastro Times</a>';
}
module.exports=landing;
