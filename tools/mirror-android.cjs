'use strict';
// Existing APKs trust the original signing key and update server. Mirror both
// complete signed releases, without giving a second workflow the signing key.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const assert=require('node:assert/strict');
const origin='https://gastrotimes.ru/';
const pub=crypto.createPublicKey({type:'spki',format:'der',key:fs.readFileSync(path.join(__dirname,'content_key.der'))});
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const isSha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

async function download(relative,maxSize,digest,request){
  for(let n=0;;n++){
    try{
      const response=await request(origin+relative,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(90000)});
      assert.equal(response.status,200,'Could not load '+relative+' (HTTP '+response.status+')');
      const chunks=[];
      let length=0;
      for await(const chunk of response.body){
        length+=chunk.byteLength;
        assert(length<=maxSize,'Oversized file '+relative);
        chunks.push(chunk);
      }
      const bytes=Buffer.concat(chunks);
      if(digest)assert.equal(sha(bytes),digest,'Hash mismatch for '+relative);
      return bytes;
    }catch(error){
      if(n===2)throw error;
      await new Promise(resolve=>setTimeout(resolve,1500*(n+1)));
    }
  }
}

async function mirror(web,request=fetch){
  const write=(file,bytes)=>{
    const dest=path.join(web,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,bytes);
  };
  const assets=new Map(),packs=[];
  for(const channel of ['v2','v1']){
    const dir='android/'+channel+'/';
    const raw=await download(dir+'latest.json',16384,null,request);
    const signed=JSON.parse(raw);
    const body=Buffer.from(signed.body,'base64');
    assert(crypto.verify('sha256',body,pub,Buffer.from(signed.signature,'base64')),'Android signature mismatch');
    const m=JSON.parse(body);
    assert(m.schema===1&&isSha(m.id)&&isSha(m.sha256)&&Number.isSafeInteger(m.length)&&m.length>0&&m.length<=8*1024*1024);
    if(channel==='v2'){
      const version=fs.readFileSync(path.join(web,'js/install.js'),'utf8').match(/downloads\/Gastro-Times-(\d+\.\d+\.\d+)\.apk/)[1];
      const apk=fs.readFileSync(path.join(web,'downloads/Gastro-Times-'+version+'.apk'));
      assert.deepEqual(m.apk,{version,length:apk.length,sha256:sha(apk)},'Release differs from signed APK');
    }
    const pack=await download(dir+m.id+'.bin',m.length,m.sha256,request);
    assert.equal(pack.length,m.length);
    const uncompressed=zlib.gunzipSync(pack,{maxOutputLength:24*1024*1024});
    assert.equal(sha(uncompressed),m.id);
    const content=JSON.parse(uncompressed);
    assert(content.places>0&&Object.keys(content.images).length>0);
    for(const [key,digest] of Object.entries(content.images)){
      assert(/^site\/assets\/(?:[\w-]+\/)*[\w-]+\.(?:webp|png|svg|jpe?g)$/.test(key)&&isSha(digest));
      const file=key.slice(5);
      if(assets.has(file))assert.equal(assets.get(file),digest,'Inconsistent Android images');
      assets.set(file,digest);
    }
    packs.push({dir,raw,id:m.id,pack});
  }
  const queue=[];
  for(const [file,digest] of assets){
    if(/^assets\/(?:phone|legacy)-art\/(?:sheet|art)-[0-9a-f]{24}\.svg$/.test(file)){
      queue.push([file,digest]);
      continue;
    }
    const source=fs.readFileSync(path.join(web,file));
    assert.equal(sha(source),digest,'Site asset differs from the signed app: '+file);
  }
  async function worker(){
    while(queue.length){
      const [file,digest]=queue.shift();
      write(file,await download(file,2*1024*1024,digest,request));
    }
  }
  await Promise.all([worker(),worker(),worker(),worker()]);
  for(const {dir,raw,id,pack} of packs){
    write(dir+id+'.bin',pack);
    write(dir+'latest.json',raw);
  }
  console.log('Verified APK,',packs.length,'Android bundles and',assets.size,'shared assets');
}
module.exports=mirror;
if(require.main===module)mirror(path.resolve(process.argv[2]||'public')).catch(e=>{
  console.error('Android mirror:',e.message.slice(0,200));
  process.exitCode=1;
});
