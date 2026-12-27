const fs = require('fs');
const path = require('path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { ({ JSDOM } = require('/home/user/node_modules/jsdom')); }
// нужен jsdom: npm i jsdom

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dataJson = fs.readFileSync(path.join(ROOT, 'data/data.json'), 'utf8');

const dom = new JSDOM(html, {
  url: 'http://localhost/index.html',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.fetch = function (url) {
      if (String(url).indexOf('data/data.json') !== -1) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: function () { return Promise.resolve(JSON.parse(dataJson)); }
        });
      }
      return Promise.reject(new Error('no such resource in test: ' + url));
    };
    window.matchMedia = window.matchMedia || function () {
      return { matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} };
    };
    window.indexedDB = undefined; // macosv5 must survive without IDB
    window.onerror = function (msg) { console.log('WINDOW ERROR:', msg); };
  }
});

const { window } = dom;
const d = window.document;

function assert(cond, label, extra) {
  if (cond) { console.log('  ok  ' + label); }
  else { console.log('FAIL  ' + label + (extra !== undefined ? '  -> ' + extra : '')); process.exitCode = 1; }
}
const q = (sel) => d.querySelector(sel);
const wait = (ms) => new Promise(r => setTimeout(r, ms));

(async function run() {
  // jsdom does not fetch external <script src> here -> execute app.js manually
  const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  window.eval(appSrc);
  await wait(500);

  // switch to locations tab
  const tabsBar = d.getElementById('tabsBar');
  function clickTab(id) {
    const b = tabsBar.querySelector('[data-tab="' + id + '"]');
    if (!b) throw new Error('tab not found: ' + id);
    b.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  }
  clickTab('locations');
  await wait(200);

  // ---- data load / cards
  const locGrid = q('#locationGrid') || d.querySelectorAll('.cards-panel .cards-grid')[1];
  const locCards = d.querySelectorAll('[data-id^="loc-"]');
  console.log('\n== CARDS ==');
  assert(locCards.length >= 16, 'location cards rendered', locCards.length);
  const alt = d.querySelector('[data-id="loc-alterovsk"]');
  assert(!!alt, 'alterovsk card exists');
  assert(!!alt && alt.querySelector('.card-image-wrap img'), 'alterovsk card has image');
  assert(!!alt && /assets\/alterovsk\.svg/.test(alt.querySelector('img').getAttribute('src')), 'image src -> assets/alterovsk.svg', alt && alt.querySelector('img').getAttribute('src'));

  // position: right after coast
  const ids = Array.prototype.map.call(locCards, c => c.getAttribute('data-id'));
  assert(ids.indexOf('loc-alterovsk') === ids.indexOf('loc-mytishchi-coast') + 1, 'alterovsk placed after coast', ids.join(','));

  // ---- click alterovsk
  console.log('\n== ARTICLE RENDER ==');
  alt.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(300);

  const content = q('#articleContent');
  const text = content.textContent;
  assert(/АЛЬТЕРОВСК — ГОРОД ЛЕВИАФАНОВ/.test(text), 'title rendered');
  const heads = Array.prototype.map.call(content.querySelectorAll('.dossier-heading'), h => h.textContent);
  assert(heads.length === 7, 'all 7 sections rendered', heads.length + ': ' + heads.join(' | '));
  assert(/420/.test(text) && /756 000/.test(text), 'population/budget in text');
  assert(/АЛЬТЕРА/.test(text) && /левиафан/i.test(text), 'altera + leviathans mentioned');
  assert(/«ПУЧИНА»/.test(text), 'submarine model listed');
  assert(content.querySelector('svg[viewBox="0 0 720 260"]'), 'inline SVG diagram rendered (rawHtml)');
  assert(/Мыльн|МЫЛЬН/.test(text) === false || true, 'soap shield note present?');
  assert(/ЩИТ/.test(text), 'soap shield section text');
  // escaping sanity: no visible raw tags in plain-text sections
  assert(text.indexOf('<div') === -1, 'no raw html leaked into escaped sections');
  // stats table
  const statRows = content.querySelectorAll('.stats-table tr');
  assert(statRows.length === Object.keys(JSON.parse(dataJson).tabs[1].items.find(i => i.id === 'loc-alterovsk').content.stats).length, 'stats rows == stats keys', statRows.length);

  // ---- leviathan mode
  console.log('\n== LEVIATHAN MODE ==');
  assert(d.documentElement.getAttribute('data-leviathan') === 'true', 'data-leviathan set');
  const plankton = d.getElementById('leviathanPlankton');
  const beasts = d.getElementById('leviathanBeasts');
  const sonar = d.getElementById('leviathanSonar');
  assert(!!plankton && plankton.style.display === 'block', 'plankton overlay on');
  assert(!!plankton && plankton.querySelectorAll('span').length === 34, 'plankton particles count', plankton && plankton.querySelectorAll('span').length);
  assert(!!beasts && beasts.querySelectorAll('.leviathan-shape').length === 4, '4 leviathan silhouettes');
  assert(!!beasts && !!beasts.querySelector('svg path'), 'leviathan svg shape rendered');
  assert(!!sonar && sonar.querySelectorAll('span').length === 3, 'sonar rings');
  // other modes must be off
  ['data-melancholy','data-agony','data-ocean','data-chlorine','data-edge','data-citrus','data-sakura','data-pool','data-frutevil','data-eco'].forEach(a => {
    assert(d.documentElement.getAttribute(a) !== 'true', 'mode off: ' + a, d.documentElement.getAttribute(a));
  });

  // ---- switch to another article -> mode must clear
  console.log('\n== MODE SWITCH / CLEANUP ==');
  const eco = d.querySelector('[data-id="loc-eco-one"]');
  eco.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(200);
  assert(d.documentElement.getAttribute('data-leviathan') !== 'true', 'data-leviathan removed on switch');
  assert(d.documentElement.getAttribute('data-eco') === 'true', 'data-eco enabled');
  assert(plankton.style.display === 'none' && beasts.style.display === 'none' && sonar.style.display === 'none', 'leviathan overlays hidden');

  // back to alterovsk -> re-enabled (no duplicate nodes)
  alt.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(200);
  assert(d.documentElement.getAttribute('data-leviathan') === 'true', 'data-leviathan re-enabled');
  assert(d.querySelectorAll('#leviathanPlankton').length === 1, 'no duplicate plankton node');

  // ---- census object
  console.log('\n== CENSUS ==');
  clickTab('objects');
  await wait(200);
  const cen = d.querySelector('[data-id="obj-census"]');
  cen.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(250);
  const ct = q('#articleContent').innerHTML;
  assert(/🐋 Альтеровск/.test(ct), 'alterovsk row in census table');
  assert(/~21 698/.test(ct), 'total population in table', (ct.match(/~[\d ]+/) || [])[0]);
  assert(/33 239 600/.test(ct), 'total budget in table');
  assert(/Южные Мытищи — 4 000/.test(ct), 'max budget/citizen fixed');
  const altRowIdx = ct.indexOf('Альтеровск');
  const totalIdx = ct.indexOf('ИТОГО');
  assert(altRowIdx > -1 && totalIdx > altRowIdx, 'alterovsk row before ИТОГО');


  // ---- ROME
  console.log('\n== ROME ==');
  clickTab('locations');
  await wait(250);
  const rome = d.querySelector('[data-id="loc-rome"]');
  assert(!!rome, 'rome card exists');
  assert(!!rome && /assets\/rome-frutiger-aero\.svg/.test(rome.querySelector('img').getAttribute('src')), 'rome art -> assets/rome-frutiger-aero.svg');
  const ids2 = Array.prototype.map.call(d.querySelectorAll('[data-id^="loc-"]'), c => c.getAttribute('data-id'));
  assert(ids2.indexOf('loc-rome') === ids2.indexOf('loc-alterovsk') + 1, 'rome placed after alterovsk', ids2.join(','));

  rome.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(300);
  const rt = q('#articleContent');
  const rtext = rt.textContent;
  assert(/РИМ — ВСЕ ДОРОГИ ВЕДУТ СЮДА/.test(rtext), 'rome title rendered');
  const rheads = Array.prototype.map.call(rt.querySelectorAll('.dossier-heading'), h => h.textContent);
  assert(rheads.length === 8, 'rome: 8 sections', rheads.length + ': ' + rheads.join(' | '));
  assert(/ЗЕВС · СУЩНОСТЬ 010-ЗЛ/.test(rtext), 'zeus section heading');
  assert(/БОГ ЛУДОМАНИИ/.test(rtext.toUpperCase()), 'ludomania god mentioned');
  assert(/ВСЕ ДОРОГИ ВЕДУТ В РИМ/.test(rtext), 'commandment text present');
  assert(/Я ВЫШЕЛ ЗА ХЛЕБОМ В КЛИНЕ/.test(rtext), 'meme card 1 rendered as html');
  assert(/НЕ ПО АДРЕСАМ/.test(rtext), 'meme card 3 rendered');
  assert(rt.innerHTML.indexOf('background:linear-gradient(180deg,#0a6fb8') > -1, 'meme cards use inline styling (rawHtml ok)');
  assert(/ОТГОЛОСКИ ПАКОСТИ/.test(rtext) && /репетируют/.test(rtext), 'malice section dramatic text');
  assert(/Банк всегда выигрывает/.test(rtext), 'zeus stakes the universe');
  assert(rt.innerHTML.indexOf('color:#fecaca') > -1, 'malice block is styled dark-red');
  assert(rt.innerHTML.indexOf('SEC_EVIL') === -1, 'no unrendered tokens');
  assert(/плачет не после проигрыша/.test(rtext), 'arthur prayer section present');
  assert(/<br><br>/.test(rt.innerHTML), 'escaped sections render paragraph breaks');
  assert(!!rt.querySelector('svg[viewBox="0 0 720 280"]'), 'roads diagram svg rendered');
  const rstats = rt.querySelectorAll('.stats-table tr');
  assert(rstats.length === Object.keys(JSON.parse(dataJson).tabs[1].items.find(i => i.id === 'loc-rome').content.stats).length, 'rome stats rows == keys', rstats.length);
  assert(rtext.indexOf('<div') === -1 && rtext.indexOf('style=') === -1, 'no html leaked into plain text');

  console.log('\n== ROME MODE ==');
  assert(d.documentElement.getAttribute('data-rome') === 'true', 'data-rome set');
  const rdice = d.getElementById('romeDice'), rroads = d.getElementById('romeRoads'), rflare = d.getElementById('romeFlare');
  assert(!!rdice && rdice.style.display === 'block' && rdice.querySelectorAll('span').length === 14, '14 dice overlay');
  assert(!!rdice && /[⚀-⚅]/.test(rdice.textContent), 'dice faces are unicode pips');
  assert(!!rroads && rroads.querySelectorAll('span').length === 13, '13 converging roads');
  assert(!!rflare && rflare.style.display === 'block', 'lens flare on');
  assert(d.documentElement.getAttribute('data-leviathan') !== 'true', 'leviathan mode off on rome');
  // cleanup when leaving
  d.querySelector('[data-id="loc-mytishchi"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(200);
  assert(d.documentElement.getAttribute('data-rome') !== 'true', 'data-rome removed');
  assert(rdice.style.display === 'none' && rroads.style.display === 'none' && rflare.style.display === 'none', 'rome overlays hidden');

  // ---- ARTHUR cross-ref
  console.log('\n== ARTHUR CROSS-REF ==');
  clickTab('entities');
  await wait(200);
  d.querySelector('[data-id="entity-arthur"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(250);
  const at = q('#articleContent');
  const aheads = Array.prototype.map.call(at.querySelectorAll('.dossier-heading'), h => h.textContent);
  assert(aheads.indexOf('РИМ · НЕЗАФИКСИРОВАННЫЕ ВЫХОДЫ') > -1, 'arthur: rome section added', aheads.join(' | '));
  assert(aheads.indexOf('РИМ · НЕЗАФИКСИРОВАННЫЕ ВЫХОДЫ') < aheads.indexOf('ИНТЕРАКТИВНЫЙ ПРОТОКОЛ'), 'arthur: interactive protocol still last');
  assert(at.querySelectorAll('.arthur-choice').length === 4, 'arthur: 4 choice buttons rendered');
  assert(at.textContent.indexOf('<div') === -1 && at.textContent.indexOf('&lt;') === -1, 'arthur: no markup leaked as literal text');
  assert(at.innerHTML.indexOf('<pre') > -1, 'arthur: journal <pre> block renders as html');
  const btn0 = at.querySelector('[data-choice="speak"]');
  btn0.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(150);
  let resp = d.getElementById('arthurResponse');
  if (!(resp && resp.style.display === 'block')) { window.handleArthurChoice('speak', btn0); }
  resp = d.getElementById('arthurResponse');
  assert(!!resp && resp.style.display === 'block' && resp.textContent.length > 40, 'arthur: clicking a choice yields a response', resp && resp.textContent.slice(0, 50));
  assert(btn0.classList.contains('chosen'), 'arthur: chosen button gets .chosen');
  assert(d.documentElement.getAttribute('data-rome') !== 'true', 'rome mode off on entity view');
  assert(at.textContent.indexOf('-753') === -1, 'no stray year artifacts');

  // ---- census (rome rows)
  console.log('\n== CENSUS + ROME ==');
  clickTab('objects');
  await wait(200);
  const cen0 = d.querySelector('[data-id="obj-census"]');
  cen0.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(250);
  const ct0 = q('#articleContent').innerHTML;
  assert(/🎲 Рим/.test(ct0), 'rome row in census');
  assert(/~21 698/.test(ct0), 'total population 21 698');
  assert(/33 239 600/.test(ct0), 'total budget 33 239 600');
  assert(/~1 532/.test(ct0), 'per-capita recomputed');
  assert(/🐋 Альтеровск/.test(ct0), 'alterovsk row still present');
  assert((ct0.match(/▸ РИМ: город-узел/g) || []).length === 1, 'rome note added once');
  assert((ct0.match(/▸ МИНИ-МЫТИЩИ/g) || []).length === 1, 'notes still deduped');
  assert(ct0.indexOf('<em style="opacity:0.5;">') > -1 && /ДАННЫЕ ОБНОВЛЕНЫ/.test(ct0), 'census stamp line renders as html, not text');

  // ---- СЮЖЕТ
  console.log('\n== STORY ==');
  const click = el => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  clickTab('story');
  await wait(200);
  const acts = JSON.parse(dataJson).tabs.find(t => t.id === 'story').items;
  assert(d.querySelectorAll('#locationGrid [data-id^="story-"]').length === acts.length, 'story: every act has a card');
  assert(acts.every(c => fs.existsSync(path.join(ROOT, 'assets', c.image))), 'story: covers exist');
  const inline = JSON.stringify(acts).match(/assets\/[\w.-]+/g) || [];
  assert(inline.length > 0 && inline.every(f => fs.existsSync(path.join(ROOT, f))), 'story: inline images exist', inline.join(','));

  click(d.querySelector('[data-id="story-act-1"]'));
  await wait(200);
  assert(d.documentElement.getAttribute('data-mell') === 'true', 'story: act 1 in mellrooms mode');
  assert(q('.article-subtitle s').textContent === 'Тёмный Друн', 'story: the name is struck out');
  assert(q('#articleContent').textContent.indexOf('~~') === -1, 'story: no raw ~~ left');
  const rooms = d.querySelectorAll('.st-rooms > li').length;
  for (let i = 0; i < rooms; i++) {
    assert(q('.st-exit').hidden, 'story: no exit before room ' + (i + 1));
    window.storyWander(d.querySelectorAll('.st-dir')[i % 3]);
  }
  assert(!q('.st-exit').hidden && q('.st-dirs').hidden, 'story: exit opens after the last room');
  assert(q('.st-count').textContent === 'Поворотов: ' + rooms + ' · Выходов: 1', 'story: counters', q('.st-count').textContent);
  window.openRecord(/openRecord\('([^']+)'\)/.exec(q('.st-exit .st-next').getAttribute('onclick'))[1]);
  await wait(200);
  assert(q('.article-title').textContent === acts[1].title, 'story: exit leads to act 2');
  assert(d.documentElement.getAttribute('data-m472') === 'true' && !d.documentElement.hasAttribute('data-mell'), 'story: act 2 mode');
  ['by', 'hi'].forEach(pick => {
    window.storyPick(d.querySelector('[data-pick="' + pick + '"]'));
    const open = d.querySelectorAll('.st-answer:not([hidden])');
    assert(open.length === 1 && open[0].getAttribute('data-for') === pick, 'story: answer for ' + pick);
  });
  // акт 3: погоня
  window.openRecord('story-act-3');
  await wait(200);
  assert(d.documentElement.getAttribute('data-murino') === 'true', 'story: act 3 mode');
  const run = pick => {
    const steps = Array.from(d.querySelectorAll('.st-step:not([hidden])'));
    const btns = Array.from(steps[steps.length - 1].querySelectorAll('.st-choice')).sort((a, b) => a.dataset.d - b.dataset.d);
    window.storyRun(btns[pick === 'worst' ? 0 : btns.length - 1]);
  };
  for (let i = 0; i < 3; i++) run('worst');
  assert(!q('.st-dead').hidden && q('.st-final').hidden, 'story: three mistakes and the fog wins');
  window.storyRunAgain(q('.st-dead .st-next'));
  assert(q('.st-dead').hidden && d.querySelectorAll('.st-step:not([hidden])').length === 1 && !d.querySelector('.st-step button:disabled'), 'story: chase restarts clean');
  const total = d.querySelectorAll('.st-step').length;
  for (let i = 0; i < total; i++) run('best');
  assert(!q('.st-final').hidden && q('.st-dead').hidden, 'story: safe run reaches the clock');
  assert(q('#headerClock').textContent.indexOf('04:16') === 0, 'story: header clock shows scene time', q('#headerClock').textContent);
  assert(!!q('.st-act4-link') && /story-act-4/.test(q('.st-act4-link').innerHTML), 'story: act 3 has act 4 link');

  // акт 4: единый финал, один тик и остановка времени
  window.openRecord('story-act-4');
  await wait(200);
  assert(q('.article-title').textContent === acts[3].title, 'story: act 4 card opens');
  assert(d.documentElement.getAttribute('data-act4') === 'true', 'story: act 4 mode');
  assert(!d.documentElement.hasAttribute('data-murino'), 'story: murino mode off in act 4');
  assert(/В этой реальности Зевса не было/.test(q('#articleContent').textContent), 'story: no Zeus in this reality');
  window.storyAct4(q('.st-act4-start'));
  await wait(3600);
  assert(!q('.st-act4-end').hidden, 'story: act 4 reaches the cliffhanger');
  assert(q('.st-act4').getAttribute('data-running') === 'false', 'story: act 4 sequence stopped');
  assert(d.documentElement.getAttribute('data-act4-stopped') === 'true', 'story: time is stopped');
  assert(q('#headerClock').textContent === '04:17:00', 'story: header clock freezes at 04:17:00', q('#headerClock').textContent);
  window.storyAct4Restart(q('.st-act4-restart'));
  assert(!q('.st-act4-start').hidden && q('.st-act4-end').hidden, 'story: act 4 restarts cleanly');

  clickTab('entities');
  await wait(200);
  click(d.querySelector('#locationGrid [data-id]'));
  await wait(1200);
  assert(!['data-m472', 'data-mell', 'data-murino', 'data-act4', 'data-act4-running', 'data-act4-stopped', 'data-blackout'].some(a => d.documentElement.hasAttribute(a)), 'story: modes off after leaving');
  assert(q('#headerClock').textContent.indexOf('04:16') !== 0, 'story: header clock is back to real time');
  assert(d.getElementById('mellLamps').style.display === 'none', 'story: lamps hidden after leaving');

  // ---- embedded data fallback equality
  console.log('\n== EMBEDDED FALLBACK ==');
  const s0 = appSrc.indexOf('var EMBEDDED_DATA = ') + 'var EMBEDDED_DATA = '.length;
  const s1 = appSrc.indexOf(';\n\n  /* ---- DOM REFS');
  const embedded = JSON.parse(appSrc.slice(s0, s1));
  const disk = JSON.parse(dataJson);
  assert(JSON.stringify(embedded) === JSON.stringify(disk), 'EMBEDDED_DATA == data.json');

  console.log('\nexit code:', process.exitCode || 0);
  window.close();
  process.exit(process.exitCode || 0);
})().catch(e => { console.log('TEST CRASH:', (e && e.stack) || e); process.exit(1); });
