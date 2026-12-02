import * as THREE from 'three';
import {
  WEAPONS, WEAPON_ORDER, ATTACHMENTS, CATEGORIES, DEFAULT_ATTACHMENTS,
  OPERATOR_CATEGORIES, OPERATOR_ITEMS, DEFAULT_OPERATOR, CALLSIGNS, MAPS, getMap,
  computeStats, displayStats, buildRating, findOpItem, operatorItems, bestRank, ATTACHMENT_COUNT
} from './data.js';
import { World } from './world.js';
import { Game } from './game.js';
import { WeaponPreview, OperatorPreview } from './previews.js';
import { clamp, swatch } from './util.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const SAVE = 'ironveil.save.v1';

const defaults = {
  mapId: 'al-mazrah', weaponId: 'm4a1',
  loadouts: JSON.parse(JSON.stringify(DEFAULT_ATTACHMENTS)),
  operator: { ...DEFAULT_OPERATOR },
  callsign: 'VIPER-06',
  settings: { sensitivity: 1, fov: 80, volume: .7 },
  xp: 0, kills: 0, best: 0
};
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE) || '{}');
    const out = { ...defaults, ...s, settings: { ...defaults.settings, ...(s.settings || {}) } };
    out.loadouts = { ...defaults.loadouts, ...(s.loadouts || {}) };
    for (const k of WEAPON_ORDER) out.loadouts[k] = { ...(defaults.loadouts[k] || {}), ...(out.loadouts[k] || {}) };
    out.operator = { ...defaults.operator, ...(s.operator || {}) };
    return out;
  } catch (e) { return JSON.parse(JSON.stringify(defaults)); }
}
const save = () => localStorage.setItem(SAVE, JSON.stringify(state));
let state = loadSave();

