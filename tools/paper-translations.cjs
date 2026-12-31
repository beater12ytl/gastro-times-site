'use strict';
const {createHash}=require('node:crypto');
const {gunzipSync}=require('node:zlib');
const scheduled=process.env.GT_JOURNAL_LOCALIZED
  ? JSON.parse(gunzipSync(Buffer.from(process.env.GT_JOURNAL_LOCALIZED,'base64'),{maxOutputLength:1024*1024}))
  : {};
function fingerprint(id,edition) {
  return createHash('sha256').update(JSON.stringify([id,edition.title,edition.paragraphs,edition.captions])).digest('hex');
}
// Match only the version of a public story that was translated. For a scheduled
// edition, first require the server to release the corresponding English copy.
module.exports=function localizedArticles(lang, news, editions) {
 const managed=require('./journal.json')[lang]||{};
 const out={};
 for(const p of news){
   const item=managed[p.id];
   if(item&&item.changed===p.changed&&item.captions.length===p.media.length){
     out[p.id]=item;
     continue;
   }
   const e=editions[p.id];
   if(!e||e.changed!==p.changed)continue;
   const attached=p.translations?.[lang];
   if(attached?.changed===p.changed&&attached.captions.length===p.media.length){
     out[p.id]=attached;
     continue;
   }
   const pending=scheduled[fingerprint(p.id,e)]?.[lang];
   if(pending&&pending.captions.length===p.media.length)out[p.id]={...pending,changed:p.changed};
 }
 return out;
};
module.exports.fingerprint=fingerprint;
