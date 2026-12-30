/* Load before CSS so the first painted frame uses the saved palette. */
(() => {
  'use strict';
  const root = document.documentElement;
  const keys = {theme: 'gt.theme', lang: 'gt.lang'};
  const android=location.hostname==='appassets.androidplatform.net';
  function nativePref(name,value){
    if(!android)return '';
    try{return window.prompt('gt.preference',value===undefined?name:name+':'+value)||''}
    catch{return ''}
  }
  function read(name) {
    const key=keys[name],persisted=nativePref(name);
    if(persisted)return persisted;
    try{
      const value=history.state?.[key]||localStorage.getItem(key);
      if(value)nativePref(name,value);
      return value;
    }catch{return null}
  }
  function save(name,value) {
    const key=keys[name],nativeSaved=nativePref(name,value)===value;
    try { localStorage.setItem(key,value); }
    catch {
      try {history.replaceState({...history.state,[key]:value},'')}
      catch{return nativeSaved}
    }
    return true;
  }
  let theme = read('theme') === 'dark' ? 'dark' : 'light';
  // A shared deep link selects its own locale. Keep the saved choice on first
  // launch from the app icon and when opening the service worker's fallback.
  // prefs runs in <head>, before the native bridge or the catalogue scripts.
  const web=/^https?:$/.test(location.protocol)&&!android&&!!document.querySelector('base');
  const names={ru:'Русский',en:'English',es:'Español',de:'Deutsch',fr:'Français'};
  const valid=code=>Object.prototype.hasOwnProperty.call(names,code);
  const supported=web||android?Object.keys(names):['ru','en'];
  const prefix=/^\/(ru|en|es|de|fr)(?=\/|$)/;
  const home=/^\/(?:index\.html)?$/.test(location.pathname);
  const explicit=location.pathname.match(prefix)?.[1];
  const saved=read('lang');
  const preferred=()=>[...(navigator.languages||[]),navigator.language].map(l=>(l||'').split('-')[0].toLowerCase()).find(valid)||'en';
  const initial=()=>valid(saved)?saved:preferred();
  let lang=web?(explicit||(home?initial():'ru')):android?initial():(saved==='en'?'en':'ru');
  function localizedURL(language){
    const u=new URL(location.href);
    const plain=u.pathname.replace(prefix,'')||'/';
    u.pathname='/'+language+(home?'/':plain);
    return u.href;
  }
  // Old links without a language keep their Russian content. Never override a shared URL.
  if(web&&!explicit)history.replaceState(history.state,'',localizedURL(lang));
  function paint() {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1d1b19' : '#fbf8ef');
    const radio = document.querySelector('dialog.gt-prefs input[name="gt-theme"][value="' + theme + '"]');
    if (radio) radio.checked = true;
  }
  root.lang = lang;
  paint();
  function setTheme(value) {
    if (value !== 'light' && value !== 'dark') return;
    theme = value;
    save('theme', theme);
    paint();
  }
  function setLang(value) {
    if (!supported.includes(value)) return;
    const saved=save('lang', value);
    if(value===lang)return;
    if(web){
      const u=new URL(localizedURL(value));
      const story=u.pathname.match(/^\/(?:en|es|de|fr)\/paper\/([a-f0-9-]+)\/?$/i);
      if(story&&!Paper.hasEdition(story[1],value)){
        u.searchParams.set('page','paper/'+story[1]);u.pathname='/'+value+'/';
      }
      location.assign(u.href);
    }else if(saved){lang=value;location.reload()}
  }
  addEventListener('storage', event => {
    if (event.key === keys.theme) {
      theme = event.newValue === 'dark' ? 'dark' : 'light';
      paint();
    }
  });

  const text = {
    ru:{title:'Настройки',theme:'Тема оформления',light:'Светлая',dark:'Тёмная',language:'Язык интерфейса',done:'Готово',close:'Закрыть'},
    en:{title:'Settings',theme:'Theme',light:'Light',dark:'Dark',language:'Language',done:'Done',close:'Close'},
    es:{title:'Ajustes',theme:'Tema',light:'Claro',dark:'Oscuro',language:'Idioma',done:'Listo',close:'Cerrar'},
    de:{title:'Einstellungen',theme:'Farbschema',light:'Hell',dark:'Dunkel',language:'Sprache',done:'Fertig',close:'Schließen'},
    fr:{title:'Paramètres',theme:'Thème',light:'Clair',dark:'Sombre',language:'Langue',done:'Terminé',close:'Fermer'}
  }[lang];
  const art = {
    translate: '<path d="M2 5h12M8 2v3m3.7 0C11 9.8 7.5 13.5 3 16M5 8.5c1.4 2.4 3.2 4.3 5.3 5.6M11.5 22l5.2-12 5.2 12m-8.6-4h6.9"/>',
    light: '<circle cx="12" cy="12" r="4.3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    dark: '<path d="M21 13A9 9 0 0 1 11 3a9.1 9.1 0 1 0 10 10Z"/>',
    check: '<path d="m5 12 4 4L19 6"/>'
  };
  function glyph(name, size = 21) {
    return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${art[name]}</svg>`;
  }
  function button(where) {
    const style = where === 'mast' ? 'ico' : where === 'phone' ? 'textlink' : '';
    const label = where === 'mast' ? glyph('translate', 24) : (where === 'phone' ? glyph('translate') : '') + text.title;
    const title = where === 'mast' ? [text.language, names[lang], text.theme].join(' · ') : text.title;
    return `<button type="button" class="gt-prefs-link ${style}" data-action="prefs" aria-haspopup="dialog" translate="no" title="${title}" aria-label="${title}">${label}</button>`;
  }
  function choice(key, value, label) {
    const selected = (key === 'theme' ? theme : lang) === value;
    const mark = key === 'theme' ? glyph(value) : `<b aria-hidden="true">${value.toUpperCase()}</b>`;
    return `<label><input type="radio" name="gt-${key}" value="${value}" ${selected ? 'checked' : ''}>
      <span ${key === 'lang' ? 'lang="' + value + '"' : ''}>${mark}${label}${glyph('check', 17)}</span></label>`;
  }
  function open() {
    popup(`<section class="prefs-sheet" translate="no">
      <div class="eyebrow">Gastro Times</div>
      <h2 id="gt-prefs-title">${text.title}</h2>
      <fieldset><legend>${text.language}</legend>
        <div>${supported.map(code=>choice('lang', code, names[code])).join('')}</div>
      </fieldset>
      <fieldset><legend>${text.theme}</legend>
        <div>${choice('theme', 'light', text.light)}${choice('theme', 'dark', text.dark)}</div>
      </fieldset>
      <button type="button" data-action="close" class="btn primary">${text.done}</button>
    </section>`, 'gt-prefs');
    const panel = document.querySelector('dialog.gt-prefs');
    const x = panel.querySelector('.x');
    x.setAttribute('aria-label', text.close);
    x.title = text.close;
    panel.setAttribute('aria-labelledby', 'gt-prefs-title');
    panel.addEventListener('close', () => panel.removeAttribute('aria-labelledby'), {once: true});
    panel.querySelector('.prefs-sheet').addEventListener('change', ({target}) => {
      if (target.name === 'gt-theme') setTheme(target.value);
      if (target.name === 'gt-lang') setLang(target.value);
    });
  }
  function close() { document.querySelector('dialog.gt-prefs[open]')?.close(); }
  window.GTPrefs = Object.freeze({names:Object.freeze(names),localizedURL,get lang() { return lang; }, get theme() { return theme; }, setTheme, setLang, button, open, close});
})();