const renderer = new THREE.WebGLRenderer({
  canvas: $('#scene'), antialias: true, powerPreference: 'high-performance', stencil: false
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const worldCache = new Map();
function getWorld(id) {
  if (!worldCache.has(id)) worldCache.set(id, new World(id));
  return worldCache.get(id);
}

const game = new Game(renderer, onGameEvent);
let activeWorldId = null;

let weaponPreview = null, opPreview = null;
let current = 'boot';
let baseScreen = 'home';
let selectedCat = 'optic';
let detailAttachmentId = null;
let opCat = 'camo';
let opDetailId = null;
let toastTimer = 0;

const weaponSil = {
  m4a1: `<svg viewBox="0 0 100 34"><path d="M12 16h10l4-3h30l2 3h20v2H58l-2 3H34l-4 3H18v-3h-2v5h-3v-5H9v-2z" fill="currentColor" opacity=".85"/><rect x="35" y="22" width="7" height="8" fill="currentColor"/><rect x="23" y="22" width="4" height="7" fill="currentColor"/><rect x="45" y="12" width="15" height="2" fill="currentColor" opacity=".5"/></svg>`,
  ak12: `<svg viewBox="0 0 100 34"><path d="M10 16h12l4-3h28l3 3h22v2H57l-3 4H34l-3 2H20v-3h-2v5h-3v-5h-5v-2z" fill="currentColor" opacity=".85"/><rect x="38" y="21" width="8" height="9" fill="currentColor" transform="rotate(8 42 25)"/><rect x="22" y="21" width="4" height="7" fill="currentColor"/></svg>`,
  mp5: `<svg viewBox="0 0 100 34"><path d="M24 16h8l3-3h22l2 3h14v2H58l-2 3H37l-3 2h-8v-2h-2v5h-3v-5h-2v-2z" fill="currentColor" opacity=".85"/><rect x="38" y="20" width="6" height="9" fill="currentColor"/><rect x="29" y="21" width="4" height="6" fill="currentColor"/><path d="M73 16h12v2H73z" fill="currentColor" opacity=".5"/></svg>`,
  hdr: `<svg viewBox="0 0 100 34"><path d="M8 16h14l3-3h26l3 3h34v2H54l-3 3H28l-3 2H18v-3h-2v5h-3v-5H8v-2z" fill="currentColor" opacity=".85"/><rect x="36" y="20" width="7" height="8" fill="currentColor"/><rect x="23" y="21" width="4" height="6" fill="currentColor"/><rect x="48" y="10" width="22" height="3" fill="currentColor"/><circle cx="69" cy="11.5" r="2" fill="currentColor"/></svg>`
};

function topoThumb(map, i) {
  const seed = i * 13 + map.name.length;
  let paths = '';
  for (let c = 0; c < 7; c++) {
    const y = 40 + c * 18 + (seed % 7);
    let d = `M-20 ${y}`;
    for (let x = -20; x < 330; x += 40) {
      const yy = y + Math.sin((x + seed * 4) * .03 + c) * (6 + c * 2) + Math.cos(x * .07 + c) * 3;
      d += ` L${x} ${yy.toFixed(1)}`;
    }
    paths += `<path d="${d}" fill="none" stroke="rgba(225,240,205,.24)" stroke-width=".7"/>`;
  }
  let grid = '';
  for (let x = 0; x <= 300; x += 30) grid += `<path d="M${x} 0V160" stroke="rgba(225,240,205,.07)"/>`;
  for (let y = 0; y <= 160; y += 30) grid += `<path d="M0 ${y}H300" stroke="rgba(225,240,205,.07)"/>`;
  const marks = i === 0
    ? `<circle cx="188" cy="72" r="20" fill="none" stroke="rgba(255,90,70,.75)" stroke-width="1"/><circle cx="188" cy="72" r="3" fill="#ff5a46"/><path d="M188 44v10M188 90v10M160 72h10M206 72h10" stroke="rgba(255,90,70,.75)"/>`
    : i === 1
      ? `<rect x="152" y="50" width="42" height="26" fill="none" stroke="rgba(255,171,75,.7)"/><path d="M152 63h42M173 50v26" stroke="rgba(255,171,75,.5)"/><circle cx="92" cy="112" r="14" fill="none" stroke="rgba(255,90,70,.6)"/><path d="M92 92v8M92 124v8M72 112h8M104 112h8" stroke="rgba(255,90,70,.6)"/>`
      : `<circle cx="150" cy="80" r="24" fill="none" stroke="rgba(140,220,255,.7)"/><path d="M150 44v14M150 102v14M114 80h14M172 80h14" stroke="rgba(140,220,255,.6)"/><circle cx="150" cy="80" r="4" fill="#8fd8ff"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 160">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${map.palette.sky1}" stop-opacity=".5"/><stop offset="1" stop-color="#0a0d09" stop-opacity=".9"/></linearGradient></defs>
    <rect width="300" height="160" fill="url(#g)"/><rect width="300" height="160" fill="#0a0d09" opacity=".35"/>
    ${grid}${paths}${marks}
    <path d="M12 12h16M12 12v16M288 12h-16M288 12v16M12 148h16M12 148v-16M288 148h-16M288 148v-16" stroke="rgba(225,240,205,.4)" fill="none"/>
    <text x="20" y="145" font-family="monospace" font-size="6" letter-spacing="2" fill="rgba(230,240,215,.55)">RECON // ${map.name}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/* ================= screens ================= */
const screens = ['boot', 'home', 'deploy', 'gunsmith', 'operator', 'playing', 'pause', 'over', 'manual'];
function setScreen(name) {
  current = name;
  for (const s of screens) {
    const el = $('#screen-' + s);
    if (!el) continue;
    const on = s === name || (s === 'playing' && (name === 'pause' || name === 'over'));
    el.classList.toggle('active', on);
  }
  if (name === 'playing' || name === 'pause' || name === 'over') $('#screen-playing')?.classList.add('active');
}
function hideOverlays() { $('#screen-pause').classList.remove('active'); $('#screen-over').classList.remove('active'); $('#screen-manual').classList.remove('active'); }

function ensureWorld(id, view = 'menu') {
  if (activeWorldId !== id) {
    activeWorldId = id;
    game.setWorld(getWorld(id));
  }
  game.setPreview(view);
}

function showHome() {
  hideOverlays();
  setScreen('home');
  if (document.pointerLockElement) document.exitPointerLock();
  game.toMenu();
  ensureWorld(state.mapId, 'menu');
  updateHome();
  updateScoreHud();
  audioClick();
}
function showDeploy() {
  setScreen('deploy');
  renderMapCards();
  updateBriefing();
  ensureWorld(state.mapId, 'deploy');
  audioClick();
}
function showGunsmith() {
  setScreen('gunsmith');
  ensureWorld(state.mapId, 'menu');
  if (!weaponPreview) weaponPreview = new WeaponPreview(renderer);
  weaponPreview.active = current === 'gunsmith';
  opPreview && (opPreview.active = false);
  renderWeaponList();
  renderAttachments();
  updateSmithUI();
  audioClick();
}
function showOperator() {
  setScreen('operator');
  ensureWorld(state.mapId, 'menu');
  if (!opPreview) opPreview = new OperatorPreview(renderer);
  opPreview.active = current === 'operator';
  weaponPreview && (weaponPreview.active = false);
  renderOpCategories();
  renderOpItems();
  updateOpPreview();
  audioClick();
}
function showManual() {
  baseScreen = current;
  $('#screen-manual').classList.add('active');
  current = 'manual';
  audioClick();
}

function updateHome() {
  const w = WEAPONS[state.weaponId];
  const att = Object.keys(state.loadouts[state.weaponId] || {}).length;
  $('#home-op-name').textContent = state.callsign;
  $('#home-op-loadout').textContent = `${w.name} // ${att} ATTACHMENTS`;
  $('#home-rank').textContent = bestRank(state.xp);
  $('#home-xp').textContent = state.xp.toLocaleString();
  $('#home-kills').textContent = state.kills.toLocaleString();
  $('#home-op-badge').textContent = state.callsign.split('-')[0][0];
  const m = getMap(state.mapId);
  $('#home-map').textContent = m.name;
  $('.home-tip small').textContent = `${m.time} LOCAL // ${m.weather}`;
}

function updateBriefing() {
  const m = getMap(state.mapId);
  $('#brief-name').textContent = m.name;
  $('#brief-region').textContent = m.region;
  $('#brief-desc').textContent = m.desc;
  $('#brief-threat').textContent = m.threat;
  $('#brief-weather').textContent = m.weather;
  $('#brief-time').textContent = m.time;
  const w = WEAPONS[state.weaponId];
  const eq = state.loadouts[state.weaponId] || {};
  $('#brief-weapon').textContent = w.name;
  $('#brief-primary').textContent = `${w.name} // ${w.codename}`;
  const names = Object.values(eq).map(id => ATTACHMENTS.find(a => a.id === id)?.name).filter(Boolean);
  $('#brief-att').textContent = names.length ? names.slice(0, 3).join(' · ') + (names.length > 3 ? ` +${names.length - 3}` : '') : 'NO ATTACHMENTS';
  $('#brief-op').textContent = state.callsign;
}

function renderMapCards() {
  $('#map-list').innerHTML = MAPS.map((m, i) => `
    <button class="map-card ${m.id === state.mapId ? 'selected' : ''}" data-map="${m.id}">
      <div class="map-thumb">
        <div class="thumb-art" style="background-image:url('${topoThumb(m, i)}');background-size:cover;background-position:center"></div>
        <span class="thumb-tag">AO ${String(i + 1).padStart(2, '0')}</span>
        <span class="thumb-time">${m.time}</span>
      </div>
      <div class="map-card-body">
        <h3>${m.name}</h3>
        <div class="region">${m.region}</div>
        <div class="map-tags"><span class="threat">${m.threat} THREAT</span>${m.tags.map(t => `<span>${t}</span>`).join('')}</div>
      </div>
      <div class="map-arrow">${m.id === state.mapId ? '◆' : '→'}</div>
    </button>`).join('');
  $$('#map-list .map-card').forEach(card => {
    card.addEventListener('click', () => {
      state.mapId = card.dataset.map;
      save();
      renderMapCards(); updateBriefing(); updateHome();
      ensureWorld(state.mapId, 'deploy');
      audioClick();
    });
  });
}

/* ================= gunsmith ================= */
function renderWeaponList() {
  $('#weapon-list').innerHTML = WEAPON_ORDER.map(id => {
    const w = WEAPONS[id];
    const att = Object.keys(state.loadouts[id] || {}).length;
    return `<button class="weapon-item ${id === state.weaponId ? 'active' : ''}" data-weapon="${id}">
      <span class="weapon-ico">${weaponSil[id] || weaponSil.m4a1}</span>
      <span><b>${w.name}</b><small>${w.cls}</small></span>
      <span class="wi-count">${att ? att + ' ATT' : '—'}</span>
    </button>`;
  }).join('');
  $$('#weapon-list .weapon-item').forEach(b => b.addEventListener('click', () => {
    state.weaponId = b.dataset.weapon; save();
    renderWeaponList(); renderAttachments(); updateSmithUI();
    weaponPreview.setWeapon(state.weaponId, state.loadouts[state.weaponId]);
    audioClick();
  }));
  $('#attach-count').textContent = `${ATTACHMENT_COUNT} ATTACHMENTS`;
}

function updateSmithUI() {
  const w = WEAPONS[state.weaponId];
  const eq = state.loadouts[state.weaponId] || {};
  $('#sm-class').textContent = w.cls;
  $('#sm-name').innerHTML = `${w.name} <span>${w.codename}</span>`;
  $('#weapon-note').textContent = w.note;
  const camo = ATTACHMENTS.find(a => a.id === eq.camo);
  $('#stage-camo').textContent = camo ? camo.name : 'NO CAMO';
  const d = displayStats(state.weaponId, eq);
  $$('.stat').forEach(s => {
    const key = s.dataset.stat;
    const v = d[key] ?? 0;
    s.querySelector('.bar i').style.width = clamp(v, 0, 100) + '%';
    s.querySelector('b').textContent = v;
  });
  $('#sm-rating').textContent = buildRating(state.weaponId, eq);
  renderBuildSummary();
  if (weaponPreview) weaponPreview.setWeapon(state.weaponId, eq);
  renderAttachments();
  $('#attach-count').textContent = `${ATTACHMENT_COUNT} ATTACHMENTS`;
}

function renderBuildSummary() {
  const eq = state.loadouts[state.weaponId] || {};
  const rows = CATEGORIES.filter(c => c.id !== 'camo').map(c => {
    const a = ATTACHMENTS.find(x => x.id === eq[c.id]);
    return a ? `<div class="bs-row"><span>${c.short}</span><b>${a.name}</b></div>` : '';
  }).join('');
  const camo = ATTACHMENTS.find(x => x.id === eq.camo);
  $('#build-summary').innerHTML = rows || `<div class="bs-empty">NO ATTACHMENTS EQUIPPED</div>`;
  if (camo) $('#build-summary').insertAdjacentHTML('beforeend', `<div class="bs-row"><span>CAM</span><b>${camo.name}</b></div>`);
}

function renderAttachments() {
  const eq = state.loadouts[state.weaponId] || {};
  $('#attach-tabs').innerHTML = CATEGORIES.map(c => {
    const on = c.id === selectedCat;
    const equipped = !!eq[c.id];
    return `<button class="attach-tab ${on ? 'active' : ''} ${equipped ? 'equipped' : ''}" data-cat="${c.id}">${c.short}</button>`;
  }).join('');
  $$('#attach-tabs .attach-tab').forEach(b => b.addEventListener('click', () => {
    selectedCat = b.dataset.cat;
    detailAttachmentId = null;
    renderAttachments();
    audioClick();
  }));
  const cat = CATEGORIES.find(c => c.id === selectedCat);
  $('#attach-cat-name').textContent = cat.name;
  const list = ATTACHMENTS.filter(a => a.cat === selectedCat);
  $('#attach-list').innerHTML = list.map(a => {
    const on = eq[selectedCat] === a.id;
    return `<button class="attach-card ${on ? 'equipped' : ''}" data-att="${a.id}">
      <span class="attach-ico">${cat.icon}</span>
      <span><b>${a.name}</b><small>${a.tags ? a.tags.slice(0, 2).join(' · ') : ''}</small></span>
      <span class="attach-plus">${on ? '✓' : '+'}</span>
    </button>`;
  }).join('');
  $$('#attach-list .attach-card').forEach(card => {
    card.addEventListener('click', () => {
      const id = card.dataset.att;
      const l = { ...(state.loadouts[state.weaponId] || {}) };
      if (l[selectedCat] === id) delete l[selectedCat]; else l[selectedCat] = id;
      state.loadouts[state.weaponId] = l;
      save(); detailAttachmentId = id;
      updateSmithUI();
      audioClick();
    });
    card.addEventListener('mouseenter', () => { detailAttachmentId = card.dataset.att; renderAttachDetail(); });
  });
  const diff = eq[selectedCat];
  $('#attach-list-status').textContent = diff ? '1 / 1 EQUIPPED' : '0 / 1 EQUIPPED';
  if (!detailAttachmentId) detailAttachmentId = eq[selectedCat] || list[0].id;
  renderAttachDetail();
}

function renderAttachDetail() {
  const a = ATTACHMENTS.find(x => x.id === detailAttachmentId) || ATTACHMENTS[0];
  if (!a) return;
  const tags = (a.tags || []).map(t => {
    const cls = t.startsWith('+') ? 'up' : t.startsWith('-') ? 'down' : '';
    return `<span class="${cls}">${t}</span>`;
  }).join('');
  const eq = state.loadouts[state.weaponId]?.[a.cat] === a.id;
  $('#attach-detail').innerHTML = `<div class="ad-name">${a.name}<span>${eq ? 'EQUIPPED' : CATEGORIES.find(c => c.id === a.cat).name}</span></div>
    <p>${a.desc}</p><div class="ad-stats">${tags || '<span>COSMETIC</span>'}</div>`;
}

/* ================= operator ================= */
function renderOpCategories() {
  $('#op-cat-list').innerHTML = OPERATOR_CATEGORIES.map(c => {
    const n = operatorItems(c.id).length;
    return `<button class="op-cat ${c.id === opCat ? 'active' : ''}" data-opcat="${c.id}">
      <span class="oc-ico">${c.icon}</span>
      <span><b>${c.name}</b><small>${n} ITEMS</small></span>
      <span class="oc-count">${operatorItems(c.id).find(i => i.id === state.operator[c.id]) ? '●' : '○'}</span>
    </button>`;
  }).join('');
  $$('#op-cat-list .op-cat').forEach(b => b.addEventListener('click', () => {
    opCat = b.dataset.opcat;
    opDetailId = null;
    renderOpCategories(); renderOpItems();
    audioClick();
  }));
  $('#op-count').textContent = `${OPERATOR_ITEMS.length} ITEMS`;
  $('#op-callsign').textContent = state.callsign;
}

function renderOpItems() {
  const cat = OPERATOR_CATEGORIES.find(c => c.id === opCat);
  const items = operatorItems(opCat);
  $('#op-item-head').innerHTML = `${cat.name} <span>${items.length} ITEMS</span>`;
  $('#op-items').innerHTML = items.map(it => {
    const on = state.operator[opCat] === it.id;
    const bg = swatch(it.colors);
    return `<button class="op-item ${on ? 'equipped' : ''}" data-opitem="${it.id}">
      <span class="equipped-tag">EQUIPPED</span>
      <div class="op-swatch" style="background:${bg}"></div>
      <div class="op-item-body"><b>${it.name}</b><small>${cat.name}</small></div>
    </button>`;
  }).join('');
  $$('#op-items .op-item').forEach(b => {
    b.addEventListener('click', () => {
      state.operator[opCat] = b.dataset.opitem;
      save();
      renderOpItems(); renderOpCategories(); updateOpPreview();
      opDetailId = b.dataset.opitem; renderOpDetail();
      audioClick();
    });
    b.addEventListener('mouseenter', () => { opDetailId = b.dataset.opitem; renderOpDetail(); });
  });
  if (!opDetailId) opDetailId = state.operator[opCat] || items[0]?.id;
  renderOpDetail();
}

function renderOpDetail() {
  const it = findOpItem(opDetailId);
  if (!it) return;
  const cat = OPERATOR_CATEGORIES.find(c => c.id === it.cat);
  $('#op-detail').innerHTML = `<div class="od-name">${it.name}</div><p>${it.desc}</p><div class="ad-stats" style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px"><span style="font-family:var(--mono);font-size:6.5px;border:1px solid var(--line);padding:2px 5px;color:#a7b197">${cat.name}</span><span style="font-family:var(--mono);font-size:6.5px;border:1px solid rgba(200,241,75,.25);padding:2px 5px;color:var(--accent)">${state.operator[it.cat] === it.id ? 'EQUIPPED' : 'AVAILABLE'}</span></div>`;
}

function updateOpPreview() {
  if (!opPreview) return;
  opPreview.setOperator(state.operator, state.weaponId, state.loadouts[state.weaponId]);
  const camo = findOpItem(state.operator.camo);
  $('#op-stage-tag').textContent = camo ? camo.name : 'NO CAMO';
  $('#op-camo-name').textContent = camo ? camo.name.toUpperCase() : '—';
  $('#op-display-name').textContent = state.callsign;
  const eq = OPERATOR_CATEGORIES.filter(c => state.operator[c.id]).length;
  $('#op-kit-count').textContent = `${eq} / 6 EQUIPPED`;
}

function randomizeOp() {
  for (const c of OPERATOR_CATEGORIES) {
    const items = operatorItems(c.id);
    state.operator[c.id] = items[(Math.random() * items.length) | 0].id;
  }
  state.callsign = CALLSIGNS[(Math.random() * CALLSIGNS.length) | 0];
  save(); renderOpCategories(); renderOpItems(); updateOpPreview(); updateHome();
  toast('NEW OPERATOR KIT GENERATED');
}

/* ================= mission ================= */
function startMission() {
  if (game.audio) game.audio.init();
  ensureWorld(state.mapId, 'menu');
  setScreen('playing');
  $('#screen-pause').classList.remove('active');
  $('#screen-over').classList.remove('active');
  const eq = state.loadouts[state.weaponId] || {};
  game.settings = { ...state.settings };
  game.startMission({
    weaponId: state.weaponId, attachments: eq, operator: state.operator,
    mapId: state.mapId, settings: state.settings
  });
  resetHud();
  $('#controls-hint').classList.remove('hide');
  setTimeout(() => $('#controls-hint').classList.add('hide'), 12000);
  if (game.isTouch) $('#controls-hint').style.display = 'none';
  audioClick();
}

function resetHud() {
  $('#hud-map').textContent = getMap(state.mapId).name;
  $('#hud-weapon-name').textContent = WEAPONS[state.weaponId].name;
  $('#hud-weapon-class').textContent = WEAPONS[state.weaponId].cls;
  $('#hud-firemode').textContent = WEAPONS[state.weaponId].fire === 'BOLT' ? 'BOLT' : 'AUTO';
  $('#hud-op').textContent = state.callsign;
  $('#hud-att-count').textContent = `${Object.keys(state.loadouts[state.weaponId] || {}).length} ATT`;
  $('#killfeed').innerHTML = '';
  $('#wave-banner').classList.remove('show');
  $('#low-health').classList.remove('show');
  $('#crosshair').className = 'crosshair';
  $('#scope-overlay')?.classList.remove('show');
  buildCompass();
}

/* ================= game events ================= */
function onGameEvent(type, data) {
  if (type === 'paused') {
    $('#pause-map').textContent = game.world.cfg.name;
    $('#pause-wave').textContent = `WAVE ${clamp(game.hud.wave || game.wave || 1, 1, 5)} / 5`;
    setScreen('pause');
    $('#screen-pause').classList.add('active');
    return;
  }
  if (type === 'resumed') {
    $('#screen-pause').classList.remove('active');
    setScreen('playing');
    return;
  }
  if (type === 'mission-start') {
    $('#scope-overlay')?.classList.remove('show');
    return;
  }
  if (type === 'wave') {
    const banner = $('#wave-banner');
    banner.innerHTML = `<span>WAVE</span><b>${data.wave}</b><small>${data.wave === 1 ? 'HOSTILES INBOUND' : 'REINFORCEMENTS INBOUND'}</small>`;
    banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show');
    return;
  }
  if (type === 'wave-clear') {
    toast(`WAVE ${data.wave} CLEARED // +${data.bonus} SCORE`);
    return;
  }
  if (type === 'kill') {
    addKillfeed(data.name, data.head);
    showScoreFloat(`+${data.score}${data.head ? '  HEADSHOT' : ''}`);
    return;
  }
  if (type === 'hitmarker') {
    const hm = $('#hitmarker');
    hm.className = 'hitmarker' + (data.kill ? ' kill' : '');
    void hm.offsetWidth;
    hm.classList.add('show');
    return;
  }
  if (type === 'damage') {
    const df = $('#dmg-flash');
    df.classList.remove('show'); void df.offsetWidth; df.classList.add('show');
    return;
  }
  if (type === 'notify') {
    toast(`${data.text}${data.sub ? ' // ' + data.sub : ''}`);
    return;
  }
  if (type === 'gameover') {
    showGameOver(data);
    return;
  }
  if (type === 'reload-start') {
    $('#reload-hint').style.setProperty('--reload-time', `${data.duration}s`);
    return;
  }
  if (type === 'player-dead') {
    toast('OPERATIVE DOWN');
  }
}

function addKillfeed(name, head) {
  const kf = document.createElement('div');
  kf.className = 'kf';
  kf.innerHTML = `YOU <b>⌖</b> ${name}${head ? ' <span class="hs">HEADSHOT</span>' : ''}`;
  const feed = $('#killfeed');
  feed.prepend(kf);
  while (feed.children.length > 5) feed.lastChild.remove();
  setTimeout(() => kf.remove(), 4500);
}
function showScoreFloat(text) {
  const el = $('#score-float');
  el.textContent = text;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

function showGameOver(summary) {
  state.xp += summary.xp;
  state.kills += summary.kills;
  const isBest = summary.score > state.best;
  if (isBest) state.best = summary.score;
  save();
  updateHome();
  $('#over-kicker').textContent = summary.complete ? 'OPERATION COMPLETE' : 'MISSION FAILED';
  $('#over-title').textContent = summary.complete ? 'AO SECURED' : 'KIA';
  $('#over-sub').textContent = summary.complete ? 'All hostile waves eliminated. Extraction inbound.' : 'Operative down. The AO is still hot.';
  $('#over-waves').textContent = summary.waves;
  $('#over-kills').textContent = summary.kills;
  $('#over-headshots').textContent = summary.headshots;
  $('#over-acc').textContent = summary.accuracy + '%';
  $('#over-time').textContent = fmtTime(summary.time);
  $('#over-score').textContent = summary.score.toLocaleString();
  $('#over-xp').textContent = '+' + summary.xp.toLocaleString();
  $('#over-best').classList.toggle('show', isBest);
  $('.over-panel').classList.toggle('complete', summary.complete);
  setScreen('over');
  $('#screen-over').classList.add('active');
  if (document.pointerLockElement) document.exitPointerLock();
}

/* ================= HUD ================= */
let lastHud = {};
function buildCompass() {
  const strip = $('#compass-strip');
  const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  let html = '';
  for (let d = 0; d < 360; d += 15) {
    const major = d % 45 === 0;
    if (major) html += `<span data-deg="${d}" class="major">${labels[d] || d}</span>`;
    else html += `<span data-deg="${d}" class="tick"></span>`;
  }
  strip.innerHTML = html;
}
function updateHud() {
  if (!game.hud || !game.player) return;
  const h = game.hud;
  const set = (sel, val) => { const el = $(sel); if (el && el.textContent !== String(val)) el.textContent = val; };
  set('#hud-health-num', h.health ?? 100);
  set('#hud-ammo', h.ammo ?? 0);
  set('#hud-reserve', h.reserve ?? 0);
  set('#hud-grenades', h.grenades ?? 0);
  set('#hud-wave', `WAVE ${clamp(h.wave || 1, 1, 5)} / 5`);
  set('#hud-hostiles', h.hostiles ?? 0);
  set('#hud-score', String(h.score ?? 0).padStart(4, '0'));
  set('#hud-streak', 'x' + (h.streak || 1));
  $('#hud-health-bar').style.width = clamp(h.health ?? 100, 0, 100) + '%';
  $('#hud-health-bar').classList.toggle('low', (h.health ?? 100) < 35);
  $('#low-health').classList.toggle('show', (h.health ?? 100) < 35 && (h.alive ?? true));
  $('#reload-hint').classList.toggle('show', !!h.reloading);
  const ch = $('#crosshair');
  ch.classList.toggle('ads', (h.ads || 0) > .8 && !h.scoped);
  ch.classList.toggle('scope', !!h.scoped);
  $('#scope-overlay')?.classList.toggle('show', !!h.scoped);
  // spread gap
  const gap = 5 + (h.spread || .6) * 3.2;
  const t = $('.ch.t'), b = $('.ch.b'), l = $('.ch.l'), r = $('.ch.r');
  if (t) { t.style.transform = `translateY(${-gap + 5}px)`; b.style.transform = `translateY(${gap - 5}px)`; l.style.transform = `translateX(${-gap + 5}px)`; r.style.transform = `translateX(${gap - 5}px)`; }
  // compass
  const heading = ((-game.aim.yaw * 180 / Math.PI) % 360 + 360) % 360;
  for (const sp of $$('#compass-strip span')) {
    const d = Number(sp.dataset.deg);
    let diff = ((d - heading + 540) % 360) - 180;
    if (Math.abs(diff) > 68) { sp.style.display = 'none'; continue; }
    sp.style.display = '';
    sp.style.left = (50 + diff / 68 * 50) + '%';
  }
  set('#compass-deg', String(Math.round(heading)).padStart(3, '0'));
  // ammo pips
  const pips = $('#ammo-pips');
  const mag = Math.min(30, h.magSize || 30);
  if (pips.dataset.mag !== String(mag)) {
    pips.dataset.mag = String(mag);
    pips.innerHTML = Array.from({ length: mag }, () => '<i></i>').join('');
  }
  [...pips.children].forEach((p, i) => p.classList.toggle('empty', i >= (h.ammo || 0)));
  drawMinimap();
}
function drawMinimap() {
  const cv = $('#minimap');
  if (!cv || !game.world) return;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(7,12,7,.55)'; ctx.fillRect(0, 0, W, H);
  const b = game.world.bounds + 3;
  const px = x => (x / b * .5 + .5) * W;
  const pz = z => (z / b * .5 + .5) * H;
  // grid
  ctx.strokeStyle = 'rgba(200,241,75,.08)'; ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(W * i / 5, 0); ctx.lineTo(W * i / 5, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, H * i / 5); ctx.lineTo(W, H * i / 5); ctx.stroke();
  }
  // colliders
  for (const c of game.world.colliders) {
    const w = c.max.x - c.min.x, d = c.max.z - c.min.z;
    if (w * d < 1.4 || c.max.y < 1.2) continue;
    ctx.fillStyle = 'rgba(170,185,160,.2)';
    ctx.strokeStyle = 'rgba(200,215,185,.22)';
    ctx.fillRect(px(c.min.x), pz(c.min.z), w / b * .5 * W, d / b * .5 * H);
    ctx.strokeRect(px(c.min.x), pz(c.min.z), w / b * .5 * W, d / b * .5 * H);
  }
  // pickups
  for (const p of game.pickups) {
    ctx.save(); ctx.translate(px(p.pos.x), pz(p.pos.z)); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(200,241,75,.9)'; ctx.fillRect(-4, -4, 8, 8); ctx.restore();
  }
  // enemies
  for (const bot of game.bots) {
    if (bot.dead) continue;
    const x = px(bot.group.position.x), y = pz(bot.group.position.z);
    ctx.fillStyle = 'rgba(255,80,60,.95)';
    ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,80,60,.3)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 7 + Math.sin(performance.now() / 300) * 1.5, 0, Math.PI * 2); ctx.stroke();
  }
  // player
  const x = px(game.player.pos.x), y = pz(game.player.pos.z);
  const heading = ((-game.aim.yaw * 180 / Math.PI) % 360 + 360) % 360;
  ctx.save(); ctx.translate(x, y); ctx.rotate(heading * Math.PI / 180);
  const grd = ctx.createRadialGradient(0, 0, 2, 0, 0, 46);
  grd.addColorStop(0, 'rgba(200,241,75,.22)'); grd.addColorStop(1, 'rgba(200,241,75,0)');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 46, -Math.PI / 2 - .55, -Math.PI / 2 + .55); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8f14b';
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  // N
  ctx.fillStyle = 'rgba(220,235,200,.6)'; ctx.font = '9px monospace'; ctx.textAlign = 'center';
  ctx.fillText('N', W / 2, 12);
}

