'use strict';
// Generate search copy at release time, from the public revision only. A title
// supplied by the editor and a strong first paragraph are the preferred inputs.
const assert=require('node:assert/strict');
const overrides=require('./paper-search.json');
const {forLanguage}=require('../js/paper.js');
const languages=['ru','en','es','de','fr'];
const clean=v=>String(v||'').replace(/https?:\/\/\S+/gi,'').replace(/\s+/g,' ').trim();
const norm=s=>clean(s).normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\d]+/gu,' ').trim();
const trimTitle=s=>s.replace(/[.。]+$/u,'').trim();
const complete=s=>/[.!?…»”]$/u.test(s)?s:s+'.';
const ends=s=>s&&!/…$|\.{3}$|[,;:—–-]$/.test(s);
const windows=s=>{
  const w=norm(s).split(' ');
  return w.slice(7).map((_,i)=>w.slice(i,i+8).join(' '));
};
function candidates(post,edition,lang,segmenter,parsePhoto){
  const h=clean(edition?.title||post.title);
  const captions=edition?.captions||post.media.map(m=>parsePhoto(m.caption,'').caption);
  const paragraphs=(edition?.paragraphs||String(post.body||'').split(/\n+/))
    .map(clean).filter(s=>s&&norm(s)!==norm(h));
  // A German date such as “10. Januar” or “1. bis 10. Januar” is one phrase.
  const split=s=>{
    const pieces=[];
    for(const {segment} of segmenter.segment(s)){
      if(lang==='de'&&/\b\d{1,2}\.$/.test(pieces.at(-1)||'')&&/^(?:bis\b|(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b)/i.test(segment))
        pieces[pieces.length-1]+=' '+clean(segment);
      else pieces.push(clean(segment));
    }
    return pieces.filter(ends);
  };
  const groups=paragraphs.map(split);
  const sentences=groups.flat();
  const photos=captions.map(clean).filter(ends);
  const heading=h||sentences[0]||photos[0]||['Фотозаметка','Photo story','Fotografía','Fotostrecke','En images'][languages.indexOf(lang)];
  const fragments=[...split(heading),...heading.split(/\s+[—–|·]\s+|[,;:]\s+/u)]
    .filter(s=>norm(s).length>=16);
  // Keep the main topic when the headline is long. A caption is a last resort.
  const clauses=sentences.flatMap(s=>s.split(/\s+[—–|·]\s+|[,;:]\s+/u))
    .filter(s=>/^\p{Lu}/u.test(s)&&norm(s).length>=24);
  const titles=[heading,...fragments,...clauses,...photos].map(trimTitle)
    .filter(s=>ends(s)&&s.length<=70&&norm(s).length>=8&&!/^\p{L}+\s+\d{4}$/u.test(s));
  const stamp=new Date(post.created).toLocaleString(lang,{timeZone:'Europe/Moscow',dateStyle:'medium',timeStyle:'short'});
  const backup=['Газета','Journal','Revista','Magazin','Journal'][languages.indexOf(lang)]+' · '+stamp;
  const titlesWithDate=[...titles,heading].map(s=>s+' · '+stamp).filter(v=>v.length<=70);
  const titleOptions=[...new Set([...titles,...titlesWithDate,backup])];
  const summaries=[];
  for(const portions of groups){
    let joined='';
    for(const sentence of portions){
      const combined=joined?joined+' '+sentence:sentence;
      if(combined.length>165)break;
      joined=combined;
    }
    if(joined)summaries.push(complete(joined));
  }
  for(const s of [...sentences,...photos,...clauses])summaries.push(complete(s));
  const descriptive=s=>s.length<=167&&ends(s)&&norm(s)!==norm(heading);
  const together=[...sentences,...photos].filter(s=>norm(s)!==norm(heading))
    .map(s=>complete(heading)+' '+complete(s)).filter(descriptive);
  const ordered=[...new Set(summaries.filter(descriptive))];
  const descriptionOptions=[
    ...ordered.filter(s=>s.length>=84),...together,...ordered,
    ...[...ordered,heading].map(s=>s+' · '+stamp).filter(s=>s.length<=167),
    complete(heading.length<=165?heading:backup)
  ];
  return {titleOptions,descriptionOptions,stamp};
}
// A pair of photo notes can share both the same caption and the same minute.
function fallback(options,used,stamp,limit){
  const base=options.find(v=>v.length+stamp.length+10<=limit&&!v.includes(stamp))||'Gastro Times';
  for(let i=1;;i++){
    const alt=base+' · '+stamp+(i===1?'':' ('+i+')');
    if(!used.has(norm(alt)))return alt;
  }
}
function generate(news,localized,active){
  const result={};
  for(const {id,changed} of news)result[id]={changed};
  // loadPaper returns newest first. Adding an article must not rewrite earlier previews.
  const oldestFirst=news.slice().reverse();
  for(const lang of languages){
    const segmenter=new Intl.Segmenter(lang,{granularity:'sentence'});
    const {parsePhoto}=forLanguage(lang);
    const titles=new Set(),descriptions=new Set(),seen=new Set();
    const fresh=s=>windows(s).every(chunk=>!seen.has(chunk));
    for(const post of oldestFirst){
      const {id,changed}=post;
      if(!active[id].includes(lang))continue;
      const reviewed=overrides[id]?.changed===changed?overrides[id][lang]:null;
      const item=reviewed||(post.search?.changed===changed?post.search?.[lang]:null);
      if(item){
        assert(typeof item.title==='string'&&item.title.trim()&&item.title.length<=70&&
          typeof item.description==='string'&&item.description.trim()&&item.description.length<=167&&ends(item.description)&&
          !/https?:\/\//i.test(item.title+item.description),'Invalid Journal snippet for '+lang+' '+id);
      }
      const {titleOptions,descriptionOptions,stamp}=candidates(post,localized[lang]?.[id],lang,segmenter,parsePhoto);
      if(item){
        titleOptions.unshift(item.title);
        descriptionOptions.unshift(item.description);
      }
      const title=titleOptions.find(s=>!titles.has(norm(s)))||fallback(titleOptions,titles,stamp,70);
      const available=descriptionOptions.filter(s=>norm(s)!==norm(title)&&!descriptions.has(norm(s)));
      const description=available.find(fresh)||available[0]||fallback(descriptionOptions,descriptions,stamp,167);
      result[id][lang]={title,description};
      titles.add(norm(title));
      descriptions.add(norm(description));
      for(const seq of windows(description))seen.add(seq);
    }
  }
  return result;
}
module.exports={generate};
