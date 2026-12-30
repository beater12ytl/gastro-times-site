"use strict";
window.GTLang = window.GTPrefs?.lang || 'ru';
window.GTEN = GTLang !== 'ru';
window.GTLocale = {ru:'ru-RU',en:'en-GB',es:'es-ES',de:'de-DE',fr:'fr-FR'}[GTLang];
function gtL(ru, en) { return window.GTUI(GTLang,ru,en); }

// Keep identifiers, geographic data, author text and saved visits independent of language.
(() => {
  const dict = (GTEN && GTLang!=='en' ? window.GTLocalize?.(GTLang) : null) || window.GTEnglish;
  const guide = window.GUIDE;
  if (!dict) return;
  for (const p of window.PLACES) {
    const en = dict.places[p.id];
    if (!en) continue;
    const other = GTEN ? p : en;
    p.also = [other.name,other.address,other.dish,other.cuisine,...other.features].join(' ');
    p.alsoCuisine = other.cuisine;
    p.alsoFeatures = other.features;
    if (GTEN) Object.assign(p, en);
  }
  for (const c of guide.cities) {
    const en = dict.cities[c.key];
    c.also = GTEN ? c.name : en.name;
    if (GTEN) Object.assign(c, en);
  }
  if (!GTEN) return;
  for (const key of ['categories','categoryIntro','occasions']) guide[key] = dict[key];
  for (const s of guide.selections) Object.assign(s, dict.selections[s.id]);
  for (const r of window.EDITORIAL.routes) Object.assign(r, dict.routes[r.id]);
  const kinds = {'Блюдо':gtL('Блюдо','Dish'),'Интерьер':gtL('Интерьер','Interior'),'Фасад':gtL('Фасад','Exterior'),'Заведение':gtL('Заведение','Venue')};
  for (const photos of Object.values(window.PHOTOS || {})) {
    for (const p of photos) p.kind = kinds[p.kind] || kinds['Заведение'];
  }
  if(!document.getElementById('gt-seo-json'))document.querySelector('meta[name=description]')?.setAttribute('content',
    gtL('Ресторанный гид Gastro Times','Gastro Times restaurant guide. Find a café, explore local dishes and plan a food walk through the city.'));
})();
