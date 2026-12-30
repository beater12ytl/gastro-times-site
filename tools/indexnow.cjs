'use strict';
// Run AFTER a successful Pages deployment. Without --send this does no I/O
// beyond reading the artifact and (if present) the previous notification state.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

const host = 'gastrotimes.site';
const origin = 'https://' + host;
const publicKey = '0dfaa895efdd7997248e670cd8fe3f70';
const keyLocation = origin + '/' + publicKey + '.txt';
const endpoint = 'https://yandex.com/indexnow';
const hash = data => createHash('sha256').update(data).digest('hex');
const validURL = url => typeof url === 'string' && url.length <= 2048 &&
  url.startsWith(origin + '/') && /^\/(?:[a-z0-9_-]+\/)*$/.test(url.slice(origin.length));
const check = (condition, message) => {if (!condition) throw new Error(message);};

// seo.cjs writes controlled, escaped HTML. Track the per-page metadata, schema,
// readable text, links and media in <main>. Ignore the navigation, footer,
// CSS classes, layout attributes and script bundle shared by every page.
function semantic(value) {
  return value.trim().replace(/\s+/g,' ')
    .replace(/((?:^|\/)(?:assets|downloads)\/[^\s"'?#]+?)\.(?:[a-f0-9]{8,64}|v\d+(?:\.\d+)*)\.(?=[a-z0-9]+(?:[?#]|$))/gi,'$1.')
    .replace(/(\.(?:webp|avif|jpe?g|png|gif|svg|mp4|webm|apk|css|m?js))\?[^#\s"']*/gi,'$1');
}
function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/\s([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)]
    .map(([,name,,value])=>[name.toLowerCase(),semantic(value)]));
}
function pageHash(html, url) {
  const head = html.match(/<!--gt-seo-head-->([\s\S]*?)<!--\/gt-seo-head-->/)?.[1];
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  check(head && main, 'Missing generated page content');
  const title = head.match(/<title>([\s\S]*?)<\/title>/i)?.[1];
  const canonical = [...head.matchAll(/<link\b[^>]*>/gi)].map(m=>attributes(m[0]))
    .filter(link=>link.rel === 'canonical');
  check(title && canonical.length===1 && canonical[0].href===url,'Sitemap and canonical URL disagree');
  const alternates = [...head.matchAll(/<link\b[^>]*>/gi)].map(m=>attributes(m[0]))
    .filter(link=>link.rel === 'alternate' && link.hreflang).map(link=>[link.hreflang,link.href]).sort();
  const tags = [...head.matchAll(/<meta\b[^>]*>/gi)].map(m=>{
    const a=attributes(m[0]);
    return [a.name || a.property,a.content];
  }).sort();
  const schema = [...head.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/gi)]
    .filter(m=>attributes(m[1]).type==='application/ld+json')
    .map(m=>JSON.parse(m[2]));
  const content = main.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
    .replace(/<([\w-]+)\b[^>]*>/g,(tag,name)=>{
      const attrs = attributes(tag);
      const data = ['href','src','srcset','alt','title','aria-label','datetime','poster','itemprop']
        .filter(k=>k in attrs).map(k=>[k,attrs[k]]);
      return '<'+name+(data.length ? JSON.stringify(data) : '')+'>';
    }).replace(/>\s+</g,'><').trim();
  return hash(JSON.stringify([url,title,tags,schema,content,alternates],(_,value)=>{
    if (typeof value === 'string') return semantic(value);
    if (!value || Array.isArray(value) || typeof value !== 'object') return value;
    return Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]]));
  }));
}

