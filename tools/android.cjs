'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),zlib=require('node:zlib');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const extra=['es','de','fr'],MiB=1024*1024;
// Keep this normalization in sync with GuideSearch.java. Display names and
// addresses below stay in their original scripts, even when the query folds accents.
const fold={'ß':'ss','œ':'oe','æ':'ae','ł':'l','ø':'o','đ':'d','ı':'i','ё':'е'};
const norm=s=>s.toLowerCase().replace(/[ßœæłøđıё]/gu,c=>fold[c]).normalize('NFD')
  .replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function prepare(site,out){
const root=path.join(out,'assets','site');
const read=f=>fs.readFileSync(path.join(site,f),'utf8').replace(/\r\n/g,'\n');
const write=(file,data)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data)};
const save=(f,data)=>write(path.join(root,f),data);
const json=f=>{const s=read(f);return JSON.parse(s.slice(s.indexOf('=')+1).trim().replace(/;$/,''))};
const patch=(f,edits)=>{
  let s=read(f);
  for(const [a,b] of edits){assert(s.includes(a),'Missing source in '+f+' · '+a);s=s.replaceAll(a,b)}
  save(f,s);
};
const places=json('js/data/places.js'),guide=json('js/config.js');
const city=new Map(guide.cities.map(c=>[c.key,c.name]));
const en=json('js/data/english.js');
const dicts=[en,...extra.map(code=>require(path.join(path.resolve(site),'js/locales.js'))(code,en))];
const index=places.map(p=>{
 assert(/^[a-z0-9_-]+$/.test(p.id)&&city.has(p.city)&&fs.existsSync(path.join(site,'assets/venues',p.id+'.webp')),p.id);
 const latin=en.places[p.id];
 const names=[p.name,latin.name],addresses=[p.address,latin.address];
 const cities=[city.get(p.city),...dicts.map(d=>d.cities[p.city].name)];
 const terms=[...names,...addresses,...cities];
 for(const d of [guide,...dicts]){
   const entry=d===guide?p:d.places[p.id];
   terms.push(entry.dish,entry.cuisine,d.categories[p.cat],entry.note,...entry.features);
 }
 // 12 columns: id, two names, two streets, five cities (ru/en/es/de/fr),
 // normalized names for ranking, and one shared set of search tokens.
 const tokens=[...new Set(norm(terms.join(' ')).split(' '))].join(' ');
 const row=[p.id,...names,...addresses,...cities,norm(names.join(' ')),tokens];
 assert(row.length===12&&row.every(s=>typeof s==='string'&&s.trim()),'Incomplete native search entry '+p.id);
 return row.map(x=>x.replace(/[\n\r\t]/g,' ')).join('\t');
});
write(path.join(out,'assets/search.tsv'),index.join('\n'));
for(const name of fs.readdirSync(site).filter(f=>f.endsWith('.css')))save(name,read(name));
fs.cpSync(path.join(site,'js'),path.join(root,'js'),{recursive:true,filter:f=>path.basename(f)!=='seo.js'});
if(process.env.GT_PAPER_FILE)save('js/paper-en.js',require('./seo.cjs').publishedPaper().client);
for(const lang of extra){
 patch('js/data/dict-'+lang+'.js',[
   ['window.GTDictionary=d;', '(window.GTDictionaries=window.GTDictionaries||{})[d.lang]=d;']
 ]);
}
for(const f of fs.readdirSync(path.join(site,'assets'))){
  if(f==='photos')continue;
  fs.cpSync(path.join(site,'assets',f),path.join(root,'assets',f),{recursive:true});
}
patch('index.html',[
 ['<link rel="icon" href="/favicon.ico">','<link rel="icon" href="assets/icon.svg">'],
 ['<link rel="icon" sizes="120x120" href="/favicon.png">',''],
 ['<script src="js/seo.js?v=4a"></script>',''],
 ['<script src="js/locales.js',extra.map(code=>'<script src="js/data/dict-'+code+'.js"></script>\n').join('')+'<script src="js/locales.js'],
 ['<link rel="manifest" href="site.webmanifest">',''],
 ['<script>window.PORTABLE=true;window.GALLERY_VARIANT="inline";window.MEDIA={}</script>','<script src="js/mobile.js"></script><script src="js/albums.js"></script>']
]);
// Ship the version advertised on the install page inside each signed content update.
// The WebView never fetches a release feed or accepts a download URL from a query.
const version=read('js/install.js').match(/const apk\s*=\s*['"]downloads\/Gastro-Times-(\d+\.\d+\.\d+)\.apk['"]/);
assert(version,'Missing versioned Android download on the install page');
const mobile=read('tools/mobile.js');
assert(mobile.includes('__GT_APK_VERSION__'));
save('js/mobile.js',mobile.replace('__GT_APK_VERSION__',version[1]));
save('js/install.js',"'use strict';const Install={link:()=>'',page:()=>home(),action:()=>{}};\n");
patch('js/core.js',[
 ['your browser','your phone'], ['This browser','The app'],
 ["heading(G.title,gtL('О гиде',\"About the guide\"))","heading(G.title,gtL('О гиде',\"About the guide\"))+GTPhone.about()"],
 ['где вас определил браузер','где вас определил телефон'],
 ['браузер может загрузить','телефон может загрузить'],
 ['в этом браузере','в приложении']
]);
patch('js/account.js',[
 ['in this browser','in the app'],['in your browser','on your device'],
 ['You may need to sign in again after closing the tab.','This device stores an encrypted session. Sign out after use on a shared device.'],
 ['site data','app data'],
 ['в текущем браузере','в приложении'],['в браузере','на устройстве'],
 ['После закрытия вкладки может потребоваться повторный вход.','Здесь сохраняется зашифрованный сеанс входа. На общем устройстве выйдите из профиля после использования.'],
 ['данных сайта','данных приложения']
]);
patch('js/catalog.js',[['в этом браузере','в приложении'],['in this browser','in the app']]);
// The signed index supplies both the viewer and the native image request allowlist.
const albums=Object.create(null),byId=new Map(places.map(p=>[p.id,p]));
for(const folder of fs.readdirSync(path.join(site,'venue-photos')).sort()){
 assert(/^[a-z0-9_-]+\.json$/.test(folder),folder);
 for(const [id,pics] of Object.entries(JSON.parse(read('venue-photos/'+folder)))){
  const p=byId.get(id);
  assert(p&&p.city+'.json'===folder&&!albums[id]&&Array.isArray(pics)&&pics.length===p.onlinePhotos&&pics.length>0&&pics.length<=3,id);
  for(const entry of pics){
   for(const link of entry.slice(0,2)){
    const u=new URL(link);
    assert(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&u.hostname.includes('.')&&
      !/^(?:localhost|.*\.local|.*\.internal|.*\.localhost|[0-9.]+|\[.*\]|appassets\.androidplatform\.net)$/.test(u.hostname),id);
   }
   const img=new URL(entry[0]);img.hash='';
   entry[0]=img.href;
  }
  albums[id]=pics;
 }
}
for(const p of places)assert(!p.onlinePhotos||albums[p.id],p.id);
save('js/albums.js','window.GTAlbums='+JSON.stringify(albums)+';\n');
const photos=json('js/data/photos.js');
for(const img of Object.values(photos).flat()){
 assert(/^assets\/photos\/[^/]+\.webp$/.test(img.file),img.file);
 img.file='https://gastrotimes.site/'+img.file;
}
save('js/data/photos.js','window.PHOTOS='+JSON.stringify(photos)+';\n');
patch('js/cloud-profile.js', [['sessionStorage.', 'GTPhone.session.']]);
patch('js/app.js', [
 ["case 'search':search();","case 'search':GTPhone.request('search',GTLang);"],
 ["case 'share':share(v);","case 'share':{const q=v===current?Object.fromEntries(params):{};delete q.page;GTPhone.request('share',linkURL(v,q,true));}"],
 ["Account.boot().then(()=>render());","Account.boot().then(()=>{render();GTPhone.request('ready',current);GTPhone.offerUpdate()});"]
]);
patch('js/geo.js',[
  ['Your browser','Your phone'],['This browser','This phone'],
  ['Браузер не разрешил доступ к геопозиции.','Нет доступа к геопозиции. Разрешите его в настройках приложения или укажите точку вручную.'],
  ['Браузер не успел','Телефон не успел'],['Этот браузер','Этот телефон'],['точки браузера','точки телефона'],
  ['данным браузера','данным телефона'],['Браузер указал','Телефон указал'],['Браузер не сообщил','Телефон не сообщил'],
  ['Браузер определил','Телефон определил'],['браузеру определить','приложению определить'],['Браузер запоминает','Приложение запоминает']
]);
console.log(index.length,'places',city.size,'cities',Object.values(photos).flat().length,'online images');
const dir=path.join(out,'assets'),files={},images={};
for(const name of fs.readdirSync(dir,{recursive:true}).map(s=>s.replaceAll('\\','/')).sort()){
 const f=path.join(dir,name);
 if(!fs.statSync(f).isFile())continue;
 assert(/^[A-Za-z0-9_.\/-]+$/.test(name)&&!name.includes('..'),name);
 if(name.startsWith('site/assets/')){
  images[name]=digest(fs.readFileSync(f));
 }else{
  assert(/\.(js|css|html|tsv)$/.test(name));
  const content=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
  if(name.endsWith('.js'))new (require('node:vm').Script)(content,{filename:name});
  files[name]=content;
 }
}
const payload=Buffer.from(JSON.stringify({files,images,places:index.length}));
const id=digest(payload);
write(path.join(dir,'baseline.json'),JSON.stringify({id,images}));
return {payload,id};
}
// The .site release has its own v3 feed. Older channels still live on .ru.
async function bundles(site,out,web){
 const {payload}=prepare(site,out);
 const current=JSON.parse(payload),baseline=current.images;
 // v3 clients know every cover by its original path. This also keeps
 // the APK thumbnail available as an immediate offline fallback.
 require('./compact.cjs').compact(current.files);
 assert(Object.keys(current.images).length<=20000,'Too many images for Android v3');
 assert(Object.keys(current.files).length<=256,'Too many files for Android v3');
 new (require('node:vm').Script)(current.files['site/js/mobile.js']);
 const packed=Buffer.from(JSON.stringify(current));
 const compressed=compress(packed);
 fs.writeFileSync(path.join(out,'v3.json'),packed);
 fs.writeFileSync(path.join(out,'assets','baseline.json'),JSON.stringify({id:digest(packed),images:baseline}));
 console.log('Android v3 prepared',packed.length,'bytes, gzip',compressed.length,'bytes');
}
function compress(payload){
 assert(payload.length<=48*MiB,'Android v3 payload exceeds 48 MiB');
 const compressed=zlib.gzipSync(payload,{level:9});
 assert(compressed.length<=16*MiB,'Android v3 download exceeds 16 MiB');
 return compressed;
}
function sign(out,web){
 const payload=fs.readFileSync(path.join(out,'v3.json'));
 const id=digest(payload);
 assert.equal(id,JSON.parse(fs.readFileSync(path.join(out,'assets/baseline.json'))).id);
 const compressed=compress(payload);
 const target=path.join(web,'android','v3');
 const manifest={schema:1,issued:Date.now(),id,sha256:digest(compressed),length:compressed.length};
 // Sign the exact APK advertised in this content release. No circular digest in the APK itself.
 const mobile=JSON.parse(payload).files['site/js/mobile.js'];
 const version=mobile.match(/const release='(\d+\.\d+\.\d+)'/)[1];
 const apk=fs.readFileSync(path.join(web,'downloads','Gastro-Times-'+version+'.apk'));
 assert(apk.length>500000&&apk.length<=128*MiB);
 manifest.apk={version,sha256:digest(apk),length:apk.length};
 const body=Buffer.from(JSON.stringify(manifest));
 const secret=process.env.GASTRO_CONTENT_KEY;
 assert(secret,'Android content signing key required');
 const key=crypto.createPrivateKey({key:Buffer.from(secret,'base64'),format:'der',type:'pkcs8'});
 const signature=crypto.sign('sha256',body,key);
 const pub=crypto.createPublicKey({key:fs.readFileSync(path.join(__dirname,'content_site.der')),format:'der',type:'spki'});
 assert(crypto.verify('sha256',body,pub,signature),'Android content signer mismatch');
 fs.mkdirSync(target,{recursive:true});
 fs.writeFileSync(path.join(target,id+'.bin'),compressed);
 fs.writeFileSync(path.join(target,'latest.json'),JSON.stringify({body:body.toString('base64'),signature:signature.toString('base64')}));
 console.log('Android content v3',id,compressed.length,'bytes');
}
async function release(site,out,web){await bundles(site,out,web);sign(out,web)}
module.exports={prepare,release,bundles,sign};
if(require.main===module){
 const [out,web]=process.argv.slice(2,4).map(f=>path.resolve(f)), mode=process.argv[4];
 if(mode==='--sign')sign(out,web);
 else (mode==='--prepare'?bundles:release)(path.resolve(__dirname,'..'),out,web)
   .catch(err=>{console.error(err);process.exitCode=1;});
}