/* ================= settings ================= */
function initSettings() {
  const s = state.settings;
  const sens = $('#set-sens'), fov = $('#set-fov'), vol = $('#set-vol');
  sens.value = s.sensitivity; fov.value = s.fov; vol.value = s.volume;
  $('#set-sens-val').textContent = Number(s.sensitivity).toFixed(2);
  $('#set-fov-val').textContent = s.fov;
  $('#set-vol-val').textContent = Math.round(s.volume * 100);
  sens.oninput = () => { s.sensitivity = +sens.value; $('#set-sens-val').textContent = (+sens.value).toFixed(2); game.settings.sensitivity = s.sensitivity; save(); };
  fov.oninput = () => { s.fov = +fov.value; $('#set-fov-val').textContent = s.fov; game.settings.fov = s.fov; save(); };
  vol.oninput = () => { s.volume = +vol.value; $('#set-vol-val').textContent = Math.round(s.volume * 100); game.settings.volume = s.volume; game.audio && game.audio.setVolume(s.volume); save(); };
  $('#settings-panel')?.addEventListener('click', e => e.stopPropagation());
}

/* ================= actions ================= */
function audioClick() { game.audio && game.audio.init(); game.audio && game.audio.ui(true); }

document.addEventListener('click', e => {
  const back = e.target.closest('[data-action]');
  if (!back) return;
  const a = back.dataset.action;
  if (a === 'deploy') showDeploy();
  else if (a === 'gunsmith') showGunsmith();
  else if (a === 'operator') showOperator();
  else if (a === 'manual') showManual();
  else if (a === 'home') {
    hideOverlays();
    if (game.mode === 'playing' || game.mode === 'over') game.toMenu();
    showHome();
  }
  else if (a === 'start-mission') startMission();
  else if (a === 'reset-loadout') {
    state.loadouts[state.weaponId] = {};
    save(); updateSmithUI(); toast('BUILD RESET');
  }
  else if (a === 'randomize-op') randomizeOp();
  else if (a === 'resume') {
    $('#screen-pause').classList.remove('active');
    setScreen('playing'); game.resume();
  }
  else if (a === 'abort') {
    game.toMenu();
    hideOverlays();
    showHome();
  }
  else if (a === 'redeploy') { hideOverlays(); startMission(); }
});

