'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||'public');
assert(!fs.existsSync(out)||fs.readdirSync(out).length===0,'Choose an empty artifact directory');
fs.mkdirSync(out,{recursive:true});
const emit=(name,s)=>fs.writeFileSync(path.join(out,name),s);
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex').slice(0,14);
const seo=require('./seo.cjs'),paper=seo.publishedPaper();
const apk=read('js/install.js').match(/downloads\/[\w.-]+\.apk/)[0];
const dataBundle='js/data/places.js';
const copy=(from,to)=>{
 if(from===path.join(root,dataBundle))return; // Built from the same five scripts below.
 if(from===path.join(root,'js','paper-en.js'))return emit('js/paper-en.js',paper.webClient);
 // Archive builds stay tracked in git and on the original download host.
 if(from.endsWith('.apk') && from!==path.join(root,apk))return;
 const st=fs.lstatSync(from);assert(!st.isSymbolicLink(),'Unexpected link '+from);
 if(st.isDirectory()){
  fs.mkdirSync(to,{recursive:true});
  for(const name of fs.readdirSync(from))copy(path.join(from,name),path.join(to,name));
 }else if(process.argv.includes('--local'))fs.linkSync(from,to);
 else fs.copyFileSync(from,to);
};
for(const name of fs.readdirSync(root)){
 if(['assets','favicon.ico','favicon.png','venue-photos','downloads','js','site.webmanifest','CNAME','.nojekyll'].includes(name)||/^[\w-]+\.css$|^[0-9a-f]{32}\.txt$/.test(name))
   copy(path.join(root,name),path.join(out,name));
}
emit('catalog-sources.txt',read('catalog-sources.txt'));
const refs=[...read('index.html').matchAll(/(?:src|href)="((?:js\/|assets\/|[\w-]+\.css|site\.webmanifest)[^"?]*)(\?v=[^"]*)?"/g)];
const versions=new Map(refs.map(([,file,version])=>{
 const stamp=sha(fs.readFileSync(path.join(file===dataBundle?root:out,file)));
 return [file+(version||''),file+'?v='+stamp];
}));
// Inject only in public HTML. The Android WebView and standalone local sources stay offline.
const source=read('tools/metrika.html').replace(/\r\n/g,'\n').trim();
const flags=read('index.html').match(/<script>(window\.PORTABLE=[^<]+)<\/script>/);
assert(flags,'Missing gallery configuration');
const metrics=source.match(/<script>([\s\S]+?)<\/script>/)[1];
emit('js/metrics.js',metrics);
// The pixel can sit directly in noscript. Keep its positioning and referrer policy.
const counter=source.replace(/<!-- \/?Yandex\.Metrika counter -->/g,'').trim()
  .replace('<noscript><div>','<noscript>').replace('</div></noscript>','</noscript>')
  .replace(/<script>[\s\S]*?<\/script>/,'<script src="js/metrics.js?v='+sha(metrics)+'"></script>');