const locales=['ru','en','de','es','fr'];
const locations=xml=>[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
function readMaps(root){
  const read=name=>fs.readFileSync(path.join(root,name));
  const sitemap=read('sitemap.xml'), xml=sitemap.toString();
  const maps=new Map([['sitemap.xml',sitemap]]);
  const expected=locales.map(lang=>origin+'/sitemap-'+lang+'.xml');
  const children=locations(xml);
  check(/<\/sitemapindex>\s*$/.test(xml)&&children.length===expected.length&&expected.every(url=>children.includes(url)),'Incomplete sitemap index');
  const urls=[origin+'/'];
  for(const lang of locales){
    const file='sitemap-'+lang+'.xml', bytes=read(file),child=bytes.toString(),links=locations(child);
    check(/<\/urlset>\s*$/.test(child)&&links.includes(origin+'/'+lang+'/')&&links.length<=50000&&links.length===(child.match(/<url(?:\s|>)/g)||[]).length&&links.every(x=>validURL(x)&&x.startsWith(origin+'/'+lang+'/')),'Incomplete sitemap '+file);
    maps.set(file,bytes);urls.push(...links);
  }
  check(new Set(urls).size===urls.length,'Invalid or duplicate URL');
  return {sitemap,maps,urls};
}
function scan(root) {
  const {sitemap,maps,urls}=readMaps(root);
  const pages = new Map();
  for (const url of urls) {
    const file = path.join(root,url.slice(origin.length+1),'index.html');
    const text=fs.readFileSync(file,'utf8');
    pages.set(url,url===origin+'/'?hash(text):pageHash(text,url));
  }
  return {sitemap,maps,pages};
}
function previous(file) {
  if (!fs.existsSync(file)) return new Map();
  const state = JSON.parse(fs.readFileSync(file,'utf8'));
  check(state?.version===1 && state.host===host && state.pages &&
    typeof state.pages==='object' && !Array.isArray(state.pages),'Invalid cached state');
  const old = new Map(Object.entries(state.pages));
  for (const [url,digest] of old) {
    check(validURL(url) && typeof digest==='string' && /^[a-f0-9]{64}$/.test(digest),'Invalid cached page');
  }
  return old;
}
function diff(old,pages) {
  const added=[],changed=[],removed=[];
  for (const [url,digest] of pages) {
    if (!old.has(url)) added.push(url);
    else if (old.get(url)!==digest) changed.push(url);
  }
  for(const url of old.keys()) if (!pages.has(url)) removed.push(url);
  return {added,changed,removed};
}

async function verifyDeployment(maps, revision, request) {
  const load = async (url,attempt) => {
    const response = await request(url+'?gt_index='+revision+'-'+attempt,{
      cache:'no-store',redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(15000)
    });
    if (response.status!==200) throw new Error('Public artifact unavailable');
    return Buffer.from(await response.arrayBuffer());
  };
  // Allow the Pages CDN a brief propagation delay. No POST retries here.
  for(let attempt=0;attempt<4;attempt++){
    if(attempt) await new Promise(resolve=>setTimeout(resolve,2000*attempt));
    try {
      const [key,...live]=await Promise.all([load(keyLocation,attempt),...[...maps.keys()].map(file=>load(origin+'/'+file,attempt))]);
      if (key.toString('utf8').trim()===publicKey && [...maps.values()].every((data,i)=>hash(data)===hash(live[i]))) return;
    } catch { /* do not print any response text */ }
  }
  throw new Error('Live ownership key or sitemap could not be verified');
}

// Keep just the sitemap and page digests between jobs, never article text.
// The previous live sitemap lets us report removals even after cache expiry.
async function pack(root,request){
  const {maps,pages}=scan(root);
  // During the initial domain setup there may be no DNS, certificate or sitemap.
  // Never block a Pages deployment on the availability of the prior artifact.
  // The last accepted state remains the primary record of removed URLs.
  let removed=[];
  try {
    const response=await request(origin+'/sitemap.xml?before='+Date.now(),{
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)
    });
    if(response.ok){
      const xml=await response.text();
      if(/<\/sitemapindex>\s*$/.test(xml)){
        const files=locations(xml).filter(x=>locales.some(l=>x===origin+'/sitemap-'+l+'.xml'));
        for(const uri of files){
          const res=await request(uri+'?before='+Date.now(),{redirect:'error',signal:AbortSignal.timeout(20000)});
          if(res.ok)removed.push(...locations(await res.text()).filter(u=>validURL(u)&&!pages.has(u)));
        }
      } else if(/<\/urlset>\s*$/.test(xml))
        removed=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]).filter(u=>validURL(u)&&!pages.has(u));
    }
  } catch { console.log('No previous sitemap available. Using the last accepted state.'); }
  const target=path.resolve('index-data');
  check(!target.startsWith(root+path.sep)&&target!==root,'Keep snapshot outside artifact');
  fs.mkdirSync(target,{recursive:true});
  for(const [file,bytes] of maps)fs.writeFileSync(path.join(target,file),bytes);
  fs.writeFileSync(path.join(target,'digests.json'),JSON.stringify({version:1,host,pages:Object.fromEntries(pages)}));
  fs.writeFileSync(path.join(target,'removed.json'),JSON.stringify(removed));
  console.log('Prepared',pages.size,'URLs and',removed.length,'removed pages');
}
async function run(args, request=globalThis.fetch) {
  check((args.length===1 || (args.length===2 && ['--send','--pack','--send-packed'].includes(args[1]))) &&
    args[0] && !args[0].startsWith('-'),'Usage: node tools/indexnow.cjs <dir> [--send|--pack|--send-packed]');
  const packed=args[1]==='--send-packed',send=args[1]==='--send'||packed;
  const root = path.resolve(args[0]);
  if(args[1]==='--pack')return pack(root,request);
  const file = path.resolve(process.env.GT_INDEX_STATE || path.join(root,'..','.gt-indexnow-state.json'));
  const relative = path.relative(root,file);
  check(relative.startsWith('..'+path.sep) || path.isAbsolute(relative),'Keep GT_INDEX_STATE outside the deployed artifact');
  const {maps,urls:expected,pages}=packed?{...readMaps(root),pages:previous(path.join(root,'digests.json'))}:scan(root);
  const old=previous(file);
  if(packed){
    const urls=expected;
    check(pages.has(origin+'/')&&urls.length===pages.size&&new Set(urls).size===urls.length&&urls.every(u=>pages.has(u)),'Incomplete sitemap');
    for(const url of JSON.parse(fs.readFileSync(path.join(root,'removed.json'),'utf8'))){
      check(validURL(url)&&!pages.has(url),'Invalid cached removal');
      if(!old.has(url))old.set(url,'');
    }
  }
  const {added,changed,removed}=diff(old,pages);
  const urls=[...added,...changed,...removed];
  const summary={mode:send?'send':'dry-run',pages:pages.size,added:added.length,changed:changed.length,removed:removed.length,batches:Math.ceil(urls.length/10000)};
  console.log('IndexNow',JSON.stringify(summary));
  if(!send) return summary;

  const state=JSON.stringify({version:1,host,pages:Object.fromEntries(pages)});
  try{
    await verifyDeployment(maps,hash(state).slice(0,20),request);
  }catch(error){
    if(!packed||!process.env.GITHUB_OUTPUT||old.size)throw error;
    console.log('::notice::IndexNow pending DNS and HTTPS. Run the workflow again when the new domain serves this deployment.');
    return summary;
  }
  if(!urls.length) return summary;
  for(let i=0;i<urls.length;i+=10000){
    // Space the first large import and open a fresh connection per batch.
    // Retry transport errors once. A returned HTTP error always stops this run.
    if(i>0)await new Promise(resolve=>setTimeout(resolve,5000));
    const body=JSON.stringify({host,key:publicKey,keyLocation,urlList:urls.slice(i,i+10000)});
    let response;
    for(let attempt=0;attempt<2;attempt++){
      try{
        response=await request(endpoint,{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
          headers:{'Content-Type':'application/json; charset=utf-8','Connection':'close'},body
        });
        break;
      }catch(error){
        if(attempt)throw error;
        await new Promise(resolve=>setTimeout(resolve,6000));
      }
    }
    await response.body?.cancel();
    check([200,202].includes(response.status),'IndexNow HTTP '+response.status);
    console.log('IndexNow batch',1+i/10000,'HTTP',response.status);
  }
  // An unsuccessful run leaves the previous cache intact for the next job.
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const tmp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,state+'\n',{flag:'wx'});
  fs.renameSync(tmp,file);
  if(packed&&process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'accepted=true\n');
  return summary;
}
if(require.main===module)run(process.argv.slice(2)).catch(error=>{
  const message=String(error.message);
  console.error(/^IndexNow HTTP \d{3}$|^Usage:|^Invalid (cached|or duplicate)|^Keep GT_INDEX_STATE|^Incomplete sitemap$|^Live ownership|^Missing generated|^Sitemap and canonical/.test(message)
    ? message : 'IndexNow failed while reading the artifact, verifying deployment or sending changes.');
  process.exitCode=1;
});
module.exports={run,scan,diff,pageHash};
