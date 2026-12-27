/* ============================================================
   macOS v5.0.1 — встроенная мини-ОС в слайд-панели
   Finder · Музыка · Обои · IndexedDB · Галерея
   ============================================================ */

;(function(){
'use strict';

var VERSION = '5.0.1';

/* ---- DOM ---- */
var trigger  = document.getElementById('macosv5Trigger');
var panel    = document.getElementById('macosv5Panel');
var overlay  = document.getElementById('macosv5Overlay');
var desktop  = document.getElementById('macosv5Desktop');
var finderC  = document.getElementById('finderContentV5');
var osClock  = document.getElementById('macosv5Clock');

/* ---- STATE ---- */
var isOpen  = false;
var zIndex  = 10;
var playlist = [];
var currentTrack = -1;
var audio   = null;
var galleryImages = [];
var galleryLBidx = -1;
var dbReady = false;

/* ---- WALLPAPERS ---- */
var wallpapers = {
  default: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
  aero:    'linear-gradient(175deg, #7ec8f8 0%, #b8e4fc 35%, #d4f0fd 65%, #a7f3d0 100%)',
  sunset:  'linear-gradient(135deg, #f97316 0%, #ef4444 50%, #7c3aed 100%)',
  matrix:  '#0a0a0a',
  ocean:   'linear-gradient(135deg, #1e3a5f 0%, #0d1b2a 50%, #0a1620 100%)',
  forest:  'linear-gradient(135deg, #064e3b 0%, #047857 50%, #10b981 100%)'
};

/* ---- IDB ---- */
var IDB_NAME = 'macosv5-db-v2';
var IDB_VERSION = 1;
var db = null;

function openDB(){
  return new Promise(function(resolve, reject){
    if(!window.indexedDB){ reject('IndexedDB not supported'); return; }
    var req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = function(e){
      var d = e.target.result;
      if(!d.objectStoreNames.contains('wallpapers')) d.createObjectStore('wallpapers', {keyPath:'id', autoIncrement:true});
      if(!d.objectStoreNames.contains('files'))      d.createObjectStore('files', {keyPath:'id', autoIncrement:true});
      if(!d.objectStoreNames.contains('playlist'))   d.createObjectStore('playlist', {keyPath:'id', autoIncrement:true});
      if(!d.objectStoreNames.contains('settings'))   d.createObjectStore('settings', {keyPath:'key'});
      if(!d.objectStoreNames.contains('gallery'))    d.createObjectStore('gallery', {keyPath:'id', autoIncrement:true});
    };
    req.onsuccess = function(e){ db = e.target.result; dbReady = true; resolve(db); };
    req.onerror = function(e){ reject(e.target.error || 'DB open error'); };
    req.onblocked = function(){ reject('DB blocked'); };
  });
}

function ensureDB(){ return dbReady ? Promise.resolve(db) : openDB(); }

function idbPut(storeName, obj){
  return ensureDB().then(function(){
    return new Promise(function(resolve, reject){
      var tx = db.transaction(storeName, 'readwrite');
      var store = tx.objectStore(storeName);
      var req = store.put(obj);
      req.onsuccess = function(e){ resolve(e.target.result); };
      req.onerror = function(e){ reject(e.target.error); };
    });
  });
}

function idbGetAll(storeName){
  return ensureDB().then(function(){
    return new Promise(function(resolve, reject){
      var tx = db.transaction(storeName, 'readonly');
      var store = tx.objectStore(storeName);
      var req = store.getAll();
      req.onsuccess = function(e){ resolve(e.target.result); };
      req.onerror = function(e){ reject(e.target.error); };
    });
  });
}

function idbDelete(storeName, id){
  return ensureDB().then(function(){
    return new Promise(function(resolve, reject){
      var tx = db.transaction(storeName, 'readwrite');
      var store = tx.objectStore(storeName);
      var req = store.delete(id);
      req.onsuccess = function(){ resolve(); };
      req.onerror = function(e){ reject(e.target.error); };
    });
  });
}

/* ---- LORE FILES ---- */
var loreFiles = [
  { name: 'ДОКЛАД_001-ЛК.txt', icon: '📄', content: 'ДОКЛАД ПО СУЩНОСТИ 001-ЛК "МОЙДОДЫР"\n══════════════════════════════\nДата: 23.05.2026\nГриф: ГАММА\n\nОбъект стабилен. В течение отчётного периода (январь–май 2026) зафиксировано 2 активации — обе в ответ на критическое загрязнение (инциденты №047 и №052). Жертв нет. Грязнули задержаны Орденом.\n\nРекомендация: продлить дружественный статус. Выделить дополнительную партию мыла жирностью 72% для подношения на Фестивале Пены (июль 2026).' },
  { name: 'ДОКЛАД_002-ТМ.txt', icon: '📄', content: 'ДОКЛАД ПО СУЩНОСТИ 002-ТМ "ФОГИ"\n══════════════════════════════\nДата: 23.05.2026\nГриф: ГАММА\n\nАктивных точек: 17 (без изменений с прошлого месяца). Зафиксировано 3 новых контакта. Все — без потерь среди личного состава.\n\nПримечание: точка №12 (район Мурино) демонстрирует необычную активность — плотность тумана на 23% выше средней. Возможна корреляция с приближением Пожирателя (003-ГГ).\n\nРекомендация: усилить мониторинг точки №12.' },
  { name: 'ДОКЛАД_003-ГГ.txt', icon: '📄', content: 'ДОКЛАД ПО СУЩНОСТИ 003-ГГ "ПОЖИРАТЕЛЬ"\n══════════════════════════════\nДата: 23.05.2026\nГриф: ГАММА\n\nАктивность: стандартная. За отчётный период зафиксирована 1 активация режима ПИЩЕВАРЕНИЯ (12–16 марта 2026). Пропажи: 23 человека (списаны как "переезд").\n\nТепловые аномалии под МКАД в пределах нормы. Метро функционирует штатно. Рекомендация: не кормить.' },
  { name: 'ДОКЛАД_004-АБ.txt', icon: '📄', content: 'ДОКЛАД ПО СУЩНОСТИ 004-АБ "ЭПШТЕЙН"\n══════════════════════════════\nДата: 23.05.2026\nГриф: ГАММА\n\nОбъект появлялся 4 раза за отчётный период. Все появления — в зонах активности Фогов. Нейтрализовано: 11 точек (суммарно). Применение Острова: 1 раз (эвакуировано 34 сотрудника).\n\nВербальная продукция: стандартная. Запросил кофе после каждого выхода. Кофе предоставлен.\n\nРекомендация: продолжать снабжать кофе.' },
  { name: 'ПРИКАЗ_ЛЕТО_2026.txt', icon: '📋', content: 'ПРИКАЗ №047/Л-2026\n══════════════════\nОт: 19.05.2026\n\nЛетняя кампания МСМ 2026 объявляется ОТКРЫТОЙ.\n\nВсем оперативникам:\n— Проверить экипировку (ОБЪЕКТ 202-ЛЭ)\n— Пополнить запасы SPF 50+\n— Термосы заправить (мята + лимон)\n— Купальники/плавки при себе\n\nС наступающим летом, бойцы! 🏖️\n\nПодпись: Штаб МСМ' },
  { name: 'ПЕРЕПИСКА_ОРДЕН.txt', icon: '📧', content: 'ПЕРЕПИСКА С ОРДЕНОМ ЧИСТОТЫ\n══════════════════════════════\n\nОт: Великий Мыльный Совет\nКому: Штаб МСМ\nТема: Фестиваль Пены 2026\n\nУважаемые союзники!\n\nПриглашаем оперативников МСМ на ежегодный Фестиваль Пены (15–17 июля 2026). Требование: чистая обувь.\n\nВ программе: парад тазиков, гонка "Гран-при Мытищ", церемония благословения Мойдодыра, массовое намыливание площади.\n\nС собой иметь: ритуальное мыло, хорошее настроение.\n\nС уважением,\nВеликий Мыльный Совет' }
];

var userFiles = [];

/* ---- INIT ---- */
async function init(){
  // Try opening DB, fallback gracefully
  try { await openDB(); } catch(e){ console.warn('[macOS v5] IDB unavailable:', e); dbReady = false; }

  try { await loadCustomWallpapers(); } catch(e){}
  try { await loadUserFiles(); } catch(e){}
  applyWallpaper();
  renderFinder();
  try { await loadPlaylistFromDB(); } catch(e){}
  updateOSClock();
  setInterval(updateOSClock, 10000);
  initAudio();
  try { await loadGallery(); } catch(e){}

  // Event bindings
  trigger.addEventListener('click', toggle);
  overlay.addEventListener('click', closeOS);

  document.querySelectorAll('.dock-item-v5[data-open]').forEach(function(d){
    d.addEventListener('click', function(){ openWindow(this.getAttribute('data-open')); });
  });
  document.querySelectorAll('.desktop-icon-v5[data-open]').forEach(function(d){
    d.addEventListener('click', function(){ openWindow(this.getAttribute('data-open')); });
  });
  document.querySelectorAll('.win-close-v5').forEach(function(b){
    b.addEventListener('click', function(e){
      e.stopPropagation();
      var w = this.closest('.macosv5-window');
      if(w) w.style.display = 'none';
    });
  });
  document.querySelectorAll('.macosv5-window .win-titlebar-v5').forEach(function(tb){
    tb.addEventListener('mousedown', startDrag);
  });

  // Music
  safeBind('btnPlayV5', 'click', togglePlay);
  safeBind('btnPrevV5', 'click', prevTrack);
  safeBind('btnNextV5', 'click', nextTrack);
  safeBind('btnAddUrlV5', 'click', addByUrl);
  safeBind('btnAddFileV5', 'click', function(){ document.getElementById('musicFileInputV5').click(); });
  safeBind('musicFileInputV5', 'change', addByFile);
  safeBind('musicSeekV5', 'input', seek);
  safeBind('musicVolumeV5', 'input', function(){ if(audio) audio.volume = this.value/100; });

  // Wallpapers
  document.querySelectorAll('.wp-thumb-v5[data-wp]').forEach(function(w){
    w.addEventListener('click', function(){ setWallpaper({type:'builtin', key:this.getAttribute('data-wp')}); });
  });
  safeBind('btnAddWpUrlV5', 'click', addWallpaperByUrl);
  safeBind('btnAddWpFileV5', 'click', function(){ document.getElementById('wpFileInputV5').click(); });
  safeBind('wpFileInputV5', 'change', addWallpaperByFile);

  // Gallery
  safeBind('btnGalleryAddUrl', 'click', galleryAddByUrl);
  safeBind('btnGalleryAddFile', 'click', function(){ document.getElementById('galleryFileInput').click(); });
  safeBind('galleryFileInput', 'change', galleryAddByFile);
  safeBind('galleryLbClose', 'click', galleryCloseLightbox);
  safeBind('galleryLbPrev', 'click', galleryPrev);
  safeBind('galleryLbNext', 'click', galleryNext);

  document.querySelectorAll('.macosv5-window').forEach(function(win){
    win.addEventListener('mousedown', function(){ bringToFront(win); });
  });

  highlightActiveWp();
}

function safeBind(id, event, fn){
  var el = document.getElementById(id);
  if(el) el.addEventListener(event, fn);
}

/* ---- TOGGLE PANEL ---- */
function toggle(){ isOpen ? closeOS() : openOS(); }
function openOS(){
  panel.classList.add('open'); overlay.classList.add('visible'); trigger.classList.add('hidden'); isOpen = true;
  highlightActiveWp();
}
function closeOS(){
  panel.classList.remove('open'); overlay.classList.remove('visible'); trigger.classList.remove('hidden'); isOpen = false;
}

/* ---- WALLPAPER SYSTEM ---- */
var customWallpapers = [];
var activeWp = {type:'builtin', key: localStorage.getItem('macosv5-wallpaper') || 'default'};

async function loadCustomWallpapers(){
  try { customWallpapers = await idbGetAll('wallpapers'); } catch(e){ customWallpapers = []; }
  if(!Array.isArray(customWallpapers)) customWallpapers = [];
  renderWallpaperGallery();
}

function setWallpaper(wp){
  activeWp = wp;
  if(wp.type === 'builtin') localStorage.setItem('macosv5-wallpaper', wp.key);
  else localStorage.setItem('macosv5-wallpaper', 'custom:'+wp.id);
  applyWallpaper(); highlightActiveWp();
}

function applyWallpaper(){
  if(activeWp.type === 'builtin') desktop.style.background = wallpapers[activeWp.key] || wallpapers.default;
  else desktop.style.background = 'url('+activeWp.url+') center/cover no-repeat';
}

function highlightActiveWp(){
  document.querySelectorAll('.wp-thumb-v5[data-wp], .wp-custom-thumb').forEach(function(t){ t.classList.remove('active'); });
  if(activeWp.type === 'builtin'){
    var t = document.querySelector('.wp-thumb-v5[data-wp="'+activeWp.key+'"]');
    if(t) t.classList.add('active');
  }
}

async function addWallpaperByUrl(){
  var input = document.getElementById('wpUrlInputV5');
  var url = input.value.trim(); if(!url) return;
  await saveWallpaper(url); input.value = '';
}
async function addWallpaperByFile(){
  var file = document.getElementById('wpFileInputV5').files[0]; if(!file) return;
  await saveWallpaper(URL.createObjectURL(file));
}
async function saveWallpaper(url){
  var wp = { url: url, addedAt: Date.now(), name: 'Обои ' + new Date().toLocaleDateString('ru-RU') };
  try {
    var id = await idbPut('wallpapers', wp); wp.id = id;
    customWallpapers.push(wp); renderWallpaperGallery(); setWallpaper({type:'custom', id:id, url:url});
  } catch(e){ console.warn('[macOS v5] save wallpaper failed:', e); }
}
async function removeWallpaper(id){
  try { await idbDelete('wallpapers', id); } catch(e){}
  customWallpapers = customWallpapers.filter(function(w){ return w.id !== id; });
  if(activeWp.type === 'custom' && activeWp.id === id) setWallpaper({type:'builtin', key:'default'});
  renderWallpaperGallery();
}
function renderWallpaperGallery(){
  var grid = document.getElementById('customWpGridV5'); if(!grid) return;
  grid.innerHTML = '';
  customWallpapers.forEach(function(wp){
    var thumb = document.createElement('div');
    thumb.className = 'wallpaper-thumb wp-custom-thumb';
    thumb.setAttribute('data-id', wp.id);
    thumb.style.background = 'url('+wp.url+') center/cover no-repeat';
    thumb.title = wp.name;
    thumb.innerHTML = '<span class="wp-custom-del" data-id="'+wp.id+'">✕</span>';
    thumb.addEventListener('click', function(e){
      if(e.target.classList.contains('wp-custom-del')){ e.stopPropagation(); removeWallpaper(wp.id); return; }
      setWallpaper({type:'custom', id:wp.id, url:wp.url});
    });
    grid.appendChild(thumb);
  });
  highlightActiveWp();
}

/* ---- USER FILES ---- */
async function loadUserFiles(){
  try { userFiles = await idbGetAll('files'); } catch(e){ userFiles = []; }
  if(!Array.isArray(userFiles)) userFiles = [];
}
async function saveUserFile(name, content){
  var file = { name: name, content: content, addedAt: Date.now() };
  try { var id = await idbPut('files', file); file.id = id; } catch(e){}
  userFiles.push(file); renderFinder();
}
async function deleteUserFile(id){
  try { await idbDelete('files', id); } catch(e){}
  userFiles = userFiles.filter(function(f){ return f.id !== id; }); renderFinder();
}
function promptNewFile(){
  var name = prompt('Имя файла:', 'новый_файл.txt'); if(!name) return;
  var content = prompt('Содержимое файла:', ''); if(content === null) return;
  saveUserFile(name, content);
}

/* ---- FINDER ---- */
function renderFinder(){
  finderC.innerHTML = '';
  var hdr = document.createElement('div'); hdr.className = 'finder-section-header'; hdr.textContent = '📁 Документы МСМ (системные)';
  finderC.appendChild(hdr);
  loreFiles.forEach(function(f, i){
    var row = makeFinderRow(f.icon, f.name, false, function(){ openLoreFile(i); }); finderC.appendChild(row);
  });
  var uhdr = document.createElement('div'); uhdr.className = 'finder-section-header';
  uhdr.innerHTML = '📁 Мои файлы <span class="finder-add-btn" title="Создать файл">+</span>';
  uhdr.querySelector('.finder-add-btn').addEventListener('click', function(e){ e.stopPropagation(); promptNewFile(); });
  finderC.appendChild(uhdr);
  userFiles.forEach(function(f){ finderC.appendChild(makeFinderRow('📝', f.name, true, function(){ openUserFile(f); })); });
}

function makeFinderRow(icon, name, deletable, onClick){
  var row = document.createElement('div'); row.className = 'finder-row-v5';
  row.innerHTML = '<span class="finder-icon-v5">'+icon+'</span><span class="finder-name-v5">'+esc(name)+'</span>';
  if(deletable){
    row.innerHTML += '<span class="finder-del-v5">🗑️</span>';
    row.querySelector('.finder-del-v5').addEventListener('click', function(e){
      e.stopPropagation();
      var f = userFiles.find(function(uf){ return uf.name === name; }); if(f) deleteUserFile(f.id);
    });
  }
  row.addEventListener('dblclick', onClick); return row;
}

function openLoreFile(idx){ var f = loreFiles[idx]; openTextViewer(f.name, f.content); }
function openUserFile(f){
  var content = prompt('Редактировать содержимое:', f.content); if(content === null) return;
  f.content = content;
  try { idbPut('files', f).catch(function(){}); } catch(e){}
  openTextViewer(f.name, f.content);
}

function openTextViewer(name, content){
  var existing = document.getElementById('win-loreviewer-v5'); if(existing) existing.remove();
  var win = document.createElement('div'); win.className = 'macosv5-window'; win.id = 'win-loreviewer-v5';
  win.setAttribute('data-win', 'loreviewer');
  win.style.cssText = 'top:50px;left:100px;width:500px;height:400px;';
  win.innerHTML =
    '<div class="win-titlebar-v5"><div class="win-traffic-v5"><span class="win-close-v5"></span><span class="win-min-v5"></span><span class="win-max-v5"></span></div><span class="win-title-v5">📝 '+esc(name)+'</span></div>'+
    '<div class="win-content-v5" style="padding:16px;overflow-y:auto;font-family:monospace;font-size:12px;white-space:pre-wrap;color:#1e293b;">'+esc(content)+'</div>';
  document.getElementById('macosv5Windows').appendChild(win); bringToFront(win);
  win.querySelector('.win-close-v5').addEventListener('click', function(){ win.remove(); });
  win.querySelector('.win-titlebar-v5').addEventListener('mousedown', startDrag);
  win.addEventListener('mousedown', function(){ bringToFront(win); });
}

/* ---- WINDOWS ---- */
function openWindow(name){
  var win = document.getElementById('win-'+name+'-v5'); if(!win) return;
  win.style.display = 'flex'; bringToFront(win);
}
function bringToFront(win){
  zIndex++; win.style.zIndex = zIndex;
  document.querySelectorAll('.dock-item-v5').forEach(function(d){ d.classList.remove('active'); });
  var dockItem = document.querySelector('.dock-item-v5[data-open="'+win.getAttribute('data-win')+'"]');
  if(dockItem) dockItem.classList.add('active');
}

/* ---- WINDOW DRAG ---- */
var dragWin = null, dragX=0, dragY=0, startX=0, startY=0;
function startDrag(e){
  dragWin = this.closest('.macosv5-window'); if(!dragWin) return;
  bringToFront(dragWin);
  var rect = dragWin.getBoundingClientRect();
  startX = e.clientX; startY = e.clientY; dragX = rect.left; dragY = rect.top;
  document.addEventListener('mousemove', onDrag); document.addEventListener('mouseup', stopDrag); e.preventDefault();
}
function onDrag(e){
  if(!dragWin) return;
  dragWin.style.left = (dragX + e.clientX - startX) + 'px'; dragWin.style.top = (dragY + e.clientY - startY) + 'px';
}
function stopDrag(){ dragWin = null; document.removeEventListener('mousemove', onDrag); document.removeEventListener('mouseup', stopDrag); }

/* ---- MUSIC PLAYER ---- */
function initAudio(){
  audio = new Audio();
  audio.volume = parseFloat(localStorage.getItem('macosv5-vol') || '0.7');
  var volEl = document.getElementById('musicVolumeV5'); if(volEl) volEl.value = audio.volume * 100;
  audio.addEventListener('timeupdate', function(){
    if(!audio.duration) return;
    var s = document.getElementById('musicSeekV5'); if(s) s.value = (audio.currentTime/audio.duration)*100;
    var c = document.getElementById('musicCurV5'); if(c) c.textContent = fmtTime(audio.currentTime);
  });
  audio.addEventListener('loadedmetadata', function(){
    var d = document.getElementById('musicDurV5'); if(d) d.textContent = fmtTime(audio.duration);
  });
  audio.addEventListener('ended', nextTrack);
  audio.addEventListener('volumechange', function(){ localStorage.setItem('macosv5-vol', audio.volume); });
}

async function loadPlaylistFromDB(){
  try { playlist = await idbGetAll('playlist'); } catch(e){ playlist = []; }
  if(!Array.isArray(playlist)) playlist = [];
  renderPlaylist();
  if(playlist.length > 0){
    var lastIdx = parseInt(localStorage.getItem('macosv5-track') || '0');
    if(lastIdx >= 0 && lastIdx < playlist.length) currentTrack = lastIdx;
  }
}

async function savePlaylistToDB(){
  if(!dbReady) return;
  try {
    var tx = db.transaction('playlist', 'readwrite'); tx.objectStore('playlist').clear();
    await new Promise(function(r){ tx.oncomplete = r; });
    for(var i=0; i<playlist.length; i++) await idbPut('playlist', {url:playlist[i].url, name:playlist[i].name});
  } catch(e){}
}

function addByUrl(){
  var url = document.getElementById('musicUrlInputV5').value.trim(); if(!url) return;
  addTrack(url, url.split('/').pop().replace(/\?.*/,'') || 'Трек');
  document.getElementById('musicUrlInputV5').value = '';
}
function addByFile(){
  var file = document.getElementById('musicFileInputV5').files[0]; if(!file) return;
  addTrack(URL.createObjectURL(file), file.name);
}
async function addTrack(url, name){
  playlist.push({url:url, name:name, id:Date.now()});
  await savePlaylistToDB(); renderPlaylist();
  if(playlist.length === 1){ currentTrack = 0; playTrack(0); }
}
function renderPlaylist(){
  var pl = document.getElementById('musicPlaylistV5'); if(!pl) return; pl.innerHTML = '';
  playlist.forEach(function(t, i){
    var row = document.createElement('div');
    row.className = 'playlist-row-v5' + (i===currentTrack ? ' active' : '');
    row.innerHTML = '<span>🎵</span><span>'+esc(t.name)+'</span><span class="pl-del-v5" data-idx="'+i+'">✕</span>';
    row.addEventListener('click', function(e){
      if(e.target.classList.contains('pl-del-v5')){ e.stopPropagation(); removeTrack(i); return; }
      currentTrack = i; localStorage.setItem('macosv5-track', String(i)); playTrack(i); renderPlaylist();
    });
    pl.appendChild(row);
  });
}
function playTrack(i){
  if(i<0 || i>=playlist.length) return;
  audio.src = playlist[i].url; audio.play().catch(function(){});
  var t = document.getElementById('musicTitleV5'); if(t) t.textContent = playlist[i].name;
  var a = document.getElementById('musicArtistV5'); if(a) a.textContent = 'macOS v5.0.1';
  var b = document.getElementById('btnPlayV5'); if(b) b.textContent = '⏸️';
  localStorage.setItem('macosv5-track', String(i));
}
async function removeTrack(i){
  playlist.splice(i,1); await savePlaylistToDB();
  if(currentTrack >= playlist.length) currentTrack = playlist.length-1;
  if(currentTrack < 0) stopMusic(); else playTrack(currentTrack);
  renderPlaylist();
}
function togglePlay(){
  if(!audio || playlist.length===0) return;
  if(audio.paused){
    if(!audio.src && currentTrack>=0) playTrack(currentTrack); else audio.play().catch(function(){});
    var b = document.getElementById('btnPlayV5'); if(b) b.textContent = '⏸️';
  } else { audio.pause(); var b = document.getElementById('btnPlayV5'); if(b) b.textContent = '▶️'; }
}
function stopMusic(){
  if(audio){ audio.pause(); audio.src=''; } currentTrack = -1;
  var els = {musicTitleV5:'Не играет',musicArtistV5:'Добавьте трек',btnPlayV5:'▶️',musicCurV5:'0:00',musicDurV5:'0:00'};
  for(var id in els){ var e = document.getElementById(id); if(e) e.textContent = els[id]; }
  var s = document.getElementById('musicSeekV5'); if(s) s.value = 0;
}
function prevTrack(){ if(playlist.length===0) return; currentTrack = (currentTrack-1+playlist.length)%playlist.length; playTrack(currentTrack); renderPlaylist(); }
function nextTrack(){ if(playlist.length===0) return; currentTrack = (currentTrack+1)%playlist.length; playTrack(currentTrack); renderPlaylist(); }
function seek(){ if(!audio || !audio.duration) return; audio.currentTime = (this.value/100)*audio.duration; }

/* ---- GALLERY ---- */
async function loadGallery(){
  try { galleryImages = await idbGetAll('gallery'); } catch(e){ galleryImages = []; }
  if(!Array.isArray(galleryImages)) galleryImages = [];
  renderGallery();
}
function renderGallery(){
  var grid = document.getElementById('galleryGrid'); if(!grid) return; grid.innerHTML = '';
  if(galleryImages.length === 0){
    grid.innerHTML = '<div class="gallery-empty"><span>🖼️</span><p>Галерея пуста</p><p class="gallery-empty-hint">Добавьте изображения по URL или с компьютера</p></div>'; return;
  }
  galleryImages.forEach(function(img, i){
    var item = document.createElement('div'); item.className = 'gallery-item';
    item.innerHTML = '<img src="'+esc(img.url)+'" alt="'+esc(img.name||'')+'" loading="lazy" onerror="this.parentElement.style.display=\'none\'"><div class="gallery-item-overlay"><span class="gallery-item-del" data-idx="'+i+'">🗑️</span></div>';
    item.addEventListener('click', function(e){
      if(e.target.classList.contains('gallery-item-del')){ e.stopPropagation(); deleteGalleryImage(i); return; }
      openGalleryLightbox(i);
    });
    grid.appendChild(item);
  });
}
async function galleryAddByUrl(){
  var url = prompt('Введите URL изображения:'); if(!url || !url.trim()) return;
  await saveGalleryImage(url.trim(), url.trim().split('/').pop().replace(/\?.*/,'') || 'Изображение');
}
async function galleryAddByFile(){
  var file = document.getElementById('galleryFileInput').files[0]; if(!file) return;
  await saveGalleryImage(URL.createObjectURL(file), file.name);
}
async function saveGalleryImage(url, name){
  var img = { url: url, name: name, addedAt: Date.now() };
  try { var id = await idbPut('gallery', img); img.id = id; } catch(e){ console.warn('gallery save failed:', e); }
  galleryImages.push(img); renderGallery();
}
async function deleteGalleryImage(i){
  var img = galleryImages[i];
  try { await idbDelete('gallery', img.id); } catch(e){}
  galleryImages.splice(i,1); renderGallery(); if(galleryLBidx >= 0) galleryCloseLightbox();
}
function openGalleryLightbox(i){
  galleryLBidx = i;
  var lb = document.getElementById('galleryLightbox'), lbImg = document.getElementById('galleryLbImg'), lbName = document.getElementById('galleryLbName');
  if(!lb || !lbImg) return;
  lbImg.src = galleryImages[i].url; if(lbName) lbName.textContent = galleryImages[i].name || '';
  lb.style.display = 'flex'; document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', galleryKeyHandler);
}
function galleryCloseLightbox(){
  var lb = document.getElementById('galleryLightbox'); if(lb) lb.style.display = 'none';
  document.body.style.overflow = ''; galleryLBidx = -1;
  document.removeEventListener('keydown', galleryKeyHandler);
}
function galleryPrev(){
  if(galleryImages.length===0) return;
  galleryLBidx = (galleryLBidx-1+galleryImages.length)%galleryImages.length;
  document.getElementById('galleryLbImg').src = galleryImages[galleryLBidx].url;
  var n = document.getElementById('galleryLbName'); if(n) n.textContent = galleryImages[galleryLBidx].name || '';
}
function galleryNext(){
  if(galleryImages.length===0) return;
  galleryLBidx = (galleryLBidx+1)%galleryImages.length;
  document.getElementById('galleryLbImg').src = galleryImages[galleryLBidx].url;
  var n = document.getElementById('galleryLbName'); if(n) n.textContent = galleryImages[galleryLBidx].name || '';
}
function galleryKeyHandler(e){
  if(e.key === 'Escape') galleryCloseLightbox();
  if(e.key === 'ArrowLeft') galleryPrev();
  if(e.key === 'ArrowRight') galleryNext();
}

/* ---- UTILS ---- */
function fmtTime(s){ if(isNaN(s)) return '0:00'; var m=Math.floor(s/60), sec=Math.floor(s%60); return m+':'+(sec<10?'0':'')+sec; }
function esc(str){ if(!str) return ''; var d=document.createElement('div'); d.appendChild(document.createTextNode(str)); return d.innerHTML; }
function updateOSClock(){
  var now = new Date(); if(osClock) osClock.textContent = now.toLocaleDateString('ru-RU',{weekday:'short'})+' '+now.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
}

/* ---- BOOT ---- */
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();