// Remove repeated markup from 50k+ static pages. Keep the two large catalog
// dictionaries separately cacheable. Load the selected locale before i18n.js.
const files=[...refs].map(m=>m[1]);
const css=files.filter(f=>f.endsWith('.css'));
const scripts=files.filter(f=>f.endsWith('.js')&&f!=='js/prefs.js');
function bundle(name,files){
  const js=name.endsWith('.js');
  const data=(js?flags[1]+';\n':'')+files.map(f=>fs.readFileSync(path.join(out,f),'utf8').replace(/\r\n/g,'\n')).join(js?'\n;\n':'\n');
  if(js)new (require('node:vm').Script)(data,{filename:name});
  emit(name,data);
  return name+'?v='+sha(data);
}
const style=bundle('guide.css',css);
const split=scripts.indexOf('js/locales.js');
assert(split>0,'Missing locale initializer');
const shared=scripts.slice(0,split),web=bundle('js/guide.js',scripts.slice(split));
const tag=u=>'<script src="'+u+'"></script>';
const url=f=>f+'?v='+sha(fs.readFileSync(path.join(out,f)));
// One cacheable data bundle across all five languages. The two large dictionaries
// use the same lossless encoder and round-trip checks as the Android catalogue.
// Keep the old public entry path valid for previous cached HTML revisions.
const sourceFiles=Object.fromEntries(shared.map(file=>['site/'+file,read(file)]));
require('./compact.cjs').compact(sourceFiles);
const sharedCode=shared.map(file=>{
 const src=sourceFiles['site/'+file];
 if(file===dataBundle||file==='js/data/english.js')return src;
 const i=src.indexOf('=')+1;
 return src.slice(0,i)+JSON.stringify(JSON.parse(src.slice(i).replace(/;\s*$/,'')))+';';
}).join('\n;\n');
new (require('node:vm').Script)(sharedCode,{filename:dataBundle});
emit(dataBundle,sharedCode);
const globalFiles=tag(dataBundle+'?v='+sha(sharedCode));
const languageScripts=Object.fromEntries(['ru','en','es','de','fr'].map(code=>{
 const dict=['es','de','fr'].includes(code)?tag(url('js/data/dict-'+code+'.js')):'';
 return [code,globalFiles+dict+tag(web)];
}));
const release=sha(JSON.stringify(languageScripts)+style+read('tools/landing.cjs')+JSON.stringify([...versions])+read('index.html')+read('tools/seo.cjs')+counter);
const versioned=html=>html.replace(/((?:src|href)=")([^"]+)"/g,(match,pre,url)=>versions.has(url)?pre+versions.get(url)+'"':match);
const count=seo.compile(out,(raw,file)=>{
  if(raw.includes('<meta http-equiv="refresh"'))return raw; // count only the destination
  const lang=file.match(/^(ru|en|de|es|fr)\//)?.[1]||'ru';
  const compact=raw.replace(flags[0],'').replace(/<link rel="stylesheet"[^>]+>\s*/g,'')
    .replace('</head>','<link rel="stylesheet" href="'+style+'"></head>')
    .replace(/<script src="js\/config\.js[^"]*"><\/script>[\s\S]*?<script src="js\/app\.js[^"]*"><\/script>/,()=>languageScripts[lang])
    .replace('href="site.webmanifest"','href="app-'+lang+'.webmanifest"');
  // Omit build-only comments repeated across the static catalogue. Keep
  // the head markers used by IndexNow.
  const html=versioned(compact.replace(/>\n+?(?=<)/g,'>'))
    .replace(/<!--\/?gt-seo-body-->/g,'')
    .replace('<body>',()=>'<body>'+counter);
  if(file!=='404.html')assert(html.includes('js/guide.js?v='),'No UI bundle in '+file);
  assert.equal(html.split('<script src="js/metrics.js?v=').length,2,'Expected one Metrika counter in '+file);
  return html;
},paper);
// The language selector redirects instantly. Count the destination only when JS is on.
require('./landing.cjs')(out,counter.match(/<noscript>.*?<\/noscript>/)[0]);
// Legacy download links in shared messages point to the original archive host.
// Keep a fixed allow-list. Only existing archived packages can be selected.
const archives=fs.readdirSync(path.join(root,'downloads')).filter(name=>/^Gastro-Times-\d+\.\d+\.\d+\.apk$/.test(name)&&'downloads/'+name!==apk).map(name=>'/downloads/'+name);
const fallback=path.join(out,'404.html');
const download='<script>if('+JSON.stringify(archives)+'.includes(location.pathname))location.replace("https://gastrotimes.ru"+location.pathname)</script>';
emit('404.html',fs.readFileSync(fallback,'utf8').replace('</head>',download+'</head>'));
emit('sw.js',read('sw.js').replace('shell-v4a','shell-'+release));
assert(fs.statSync(path.join(out,apk)).size>500000);
const home=fs.readFileSync(path.join(out,'index.html'),'utf8');
assert.equal(read('CNAME').trim(),'gastrotimes.site');
assert(home.includes('rel="canonical" href="https://gastrotimes.site/"'));
for(const tag of read('index.html').match(/<meta name="(?:google-site|yandex)-verification"[^>]+>/g)||[])
  assert(home.includes(tag),'Missing verification meta tag on the home page');
assert(!fs.existsSync(path.join(out,'tools')));
console.log('Public assets verified',count,release,apk);