document.addEventListener('mouseover', e => {
  const btn = e.target.closest('.menu-btn, .primary-btn, .map-card, .weapon-item, .attach-card, .op-item, .op-cat, .ghost-btn, .icon-btn');
  if (btn && !btn.dataset.hover) {
    btn.dataset.hover = '1';
    if (game.audio && game.audio.ctx) game.audio.ui(true);
    setTimeout(() => { delete btn.dataset.hover; }, 120);
  }
});

document.addEventListener('pointerdown', () => { if (game.audio) game.audio.init(); }, { once: true });
window.addEventListener('keydown', e => {
  if (e.code === 'Escape') {
    if (current === 'manual') { $('#screen-manual').classList.remove('active'); current = baseScreen; setScreen(baseScreen); }
    else if (current === 'pause') { $('#screen-pause').classList.remove('active'); setScreen('playing'); game.resume(); }
  }
});

/* ================= loop ================= */
const clock = new THREE.Clock();
let homeClockT = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), .06);
  if (current === 'gunsmith' && weaponPreview) {
    weaponPreview.active = true;
    weaponPreview.update(dt);
    weaponPreview.render();
  } else if (current === 'operator' && opPreview) {
    opPreview.active = true;
    opPreview.update(dt);
    opPreview.render();
  } else {
    game.update(dt);
    game.render();
    if (game.hud && (current === 'playing' || current === 'pause' || current === 'over')) updateHud();
  }
  homeClockT += dt;
  if (homeClockT > 1) {
    homeClockT = 0;
    const d = new Date();
    const el = $('#home-clock');
    if (el) el.textContent = [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
  }
}

function fmtTime(s) {
  s = Math.max(0, Math.floor(s));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/* ================= boot ================= */
function boot() {
  initSettings();
  ensureWorld(state.mapId, 'menu');
  game.camera.fov = 58;
  game.camera.updateProjectionMatrix();
  buildCompass();
  if (new URLSearchParams(location.search).has('debug')) {
    window.__iv = { game, get state() { return state; }, get screen() { return current; }, startMission, setScreen };
  }
  setTimeout(() => {
    setScreen('home');
    updateHome();
    audioClick();
    try { game.audio.beginAmbience(state.mapId === 'whiteout' ? 'snow' : 'desert'); } catch (e) {}
  }, 1350);
  loop();
}
boot();
