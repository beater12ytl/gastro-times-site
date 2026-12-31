"use strict";
const VenuePhotos=(()=>{
 const cloud=window.GTCloud;
 const request=(op,data={})=>cloud.request('reviews',{op,...data});
 const drafts=new WeakMap();
 const restaurant=gtL('От заведения','From the venue');
 const submitLabel=gtL('Отправить фото от заведения','Submit venue photos');
 const add=gtL('Прикрепить фото','Attach photos');
 const remove=gtL('Убрать фото','Remove photo');
 const queueLabel=gtL('Модерация фото','Photo moderation');
 const rights=gtL('У меня есть права на эти фото. Разрешаю показать их в галерее заведения.','I have the rights to these photos and agree to their publication in the venue gallery.');
 const labels={
  photoLimit:gtL('Лимит загрузки исчерпан. Попробуйте позже.','Upload limit reached. Try again later.'),
  photoInvalid:gtL('Не удалось принять фото. Проверьте формат и размер.','Unable to accept this photo. Check the file type and size.'),
  photoGone:gtL('Фото уже удалено или рассмотрено. Обновите список.','This photo has been removed or reviewed. Refresh the list.'),
  photoDuplicate:gtL('Такое фото уже добавлено. Уберите повтор.','This photo has already been added. Remove the duplicate.')
 };
 const message=key=>labels[key]||labels.photoInvalid;
 const caption=f=>f.author?gtL('Из отзыва','From a review')+' · '+f.author:restaurant;
 const cache=new Map();
 let observer,albumData,moderating=false,inboxBusy=false,submitting=false,loginVenue='';
 let reads=0;
 const jobs=[];
 function drain(){
   while(jobs.length&&reads<3){
    reads++;
    const job=jobs.shift();
    job().finally(()=>{reads--;drain()});
   }
 }
 function image(id){
   if(!cache.has(id)){
    const loaded=new Promise((resolve,reject)=>{
     jobs.push(async()=>{
      try{
       const data=await cloud.photo(id);
       if(typeof data.jpeg!=='string'||!data.jpeg.startsWith('/9j/'))throw Error(message());
       resolve('data:image/jpeg;base64,'+data.jpeg);
      }catch(err){reject(err)}
     });
     drain();
    });
    cache.set(id,loaded);
    loaded.catch(()=>{if(cache.get(id)===loaded)cache.delete(id)});
    if(cache.size>42)cache.delete(cache.keys().next().value);
   }
   return cache.get(id);
 }
 async function preview(img){
   if(!img.isConnected)return;
   try{
    const src=await image(img.dataset.vp);
    if(!img.isConnected)return;
    img.src=src;
    await img.decode();
    img.closest('.pending')?.classList.remove('pending');
    const card=img.closest('.vp-item');
    if(card)$('[data-action="vp-approve"]',card).disabled=false;
   }catch{
    if(!img.isConnected)return;
    img.alt=gtL('Фото недоступно','Photo unavailable');
    img.closest('.pending')?.classList.remove('pending');
   }
 }
 function observe(root){
   if(!root)return;
   if(!observer&&window.IntersectionObserver)observer=new IntersectionObserver(entries=>{
     for(const e of entries)if(e.isIntersecting){
       observer?.unobserve(e.target);preview(e.target);
     }
   },{rootMargin:'180px'});
   for(const img of $$('img[data-vp]:not([src])',root)){
     if(observer)observer.observe(img);else preview(img);
   }
 }
 function thumb(id,alt){
   return `<button type="button" class="photo-print pending" data-action="vp-open" data-value="${safe(id)}" aria-label="${safe(gtL('Открыть фото ','Open photo ')+alt)}">
    <img alt="${safe(alt)}" data-vp="${safe(id)}" draggable="false"></button>`;
 }
 function review(r){
   if(r.hidden||!r.photos?.length)return '';
   return `<div class="vp-strip" data-venue="${safe(r.venue)}" data-credit="${safe(r.signature)}">${r.photos.map((id,i)=>thumb(id,r.signature+' · '+(i+1))).join('')}</div>`;
 }
 function section(place){
   if(!cloud)return '';
   return `<div class="vp-section ym-hide-content" data-venue="${safe(place.id)}">
     <div class="vp-public"></div>
     ${btn('vp-submit',icon('camera',18)+submitLabel,'textlink vp-suggest',place.id)}</div>`;
 }
 function renderAlbum(){
   const root=$('.vp-public',main),data=albumData;
   if(!data||!root)return;
   const offset=$('.vp-scroller',root)?.scrollLeft||0;
   root.innerHTML=data.photos.length?`
    <div class="vp-bar"><h3>${gtL('Фото гостей и заведения','Guest and venue photos')}</h3>
     ${btn('vp-expand',icon('focus',17)+gtL('Развернуть','Expand'),'textlink')}</div>
    <div class="vp-scroller photo-row">${data.photos.map((f,i)=>`<div class="vp-print">${thumb(f.id,caption(f)+' · '+(i+1))}
      <div><small>${safe(caption(f))}</small>${moderating?btn('vp-remove',gtL('Удалить','Delete'),'textlink',f.id):''}</div></div>`).join('')}</div>
    ${data.more?btn('vp-more',gtL('Ещё фото','More photos'),'textlink'):''}`:'';
   const row=$('.vp-scroller',root);
   if(row)row.scrollLeft=offset;
   observe(root);
 }
 function album(s,data){
   albumData={venue:s.id,photos:data.gallery||[],more:data.morePhotos};
   renderAlbum();
 }
 function moderator(){
   moderating=true;
   renderAlbum();
 }
 async function morePhotos(button){
   const data=albumData;
   if(!data||button.disabled)return;
   button.disabled=true;
   try{
     const r=await request('photoAlbum',{venue:data.venue,offset:data.photos.length});
     if(data!==albumData)return;
     const seen=new Set(data.photos.map(f=>f.id));
     data.photos.push(...r.gallery.filter(f=>!seen.has(f.id)));
     data.more=r.morePhotos;
     renderAlbum();
     const firstNew=$$('.vp-print',main)[seen.size];
     if(firstNew)$('button',firstNew).focus();
   }catch(e){toast(e.message)}
   finally{button.disabled=false}
 }
 function open(button){
   const strip=button.closest('.vp-strip'),card=button.closest('.vp-item');
   const place=find(strip?.dataset.venue||card?.dataset.venue||albumData?.venue);
   if(!place||(!strip&&!card&&!albumData))return;
   const photos=strip?$$('[data-vp]',strip).map(el=>({id:el.dataset.vp,author:strip.dataset.credit})):
    card?[{id:button.dataset.value}]:albumData.photos;
   if(!photos.length)return;
   const index=Math.max(0,photos.findIndex(f=>f.id===button.dataset.value));
   // Preload the selected image before the other pictures in this batch.
   image(photos[index].id).catch(()=>{});
   const start=Math.floor(index/12)*12;
   Gallery.shared(place,photos.slice(start,start+12).map(f=>({kind:caption(f),read:()=>image(f.id)})),index-start);
 }
 // A canvas export keeps the visible orientation and discards camera metadata.
 async function prepare(file){
   if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>12*1024*1024||!file.size)throw Error(message());
   const src=URL.createObjectURL(file),img=new Image();
   try{
    img.src=src;
    await img.decode();
    const w=img.naturalWidth,h=img.naturalHeight;
    if(w*h>52000000||Math.min(w,h)<32)throw Error();
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
    for(const [edge,quality] of [[1440,.83],[1280,.77],[1120,.72],[960,.68],[800,.6],[600,.55]]){
     const ratio=Math.min(1,edge/Math.max(w,h));
     canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
     if(Math.min(canvas.width,canvas.height)<32)throw Error();
     ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(img,0,0,canvas.width,canvas.height);
     const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
     if(data?.startsWith('/9j/')&&data.length<=262144)return data;
    }
    throw Error();
   }catch{throw Error(message())}
   finally{URL.revokeObjectURL(src)}
 }
 function attach(form,ids=[]){
   if(!cloud)return;
   const box=document.createElement('div'),venue=form.id==='vp-form';
   box.className='vp-picker';
   box.innerHTML=`<div class="vp-choices"></div>
    <div class="vp-controls">${btn('vp-pick',icon('camera',18)+add,'btn')}<span aria-live="polite"></span></div>
    <input type="file" class="ym-disable-keys" accept="image/jpeg,image/png,image/webp" multiple hidden>
    <small>${gtL('До 3 фото · JPG, PNG или WebP · до 12 МБ каждое','Up to 3 photos · JPG, PNG or WebP · 12 MB each')}</small>
    <label class="vp-check" hidden><input type="checkbox" class="ym-disable-keys"><span>${venue?gtL('Я представляю это заведение.','I represent this venue.')+' ':''}${rights}</span></label>`;
   const error=$('.gt-error',form);
   error.before(box);
   const chooser=$('input[type=file]',box),permit=$('input[type=checkbox]',box),pick=$('button',box),submit=$('[type=submit]',form);
   const draft={list:ids.map(id=>({id})),busy:false,permit,venue};
   drafts.set(form,draft);
   function refresh(){
    const choices=$('.vp-choices',box);
    choices.innerHTML=draft.list.map((f,i)=>`<div>${f.id?`<img data-vp="${safe(f.id)}" alt="">`:`<img src="data:image/jpeg;base64,${f.jpeg}" alt="">`}${btn('vp-discard',icon('close',17),'vp-discard',i,remove+' '+(i+1))}</div>`).join('');
    observe(choices);
    $('.vp-controls span',box).textContent=draft.busy?gtL('Готовим фото…','Preparing photos…'):draft.list.length+' / 3';
    pick.disabled=draft.busy||draft.list.length===3;
    submit.disabled=draft.busy;
    permit.required=venue||draft.list.some(f=>f.jpeg);
    permit.closest('label').hidden=!permit.required;
    if(!permit.required)permit.checked=false;
   }
   box.onclick=e=>{
    const button=e.target.closest('button');
    if(!button||draft.busy||button.disabled)return;
    if(button===pick){chooser.click();return}
    if(button.dataset.action==='vp-discard'){
      draft.list.splice(+button.dataset.value,1);
      error.textContent='';refresh();pick.focus();
    }
   };
   chooser.onchange=async()=>{
    const files=[...chooser.files];chooser.value='';
    if(!files.length||draft.busy)return;
    if(files.length+draft.list.length>3){error.textContent=gtL('Можно добавить не более трёх фото.','You can attach up to three photos.');return}
    draft.busy=true;error.textContent='';refresh();
    try{
     const prepared=[];
     for(const file of files){
       const jpeg=await prepare(file);
       if([...draft.list,...prepared].some(f=>f.jpeg===jpeg))throw Error(message('photoDuplicate'));
       prepared.push({jpeg});
     }
     draft.list.push(...prepared);
    }catch(e){error.textContent=e.message}
    finally{draft.busy=false;refresh()}
   };
   refresh();
 }
 function selection(form){
   const d=drafts.get(form);
   if(!d)return {};
   if(d.busy)return null;
   if(d.venue&&!d.list.length){
    $('.gt-error',form).textContent=gtL('Сначала выберите фото.','Choose a photo first.');
    return null;
   }
   if(d.permit.required&&!d.permit.checked){d.permit.reportValidity();return null}
   return {photos:d.list.map(f=>f.id||f.jpeg),rights:d.permit.checked};
 }
 function suggest(id){
   const place=find(id);
   if(!place||!cloud)return;
   const title=`<div class="eyebrow">${restaurant}</div><h2>${safe(place.name)}</h2><p class="hint">${safe(cityOf(place.city).name)} · ${safe(place.address)}</p>`;
   if(!Account.logged()){
    popup(title+`<p>${gtL('Представляете заведение? Войдите или зарегистрируйтесь, чтобы отправить снимки на проверку редакции.','Represent this venue? Sign in or register to submit photos for editorial review.')}</p>
     <div class="row">${btn('vp-login',gtL('Войти','Sign in'),'btn primary',id)}${btn('vp-register',gtL('Зарегистрироваться','Sign up'),'btn',id)}</div>`,'gt-review-dialog vp-dialog');
    return;
   }
   popup(title+`<form id="vp-form" class="ym-disable-submit" data-id="${safe(id)}">
    <label for="vp-contact">${gtL('Рабочая почта заведения','Venue email address')}</label>
    <input type="email" name="contact" id="vp-contact" required maxlength="200" autocomplete="email" class="ym-disable-keys" placeholder="team@restaurant.com">
    <p class="hint">${gtL('Почту увидит только редакция. Фотографии появятся в галерее после одобрения.','Only the editorial team will see your email. Photos appear in the gallery after approval.')}</p>
    <p role="alert" class="gt-error"></p>
    <button class="btn primary" type="submit">${gtL('Отправить на модерацию','Submit for review')}</button>
   </form>`,'gt-review-dialog vp-dialog');
   const form=$('#vp-form',dialog);
   attach(form);
   form.onsubmit=async e=>{
    e.preventDefault();
    if(submitting)return;
    const data=selection(form);
    if(!data)return;
    submitting=true;
    const controls=$$('button, input',dialog);
    const enabled=controls.filter(el=>!el.disabled);
    enabled.forEach(el=>el.disabled=true);
    const error=$('.gt-error',form);
    error.textContent='';
    try{
     await request('photoSubmit',{venue:id,contact:form.elements.contact.value.trim(),...data});
     if(!form.isConnected)return;
     dialog.close();
     toast(gtL('Фото отправлены на модерацию','Photos submitted for review'));
    }catch(err){error.textContent=err.message}
    finally{enabled.forEach(el=>el.disabled=false);submitting=false}
   };
 }
 function afterLogin(){
   const id=loginVenue;
   loginVenue='';
   if(id&&current==='place/'+id)suggest(id);
 }
 function inboxHeader(n){
   return btn('vp-queue',icon('camera',19)+queueLabel+' <span>'+Number(n)+'</span>','btn vp-badge');
 }
 function mount(){
   observer?.disconnect();cache.clear();moderating=false;albumData=null;
   $('.vp-public',main)?.replaceChildren();
   if(current!=='place/'+loginVenue)loginVenue='';
   const box=$('#vp-inbox',main);
   if(box&&cloud&&Account.logged()){
    request('photoStatus').then(data=>{
     if(!box.isConnected||!data.owner)return;
     box.hidden=false;
     box.innerHTML=inboxHeader(data.pending);
    }).catch(()=>{});
   }
 }
 async function inbox(){
   if(inboxBusy)return;
   const box=$('#vp-inbox',main);
   if(!box||box.hidden)return;
   inboxBusy=true;
   popup(`<div class="eyebrow">Gastro Times</div><h2>${queueLabel}</h2><div class="vp-list" aria-live="polite"></div>`,'vp-queue');
   const root=$('.vp-list',dialog);
   try{
    const data=await request('photoQueue');
    if(!root.isConnected)return;
    box.innerHTML=inboxHeader(data.pending);
    root.innerHTML=(data.items.length?`<p class="hint">${gtL('На проверке','Awaiting review')} · ${data.pending}</p>`:
       `<p>${gtL('Все заявки рассмотрены.','All submissions have been reviewed.')}</p>`)+data.items.map(f=>{
      const place=find(f.venue);
      const name=place?place.name+' · '+cityOf(place.city).name:f.venue;
      return `<article data-venue="${safe(f.venue)}" class="vp-item">
       ${thumb(f.id,name)}
       <div><h3>${safe(name)}</h3><p>${safe(place?.address)}</p>
       <small>${safe(f.contact)} · ${safe(new Date(f.created).toLocaleDateString(GTLocale))}</small>
       <div class="row"><button type="button" class="btn primary" data-action="vp-approve" data-value="${safe(f.id)}" disabled>${icon('check',18)}${gtL('Одобрить','Approve')}</button>
       ${btn('vp-reject',gtL('Отклонить','Reject'),'btn',f.id)}</div></div></article>`;
    }).join('')+btn('vp-queue',icon('renew',18)+gtL('Обновить список','Refresh list'),'textlink');
    observe(root);
   }catch(e){root.innerHTML=`<p class="gt-error">${safe(e.message)}</p>`+btn('vp-queue',gtL('Повторить','Try again'),'textlink')}
   finally{inboxBusy=false}
 }
 async function decide(action,id,b){
   if(inboxBusy)return;
   const approve=action==='vp-approve',live=action==='vp-remove';
   if(!approve&&!confirm(live?gtL('Удалить фото из галереи?','Remove this photo from the gallery?'):gtL('Отклонить и удалить это фото?','Reject and delete this photo?')))return;
   const list=b.closest('.vp-list'),card=b.closest('.vp-item');
   const enabled=$$('button:not(:disabled)',card||b.parentElement);
   enabled.forEach(el=>el.disabled=true);
   inboxBusy=true;
   let reload=false;
   try{
    await request(approve?'photoApprove':'photoRemove',{id,state:live?'live':'pending'});
    cache.delete(id);
    if(live){
     if(b.isConnected)Reviews.mount();
     toast(gtL('Фото удалено','Photo removed'));
     return;
    }
    const box=$('#vp-inbox');
    if(!box)return;
    const count=Math.max(0,Number($('.vp-badge span',box)?.textContent||0)-1);
    box.innerHTML=inboxHeader(count);
    if(!list?.isConnected)return;
    card.remove();
    reload=!$('.vp-item',list);
    const info=$('.hint',list);
    if(info)info.textContent=gtL('На проверке','Awaiting review')+' · '+count;
    toast(approve?gtL('Фото опубликовано','Photo published'):gtL('Фото отклонено','Photo rejected'));
   }catch(e){
    if(list?.isConnected){
     let error=$('.gt-error',card);
     if(!error){error=document.createElement('p');error.className='gt-error';card.append(error)}
     error.textContent=e.message;
    }else toast(e.message);
   }finally{
    enabled.forEach(el=>el.disabled=false);inboxBusy=false;
    if(reload)inbox();
   }
 }
 function action(b){
   const {action:k,value:id}=b.dataset;
   if(k==='vp-submit')return suggest(id);
   if(k==='vp-login'||k==='vp-register'){
    loginVenue=id;
    Account.action(k==='vp-login'?'account':'auth-register');
    return;
   }
   if(k==='vp-open'||k==='vp-expand')return open(b);
   if(k==='vp-more')return morePhotos(b);
   if(k==='vp-queue')return inbox();
   if(['vp-remove','vp-approve','vp-reject'].includes(k))return decide(k,id,b);
 }
 dialog.addEventListener('cancel',e=>{if(submitting)e.preventDefault()});
 dialog.addEventListener('close',()=>{if(!dialog.open)loginVenue=''});
 return {message,section,review,mount,observe,album,moderator,action,attach,selection,afterLogin,locked:()=>submitting};
})();
