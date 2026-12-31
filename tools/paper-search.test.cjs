'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generate}=require('./paper-search.cjs');
const date='2026-03-19T07:00:00Z';
const make=(id,props={})=>({id,created:date,changed:date,title:'Рынок в центре города',body:'',media:[],...props});
function build(news,editions={}){
  const active=Object.fromEntries(news.map(p=>[p.id,['ru',...Object.keys(editions).filter(l=>editions[l][p.id])]]));
  return generate(news,editions,active);
}
test('uses the lead and headline in each actual edition and skips navigation links',()=>{
  const text='Дорога от театра до рынка занимает пять минут. У входа в павильон продают свежую выпечку с вишней.';
  const post=make('a',{body:text+'\n\nhttps://gastrotimes.site/ru/place/test/'});
  const localized={};
  for(const [lang,title,lead] of [
    ['en','Market near the theatre','Walk five minutes from the theatre to find cherry pastries near the entrance to the indoor market.'],
    ['es','El mercado junto al teatro','A cinco minutos del teatro, los puestos de la entrada del mercado venden dulces rellenos de cereza.'],
    ['de','Der Markt am Theater','Nur fünf Minuten vom Theater entfernt duftet es am Eingang der Markthalle nach frischem Kirschgebäck.'],
    ['fr','Le marché près du théâtre','À cinq minutes du théâtre, vous trouverez des pâtisseries aux cerises à l’entrée du marché couvert.']
  ])localized[lang]={a:{title,paragraphs:[lead],captions:[]}};
  const {a}=build([post],localized);
  assert.deepEqual(a.ru,{title:post.title,description:text});
  for(const [l,{a:edition}] of Object.entries(localized))
    assert.deepEqual(a[l],{title:edition.title,description:edition.paragraphs[0]});
  assert.deepEqual(Object.keys(build([post]).a),['changed','ru']);
});
test('distinguishes stories with a repeated headline and an overlapping lead without changing an older snippet',()=>{
  const common='Первые киоски у центральной площади открываются задолго до девяти утра.';
  const old=make('first',{body:common+' Затем начинает работать кондитерская.'});
  const next=make('next',{title:'РЫНОК В ЦЕНТРЕ ГОРОДА!',body:common+' Дальше идут пекарни.\n\nКак найти кофейню у вокзала? За крытой галереей сверните к реке, у моста будет летняя терраса.'});
  const {first}=build([old]);
  const pair=build([next,old]);
  assert.deepEqual(pair.first,first);
  assert.notEqual(pair.next.ru.title,first.ru.title);
  assert.match(pair.next.ru.description,/кофейню/);
  assert.ok(!pair.next.ru.description.includes(common));
});
test('respects the exact revision of a reviewed suggestion',()=>{
  const ru={title:'Куда пойти после театра',description:'После спектакля можно успеть на рынок и в пекарню.'};
  const p=make('x',{body:'Вход со стороны набережной.',search:{ru,changed:date}});
  assert.deepEqual(build([p]).x.ru,ru);
  p.changed='2026-03-20T07:00:00Z';
  assert.equal(build([p]).x.ru.title,p.title);
  assert.doesNotMatch(build([p]).x.ru.description,/спектакля/);
});
test('keeps German ordinal dates together when a sentence has to be omitted',()=>{
  const lead='An der Promenade startet ein Winterspaziergang entlang der festlich geschmückten Stände am Fluss.';
  const paragraph=lead+' Vom 1. bis 10. Januar 2027 findet am anderen Ufer ein großes Familienfest mit Musik und Theater statt.';
  const {a}=build([make('a')],{de:{a:{title:'Ein Spaziergang am Fluss',paragraphs:[paragraph],captions:[]}}});
  assert.equal(a.de.description,lead);
});
test('same-minute photo notes do not reuse metadata or expose image credits',()=>{
  const media=[{caption:'Спелая вишня в корзине. Автор. Уменьшено, WebP. https://commons.wikimedia.org/wiki/File:Fruit.jpg https://creativecommons.org/licenses/by-sa/3.0/'}];
  const result=Object.values(build(Array.from({length:5},(_,i)=>make('photo'+i,{media,title:''}))));
  for(const [key,limit] of [['title',70],['description',167]]){
    const choices=result.map(x=>x.ru[key]);
    assert.equal(new Set(choices).size,result.length);
    for(const text of choices){
      assert.ok(text&&text.length<=limit);
      assert.doesNotMatch(text,/https?:|WebP|Автор|commons/i);
    }
  }
});
test('scheduled translations reach the HTML and browser for the public revision only',async t=>{
  const fs=require('node:fs'),path=require('node:path');
  const folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'journal-'));
  const prev=process.env.GT_PAPER_FILE;
  t.after(()=>{
    if(prev===undefined)delete process.env.GT_PAPER_FILE;
    else process.env.GT_PAPER_FILE=prev;
    for(const f of ['public.json','public.json.revision']){
      const file=path.join(folder,f);
      if(fs.existsSync(file))fs.unlinkSync(file);
    }
    fs.rmdirSync(folder);
  });
  process.env.GT_PAPER_FILE=path.join(folder,'public.json');
  const id='00000000-0000-4000-8000-000000000001',future='00000000-0000-4000-8000-000000000002';
  const story=make(id,{body:'На рынке продают свежие вишни.'});
  const copy=(title,body)=>({title,paragraphs:[body],captions:[]});
  const edition={...copy('Market in the city centre','The market sells fresh cherries.'),changed:date,translations:{
    de:copy('Markt im Stadtzentrum','Auf dem Markt gibt es frische Kirschen.'),
    es:copy('Mercado en el centro','El mercado vende cerezas frescas.'),
    fr:copy('Marché du centre-ville','On trouve des cerises fraîches au marché.')
  }};
  const mock=async url=>{
    const route=url.split('/').pop();
    const data={
      gt_paper_revision:id,gt_paper:{total:1,items:[story],signed:false,owner:false},
      gt_paper_editions:{[id]:edition,[future]:{...edition,title:'Unreleased draft'}}
    };
    return Response.json(data[route]);
  };
  const publish=async()=>{
    await require('./paper.cjs').main('fetch',mock);
    const out=require('./seo.cjs').publishedPaper();
    assert.doesNotMatch(out.webClient,/Unreleased draft/);
    assert.ok(!out.search[future]);
    return out;
  };
  const released=await publish();
  assert.deepEqual(released.articleLangs[id],['ru','en','es','de','fr']);
  assert.equal(released.search[id].es.title,edition.translations.es.title);
  assert.ok(released.webClient.includes(edition.translations.de.title));
  story.changed='2026-03-19T13:00:00Z';
  const updated=await publish();
  assert.deepEqual(updated.articleLangs[id],['ru']);
  assert.ok(!updated.webClient.includes(edition.translations.de.title));
});
