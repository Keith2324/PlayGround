// IRON VEIL — menu flow, armory, settings, tactical HUD.
import {
  DEFAULT_SETTINGS, GRAPHICS_PRESETS, PRIMARY_WEAPONS, SECONDARY_WEAPONS, MUZZLES, OPTICS,
  UNDERBARRELS, CAMOS, GEAR, MAPS, LIGHTING, DEFAULT_LOADOUT, DEFAULT_MATCH,
  computeLoadout, getItem, ICONS, CROSSHAIR_COLORS,
} from './data.js';
import { clamp, projectPoint } from './math.js';

const $ = (id) => document.getElementById(id);
const fmtPct = (v) => `${Math.round(v * 100)}%`;

export class UI {
  constructor(game, audio, settings) {
    this.game = game;
    this.audio = audio;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.loadout = this.loadStorage('ironveil.loadout.v1', DEFAULT_LOADOUT);
    this.match = this.loadStorage('ironveil.match.v1', DEFAULT_MATCH);
    this.screen = 'menu';
    this.settingsOpen = false;
    this.settingsReturn = 'menu';
    this.fps = 60;
    this.hudAcc = 0;
    this.markerAcc = 0;
    this.compassChildren = [];
    this.hitInds = [];
    this.markerEls = { squad: new Map(), enemy: new Map(), obj: new Map() };
    this.lastAmmo = -1;
    this.lastHealth = -1;
    this.lastScore = { alpha: -1, bravo: -1 };
    this.killfeedItems = [];
    this.cacheDom();
    this.buildCompass();
    this.bindMenu();
    this.bindLoadout();
    this.bindSettings();
    this.bindPause();
    this.bindScoreboard();
    this.renderLoadout();
    this.applySettings(false);
    this.showScreen('menu');
    // Keep the title menu anchored to the currently selected operation.
    $('menu-settings-btn').addEventListener('click', () => this.openSettings('menu'));
    $('btn-settings').addEventListener('click', () => this.openSettings('menu'));
    this.updateMenuStats();
  }

  loadStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return { ...fallback, ...JSON.parse(raw) };
    } catch {}
    return { ...fallback };
  }

  save() {
    try {
      localStorage.setItem('ironveil.settings.v1', JSON.stringify(this.settings));
      localStorage.setItem('ironveil.loadout.v1', JSON.stringify(this.loadout));
      localStorage.setItem('ironveil.match.v1', JSON.stringify(this.match));
    } catch {}
  }

  cacheDom() {
    this.screens = {
      menu: $('screen-menu'), loadout: $('screen-loadout'), pause: $('screen-pause'),
      scoreboard: $('screen-scoreboard'), settings: $('screen-settings'),
    };
    this.hud = $('hud');
    this.compassStrip = $('compass-strip');
    this.crosshair = $('crosshair');
    this.hitmarker = $('hitmarker');
    this.killfeed = $('killfeed');
    this.worldMarkers = $('world-markers');
    this.dmgNumbers = $('damage-numbers');
    this.minimap = $('minimap');
    this.minimapCtx = this.minimap.getContext('2d');
    this.toastEl = $('match-toast');
    this.toastTimer = null;
    this.objBanner = $('objective-banner');
    this.objBannerTimer = null;
  }

  showScreen(name) {
    this.screen = name;
    for (const [key, el] of Object.entries(this.screens)) {
      if (key === 'settings') continue;
      el?.classList.toggle('active', key === name);
    }
    this.hud.classList.toggle('active', name === 'match');
    document.body.classList.toggle('in-match', name === 'match');
    if (name === 'menu') this.game.showMenuPreview();
    if (name === 'loadout') this.game.showLoadoutPreview(this.loadout);
    if (name === 'pause' || name === 'scoreboard') this.game.setUIPaused(true);
    else this.game.setUIPaused(false);
  }

  hideScreens() {
    for (const el of Object.values(this.screens)) el?.classList.remove('active');
    this.hud.classList.remove('active');
  }

  /* ============================== MENU ============================== */
  bindMenu() {
    $('btn-deploy').addEventListener('click', () => {
      this.audio.init(); this.audio.ui('deploy');
      this.match.singlePlayer = true;
      this.openLoadout('primary');
    });
    $('btn-skirmish').addEventListener('click', () => {
      this.audio.init(); this.audio.ui('deploy');
      this.match.singlePlayer = false;
      this.openLoadout('match');
    });
    $('btn-loadout').addEventListener('click', () => {
      this.audio.init(); this.audio.ui();
      this.match.singlePlayer = false;
      this.openLoadout('primary');
    });
    $('loadout-back').addEventListener('click', () => {
      this.audio.ui();
      this.showScreen('menu');
    });
    $('btn-start-match').addEventListener('click', () => this.deploy());
    $('btn-deploy')?.addEventListener('pointerdown', () => this.audio.init());
  }

  updateMenuStats() {
    let stats = { kd: '2.41', win: '68' };
    try { stats = JSON.parse(localStorage.getItem('ironveil.stats.v1')) || stats; } catch {}
    const kd = $('menu-stat-kd'), win = $('menu-stat-win');
    if (kd) kd.textContent = stats.kd || '2.41';
    if (win) win.textContent = stats.win || '68%';
  }

  openLoadout(tab = 'primary') {
    this.showScreen('loadout');
    this.switchLoadoutTab(tab);
    this.renderLoadout();
  }

  /* ============================== LOADOUT ============================== */
  bindLoadout() {
    document.querySelectorAll('.loadout-tab').forEach(tab => {
      tab.addEventListener('click', () => { this.audio.ui(); this.switchLoadoutTab(tab.dataset.tab); });
    });
    document.querySelectorAll('[data-config="mode"] button').forEach(b => b.addEventListener('click', () => {
      this.match.mode = b.dataset.value; this.audio.ui(); this.renderLoadout();
    }));
    document.querySelectorAll('[data-config="friendlyFire"] button').forEach(b => b.addEventListener('click', () => {
      this.match.friendlyFire = b.dataset.value === 'on'; this.audio.ui(); this.renderLoadout();
    }));
    $('score-limit').addEventListener('input', (e) => {
      this.match.scoreLimit = +e.target.value;
      $('score-limit-val').textContent = this.match.scoreLimit;
      this.updateRangeFill(e.target);
      $('deploy-mode-name').textContent = `${this.match.mode === 'tdm' ? 'TDM' : 'DOMINATION'} // ${this.match.scoreLimit}`;
      this.save();
    });
    $('round-time').addEventListener('input', (e) => {
      this.match.roundTime = +e.target.value;
      $('round-time-val').textContent = this.formatTime(this.match.roundTime);
      this.updateRangeFill(e.target);
      this.save();
    });
    // Let the horizontal rails scroll with touch while suppressing page gestures.
    document.querySelectorAll('.card-rail').forEach(rail => {
      let tracking = false, id = null, startX = 0, startScroll = 0, moved = 0;
      rail.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        tracking = true; id = e.pointerId; startX = e.clientX; startScroll = rail.scrollLeft; moved = 0;
      });
      rail.addEventListener('pointermove', (e) => {
        if (!tracking || e.pointerId !== id) return;
        const d = e.clientX - startX;
        moved = Math.max(moved, Math.abs(d));
        if (moved > 7) { rail.scrollLeft = startScroll - d; e.preventDefault(); }
      });
      const end = (e) => { if (e.pointerId === id) tracking = false; };
      rail.addEventListener('pointerup', end);
      rail.addEventListener('pointercancel', end);
      rail.addEventListener('lostpointercapture', end);
    });
  }

  switchLoadoutTab(tab) {
    document.querySelectorAll('.loadout-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    document.querySelectorAll('.loadout-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === tab));
  }

  renderLoadout() {
    const l = this.loadout;
    const computed = computeLoadout(l);
    // Primary
    this.fillRail('primary', PRIMARY_WEAPONS.map(w => this.weaponCard(w, l.primary)));
    this.fillRail('secondary', SECONDARY_WEAPONS.map(w => this.weaponCard(w, l.secondary, true)));
    this.fillRail('muzzle', MUZZLES.map(m => this.compactCard(m, l.muzzle, 'muzzle', this.iconForMuzzle(m.id))));
    this.fillRail('optic', OPTICS.map(m => this.compactCard(m, l.optic, 'optic', ICONS.optic)));
    this.fillRail('mag', UNDERBARRELS.map(m => this.compactCard(m, l.mag, 'mag', this.iconForMag(m.id))));
    this.fillRail('camo', CAMOS.map(m => this.camoCard(m, l.camo)));
    this.fillRail('gear', GEAR.map(m => this.gearCard(m, l.gear)));
    this.fillRail('map', MAPS.map(m => this.mapCard(m, l.map)));
    this.fillLighting(l.lighting);
    this.bindCardSelects();

    $('option-count').textContent = '38';
    $('stat-mobility').style.width = `${computed.stats.mobility}%`;
    $('stat-control').style.width = `${computed.stats.control}%`;
    $('stat-range').style.width = `${computed.stats.range}%`;
    $('stat-power').style.width = `${computed.stats.power}%`;
    $('stat-mobility-num').textContent = Math.round(computed.stats.mobility);
    $('stat-control-num').textContent = Math.round(computed.stats.control);
    $('stat-range-num').textContent = Math.round(computed.stats.range);
    $('stat-power-num').textContent = Math.round(computed.stats.power);
    $('deploy-map-name').textContent = MAPS.find(m => m.id === l.map)?.name || 'URBAN COMPOUND';
    $('deploy-weather').textContent = `${LIGHTING.find(x => x.id === l.lighting)?.name || 'DAY'} / ${MAPS.find(m => m.id === l.map)?.time || 'CLEAR'}`;
    $('deploy-mode-name').textContent = this.match.mode === 'tdm' ? `TDM // ${this.match.scoreLimit}` : `DOMINATION // ${this.match.scoreLimit}`;
    $('deploy-primary').textContent = computed.primary.name;
    const m = this.match;
    document.querySelectorAll('[data-config="mode"] button').forEach(b => b.classList.toggle('active', b.dataset.value === m.mode));
    document.querySelectorAll('[data-config="friendlyFire"] button').forEach(b => b.classList.toggle('active', b.dataset.value === (m.friendlyFire ? 'on' : 'off')));
    $('score-limit').value = m.scoreLimit; $('score-limit-val').textContent = m.scoreLimit;
    $('round-time').value = m.roundTime; $('round-time-val').textContent = this.formatTime(m.roundTime);
    this.updateRangeFill($('score-limit')); this.updateRangeFill($('round-time'));
    $('loadout-summary').innerHTML =
      `<b>${computed.primary.name}</b><br>${computed.optic.name} // ${computed.muzzle.name}<br>` +
      `${computed.mag.name}<br>${computed.gear.name} // ${computed.camo.name}<br>` +
      `<span>${MAPS.find(x => x.id === l.map)?.name} // ${LIGHTING.find(x => x.id === l.lighting)?.name}</span>`;
    this.game.showLoadoutPreview(l);
    this.save();
  }

  bindCardSelects() {
    document.querySelectorAll('.loadout-pane .card[data-key]').forEach(card => {
      card.addEventListener('click', () => {
        const key = card.dataset.key, value = card.dataset.value;
        if (this.loadout[key] === value) return;
        this.loadout[key] = value;
        this.audio.init(); this.audio.ui();
        this.renderLoadout();
      });
    });
    document.querySelectorAll('.light-card').forEach(card => {
      card.addEventListener('click', () => {
        if (this.loadout.lighting === card.dataset.value) return;
        this.loadout.lighting = card.dataset.value;
        this.audio.init(); this.audio.ui();
        this.renderLoadout();
      });
    });
  }

  fillRail(key, html) {
    const rail = document.querySelector(`[data-rail="${key}"]`);
    if (rail) rail.innerHTML = html.join('');
  }

  weaponCard(w, selected, secondary = false) {
    const isSel = w.id === selected;
    const icon = w.code === 'SMG' ? ICONS.smg : w.code === 'SR' ? ICONS.sniper : w.code === 'PST' ? ICONS.pistol : w.code === 'KNF' ? ICONS.knife : ICONS.rifle;
    const power = clamp(w.damage * 2.05 + w.rpm / 80, 16, 99);
    const control = clamp(105 - (w.recoilV * 32 + w.recoilH * 22), 12, 98);
    const mobility = clamp(36 + w.mobility * 54, 8, 98);
    const range = clamp(w.range * .74, 10, 98);
    return `<button class="card ${isSel ? 'selected' : ''}" data-key="${secondary ? 'secondary' : 'primary'}" data-value="${w.id}">
      ${isSel ? '<span class="sel-mark">✓</span>' : ''}
      <div class="card-top"><span>${w.country} // ${w.code}</span><b>${w.fireModes[0]}</b></div>
      <div class="card-icon">${icon}<span class="big-type" style="position:absolute;right:4px;bottom:-6px;font-size:30px;opacity:.55">${w.code}</span></div>
      <h4>${w.name}</h4>
      <div class="card-sub">${w.desc}</div>
      <div class="card-stats">
        ${miniStat('POWER', power)}${miniStat('CTRL', control)}${miniStat('MOB', mobility)}${miniStat('RNG', range)}
      </div>
      <div class="recommend">${w.damage} DMG // ${w.rpm} RPM</div>
    </button>`;
  }

  compactCard(item, selected, key, icon) {
    const isSel = item.id === selected;
    return `<button class="card ${isSel ? 'selected' : ''}" data-key="${key}" data-value="${item.id}">
      ${isSel ? '<span class="sel-mark">✓</span>' : ''}
      <div class="card-top"><span>${item.tag || 'MODULE'}</span><b>${isSel ? 'EQUIPPED' : 'AVAILABLE'}</b></div>
      <div class="card-icon">${icon}</div>
      <h4>${item.name}</h4>
      <div class="card-sub">${item.desc}</div>
    </button>`;
  }

  camoCard(item, selected) {
    const isSel = item.id === selected;
    return `<button class="card ${isSel ? 'selected' : ''}" data-key="camo" data-value="${item.id}">
      ${isSel ? '<span class="sel-mark">✓</span>' : ''}
      <div class="card-top"><span>CAMO</span><b>${item.tag}</b></div>
      <div class="card-icon"><div class="camo-dot" style="background:${item.weapon};box-shadow:inset 0 0 0 4px ${item.gear}, inset 0 0 18px #000"></div></div>
      <h4>${item.name}</h4>
      <div class="card-sub">${item.desc}</div>
    </button>`;
  }

  gearCard(item, selected) {
    const isSel = item.id === selected;
    const icon = item.id === 'helmet' ? ICONS.helmet : item.id === 'plate' || item.id === 'recon' || item.id === 'ghillie' ? ICONS.vest : item.id === 'nvg' ? ICONS.optic : ICONS.helmet;
    return `<button class="card ${isSel ? 'selected' : ''}" data-key="gear" data-value="${item.id}">
      ${isSel ? '<span class="sel-mark">✓</span>' : ''}
      <div class="card-top"><span>${item.tag}</span><b>${isSel ? 'EQUIPPED' : 'AVAILABLE'}</b></div>
      <div class="card-icon">${icon}</div>
      <h4>${item.name}</h4>
      <div class="card-sub">${item.desc}</div>
    </button>`;
  }

  mapCard(item, selected) {
    const isSel = item.id === selected;
    return `<button class="card ${isSel ? 'selected' : ''}" data-key="map" data-value="${item.id}" style="min-height:205px">
      ${isSel ? '<span class="sel-mark">✓</span>' : ''}
      <div class="card-top"><span>${item.lanes}</span><b>${item.size}</b></div>
      <div class="card-icon" style="height:76px;background:linear-gradient(145deg, ${item.palette[1]}33, ${item.palette[0]}11);border:1px solid rgba(255,255,255,.06)">${ICONS.map}</div>
      <h4>${item.name}</h4>
      <div class="card-sub">${item.desc}</div>
      <div class="recommend">${item.subtitle}</div>
    </button>`;
  }

  fillLighting(selected) {
    const rail = document.querySelector('[data-rail="lighting"]');
    if (!rail) return;
    rail.innerHTML = LIGHTING.map(l => `<button class="light-card ${l.id === selected ? 'selected' : ''}" data-value="${l.id}">
      <span class="light-icon" style="--l1:${l.a};--l2:${l.b}"></span><b>${l.name}</b><span>${l.desc}</span>
    </button>`).join('');
  }

  iconForMuzzle(id) { return id === 'compensator' ? ICONS.compensator : id === 'flashhider' ? ICONS.flashhider : ICONS.suppressor; }
  iconForMag(id) { return id === 'extmag' || id === 'fastmag' ? ICONS.mag : ICONS.grip; }

  deploy() {
    if (this.game.deploying) return;
    this.audio.init();
    this.audio.ui('deploy');
    this.game.deploying = true;
    this.showScreen('match');
    try {
      this.game.startMatch(this.loadout, this.match);
      this.game.deploying = false;
      this.showScreen('match');
    } catch (err) {
      this.game.deploying = false;
      console.error(err);
      this.showError('DEPLOYMENT FAILED: ' + err.message);
      this.showScreen('menu');
    }
  }

  /* ============================== SETTINGS ============================== */
  bindSettings() {
    $('settings-close').addEventListener('click', () => { this.audio.ui(); this.closeSettings(); });
    $('settings-reset').addEventListener('click', () => {
      this.settings = { ...DEFAULT_SETTINGS };
      this.applySettings(true);
      this.audio.ui();
      this.toast('SETTINGS RESTORED TO DEFAULTS');
    });
    document.querySelectorAll('.settings-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.settings-tab').forEach(t => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.settings-pane').forEach(p => p.classList.toggle('active', p.dataset.spane === tab.dataset.stab));
        this.audio.ui();
      });
    });
    document.querySelectorAll('.settings-pane .range').forEach(input => {
      input.addEventListener('input', () => {
        const key = input.dataset.setting;
        const v = +input.value;
        this.settings[key] = v;
        this.reflectOne(key);
        this.updateRangeFill(input);
        this.applyRuntimeSetting(key);
        this.save();
      });
    });
    document.querySelectorAll('[data-setting] .segmented, .segmented[data-setting]').forEach(seg => {
      const key = seg.dataset.setting;
      seg.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          const raw = btn.dataset.value;
          const v = raw === 'off' || raw === 'on' ? raw : (isNaN(+raw) ? raw : +raw);
          this.settings[key] = v;
          if (key === 'renderScale') this.settings.preset = 'custom';
          this.reflectOne(key);
          this.applyRuntimeSetting(key);
          this.save(); this.audio.ui();
        });
      });
    });
    document.querySelectorAll('.color-swatches').forEach(group => {
      const key = group.dataset.setting;
      group.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          this.settings[key] = btn.dataset.value;
          this.reflectOne(key); this.applyRuntimeSetting(key); this.save(); this.audio.ui();
        });
      });
    });
    document.querySelectorAll('.toggle[data-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle;
        this.settings[key] = !this.settings[key];
        this.reflectOne(key);
        this.applyRuntimeSetting(key);
        this.save(); this.audio.ui();
      });
    });
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset;
        const data = GRAPHICS_PRESETS[preset];
        this.settings = { ...this.settings, ...data, preset };
        this.applySettings(true);
        this.audio.ui();
        this.toast(`GRAPHICS PRESET // ${preset.toUpperCase()}`);
      });
    });
  }

  openSettings(returnTo = this.screen) {
    this.settingsReturn = returnTo;
    this.settingsOpen = true;
    this.reflectSettings();
    this.screens.settings.classList.add('active');
    this.audio.ui();
    if (returnTo === 'pause') this.game.setUIPaused(true);
  }

  closeSettings() {
    this.settingsOpen = false;
    this.screens.settings.classList.remove('active');
    if (this.settingsReturn === 'pause') this.screens.pause.classList.add('active');
    if (this.settingsReturn === 'menu') this.showScreen('menu');
    this.save();
  }

  reflectSettings() {
    for (const [key, val] of Object.entries(this.settings)) {
      const input = document.querySelector(`.range[data-setting="${key}"]`);
      if (input) { input.value = val; this.updateRangeFill(input); }
      document.querySelectorAll(`.segmented[data-setting="${key}"] button`).forEach(b => {
        b.classList.toggle('active', b.dataset.value === String(val));
      });
      document.querySelectorAll(`[data-setting="${key}"] button[data-value]`).forEach(b => {
        if (b.parentElement.classList.contains('color-swatches')) b.classList.toggle('active', b.dataset.value === val);
      });
      const t = document.querySelector(`.toggle[data-toggle="${key}"]`);
      if (t) t.classList.toggle('on', !!val);
      const label = document.querySelector(`[data-value-for="${key}"]`);
      if (label) label.innerHTML = this.formatSetting(key, val);
    }
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === this.settings.preset));
  }

  reflectOne(key) {
    const input = document.querySelector(`.range[data-setting="${key}"]`);
    if (input) { input.value = this.settings[key]; this.updateRangeFill(input); }
    document.querySelectorAll(`.segmented[data-setting="${key}"] button`).forEach(b => b.classList.toggle('active', b.dataset.value === String(this.settings[key])));
    document.querySelectorAll(`[data-setting="${key}"] button[data-value]`).forEach(b => {
      if (b.parentElement.classList.contains('color-swatches')) b.classList.toggle('active', b.dataset.value === this.settings[key]);
    });
    const t = document.querySelector(`.toggle[data-toggle="${key}"]`);
    if (t) t.classList.toggle('on', !!this.settings[key]);
    const label = document.querySelector(`[data-value-for="${key}"]`);
    if (label) label.innerHTML = this.formatSetting(key, this.settings[key]);
    document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === this.settings.preset));
  }

  formatSetting(key, v) {
    if (['hipSens', 'adsSens', 'hudScale', 'crosshairSize'].includes(key)) return `${(+v).toFixed(2)}x`;
    if (key === 'hudOpacity') return (+v).toFixed(2);
    if (['masterVol', 'sfxVol', 'footVol'].includes(key)) return fmtPct(v);
    if (key === 'fov') return `${Math.round(v)}&deg;`;
    if (key === 'renderScale') return `${(+v).toFixed(2)}x`;
    if (key === 'drawDistance') return `${Math.round(v)}m`;
    if (key === 'detail') return (+v).toFixed(2);
    if (key === 'crosshairColor') return CROSSHAIR_COLORS.find(c => c.id === v)?.name || 'CUSTOM';
    return String(v);
  }

  applySettings(reflect = true) {
    if (reflect) this.reflectSettings();
    document.documentElement.style.setProperty('--crosshair', this.settings.crosshairColor);
    document.documentElement.style.setProperty('--crosshair-scale', this.settings.crosshairSize);
    this.settings.crosshairColor = this.settings.crosshairColor;
    this.game.setSettings(this.settings);
    this.audio.setSettings(this.settings);
    if (this.game.input) this.game.input.setSettings(this.settings);
    this.save();
  }

  applyRuntimeSetting(key) {
    this.game.setSettings(this.settings);
    this.audio.setSettings(this.settings);
    if (this.game.input) this.game.input.setSettings(this.settings);
    document.documentElement.style.setProperty('--crosshair', this.settings.crosshairColor);
    document.documentElement.style.setProperty('--crosshair-scale', this.settings.crosshairSize);
    if (key === 'gyro') this.game.input.toggleGyro(this.settings.gyro);
    this.save();
  }

  updateRangeFill(input) {
    if (!input) return;
    const min = +input.min || 0, max = +input.max || 100, v = +input.value;
    const p = (v - min) / (max - min) * 100;
    input.style.setProperty('--range-fill', `${p}%`);
  }

  /* ============================== PAUSE ============================== */
  bindPause() {
    $('pause-resume').addEventListener('click', () => { this.audio.ui(); this.game.togglePause(); });
    $('pause-settings').addEventListener('click', () => { this.audio.ui(); this.openSettings('pause'); });
    $('pause-restart').addEventListener('click', () => {
      this.audio.ui('deploy');
      this.hideScreens();
      this.game.restartMatch();
      this.showScreen('match');
    });
    $('pause-quit').addEventListener('click', () => {
      this.audio.ui();
      this.game.endMatchToMenu();
      this.showScreen('menu');
    });
  }

  showPause() {
    if (!this.game.matchActive) return;
    $('pause-match-info').innerHTML =
      `<b>${this.game.world?.mapId?.toUpperCase() || 'URBAN COMPOUND'}</b> // ${this.match.mode === 'tdm' ? 'TEAM DEATHMATCH' : 'DOMINATION'}<br>` +
      `ALPHA <b>${this.game.score.alpha}</b> — BRAVO <b>${this.game.score.bravo}</b> // ${this.formatTime(this.game.timeLeft)}<br>` +
      `KILLS <b>${this.game.player?.kills || 0}</b> // DEATHS <b>${this.game.player?.deaths || 0}</b>`;
    this.showScreen('pause');
  }

  hidePause() {
    this.screens.pause.classList.remove('active');
    this.showScreen('match');
  }

  /* ============================== SCOREBOARD ============================== */
  bindScoreboard() {
    $('btn-replay').addEventListener('click', () => {
      this.audio.ui('deploy');
      this.hideScreens();
      this.game.restartMatch();
      this.showScreen('match');
    });
    $('btn-score-loadout').addEventListener('click', () => {
      this.audio.ui();
      this.hideScreens();
      this.openLoadout('primary');
    });
    $('btn-score-menu').addEventListener('click', () => {
      this.audio.ui();
      this.game.endMatchToMenu();
      this.showScreen('menu');
    });
  }

  showScoreboard(game) {
    this.hud.classList.remove('active');
    this.screens.scoreboard.classList.add('active');
    this.screen = 'scoreboard';
    document.body.classList.remove('in-match');
    const won = game.winner === 'alpha';
    $('score-result').textContent = won ? 'VICTORY' : 'DEFEAT';
    $('score-result').classList.toggle('defeat', !won);
    $('score-subtitle').textContent = won ? 'TEAM ALPHA // OPERATION COMPLETE' : 'TEAM ALPHA // EXTRACTION REQUIRED';
    $('score-alpha-final').textContent = game.score.alpha;
    $('score-bravo-final').textContent = game.score.bravo;
    $('score-mode-final').textContent = `${game.match.mode === 'tdm' ? 'TEAM DEATHMATCH' : 'DOMINATION'} // ${game.world?.mapId?.toUpperCase() || 'URBAN COMPOUND'} // ${LIGHTING.find(l => l.id === game.loadout.lighting)?.name || 'DAY'}`;
    $('score-timer-final').textContent = this.formatTime(game.timeLeft);
    const all = [...game.units].sort((a, b) => b.score - a.score || b.kills - a.kills);
    const mvp = all[0];
    $('score-mvp').textContent = `MVP // ${mvp?.name || 'RAVEN-6'} ${mvp?.team === 'alpha' ? '// ALPHA' : '// BRAVO'}`;
    $('score-rows').innerHTML = all.map(u => `<div class="score-row ${u.team} ${u.isPlayer ? 'me' : ''}">
      <span class="name">${u.isPlayer ? '▸ ' : ''}${u.name} <small style="opacity:.4">${u.isPlayer ? 'YOU' : u.team.toUpperCase()}</small></span>
      <span>${u.kills}</span><span>${u.deaths}</span><span>${u.captures}</span><span class="score">${Math.round(u.score)}</span>
    </div>`).join('');
    // Update persistent career-ish stats.
    try {
      const stats = JSON.parse(localStorage.getItem('ironveil.stats.v1')) || { kd: '2.41', win: '68%' };
      const totalK = game.units.reduce((a, u) => a + u.kills, 0) || 1;
      const totalD = game.units.reduce((a, u) => a + u.deaths, 0) || 1;
      stats.kd = (totalK / totalD).toFixed(2);
      stats.win = `${won ? 68 + Math.round(Math.random() * 6) : 64 + Math.round(Math.random() * 6)}%`;
      localStorage.setItem('ironveil.stats.v1', JSON.stringify(stats));
    } catch {}
  }

  /* ============================== HUD ============================== */
  buildCompass() {
    for (let i = 0; i < 19; i++) {
      const span = document.createElement('span');
      this.compassStrip.appendChild(span);
      this.compassChildren.push(span);
    }
  }

  updateHUD(game, dt) {
    if (!game.matchActive) return;
    const p = game.player;
    if (!p) return;
    this.acc = (this.acc || 0) + dt;
    const throttle = this.acc > .065;
    if (throttle) this.acc = 0;
    const yawDeg = (game.camera.yaw * 180 / Math.PI + 360) % 360;
    // Compass moves every frame for smoothness.
    if (this.compassStrip) {
      const step = 15;
      const center = Math.round(yawDeg / step) * step;
      this.compassChildren.forEach((el, i) => {
        let b = (center + (i - 9) * step + 1080) % 360;
        let label = Math.round(b).toString().padStart(3, '0');
        if (b === 0 || b === 360) label = 'N';
        else if (b === 45) label = 'NE';
        else if (b === 90) label = 'E';
        else if (b === 135) label = 'SE';
        else if (b === 180) label = 'S';
        else if (b === 225) label = 'SW';
        else if (b === 270) label = 'W';
        else if (b === 315) label = 'NW';
        el.textContent = label;
        el.classList.toggle('card', ['N','NE','E','SE','S','SW','W','NW'].includes(label));
      });
      const offset = (yawDeg - center) / step * 47;
      this.compassStrip.style.transform = `translateX(calc(-50% + ${offset}px))`;
      $('bearing-readout').textContent = Math.round(yawDeg).toString().padStart(3, '0');
    }
    if (!throttle) {
      this.updateCrosshair(game);
      return;
    }

    // Score / clock / alive
    $('score-alpha').textContent = game.score.alpha;
    $('score-bravo').textContent = game.score.bravo;
    $('match-timer').textContent = this.formatTime(Math.max(0, game.timeLeft));
    $('match-mode-label').textContent = game.match.mode === 'tdm' ? 'TDM' : 'DOMINATION';
    $('alive-alpha').textContent = game.units.filter(u => u.team === 'alpha' && u.alive).length;
    $('alive-bravo').textContent = game.units.filter(u => u.team === 'bravo' && u.alive).length;

    // Ammo / weapon
    const w = game.activeWeapon;
    $('weapon-name').textContent = w.name;
    $('weapon-class').textContent = w.type;
    const ammo = Math.max(0, Math.floor(p.ammo));
    $('ammo-mag').textContent = ammo;
    $('ammo-reserve').textContent = p.reserve;
    $('firemode-label').textContent = p.fireMode;
    $('firemode-btn-label').textContent = p.fireMode;
    $('attachment-status').textContent = game.loadout.muzzle === 'suppressor' ? 'SUPPRESSED' : game.loadout.optic === 'acog' ? '4× OPTIC' : w.magName.split(' ')[0];
    const reloadBar = $('reload-bar');
    if (p.reloading > 0) {
      reloadBar.classList.add('show');
      reloadBar.firstElementChild.style.width = `${clamp(1 - p.reloading / p.reloadTime, 0, 1) * 100}%`;
    } else reloadBar.classList.remove('show');

    // Vital / stance
    $('health-num').textContent = Math.max(0, Math.round(p.health));
    const hb = $('health-bar-fill');
    hb.style.width = `${clamp(p.health / p.maxHealth, 0, 1) * 100}%`;
    hb.classList.toggle('low', p.health < 35);
    $('stance-readout').firstElementChild.textContent = p.stance === 0 ? 'STANDING' : p.stance === 1 ? 'CROUCHED' : 'PRONE';
    $('stamina-bar').firstElementChild.style.width = `${p.stamina}%`;
    this.tags = [];
    if (p.ads) this.tags.push('ADS');
    if (p.sprinting) this.tags.push('SPRINT');
    if (p.lean) this.tags.push(p.lean < 0 ? 'LEAN L' : 'LEAN R');
    if (game.nvActive) this.tags.push(game.loadout.gear === 'nvg' ? 'NV ACTIVE' : 'NV OPTIC');
    if (p.health < 35) this.tags.push('CRITICAL');
    $('status-tags').innerHTML = this.tags.map(t => `<span class="status-tag">${t}</span>`).join('');

    // Objectives
    game.world.objectives.forEach(o => {
      const chip = document.querySelector(`.objective-chip[data-obj="${o.id}"]`);
      if (!chip) return;
      chip.classList.toggle('alpha', o.owner === 'alpha');
      chip.classList.toggle('bravo', o.owner === 'bravo');
      chip.classList.toggle('contested', o.contested > 0);
    });

    // Respawn
    const wave = $('respawn-wave');
    if (!p.alive) {
      wave.classList.add('show');
      wave.querySelector('b').textContent = `0:${String(Math.max(0, Math.ceil(game.respawnTimer))).padStart(2, '0')}`;
    } else wave.classList.remove('show');

    // Squad
    const squad = game.units.filter(u => u.team === 'alpha').slice(0, 5);
    $('squad-list').innerHTML = squad.map(u => `<div class="squad-row ${u.isPlayer ? 'me' : ''} ${u.alive ? '' : 'dead'}">
      <b>${u.isPlayer ? 'YOU // RAVEN-6' : u.name}</b><span><i style="width:${clamp(u.health / u.maxHealth, 0, 1) * 100}%"></i></span>
    </div>`).join('');

    // Perf
    $('hud-perf').classList.toggle('show', this.settings.perfOverlay);
    $('fps-counter').textContent = `${Math.round(this.fps)} FPS`;
    $('ping-counter').textContent = `${game.ping} MS`;
    $('settings-fps').textContent = `${Math.round(this.fps)} FPS`;
    $('settings-auto-state').textContent = game.autoOptimized ? 'OPTIMIZED' : 'STANDBY';

    // Scope
    const scope = w.zoom >= 4 && p.ads && p.adsAmount > .65;
    $('scope-overlay').classList.toggle('show', scope);
    $('scope-zoom').textContent = `${w.zoom.toFixed(1)}X`;
    $('view-toggle').textContent = game.thirdPerson ? '1P' : '3P';
    document.body.classList.toggle('nv-on', game.nvActive);
    this.updateCrosshair(game);
    this.updateObjectiveChips(game);
  }

  updateCrosshair(game) {
    const p = game.player, w = game.activeWeapon;
    const size = this.settings.crosshairSize;
    const spread = game.crosshairSpread;
    const gap = (5 + spread * 9) * size;
    this.crosshair.style.setProperty('--gap', `${gap}px`);
    this.crosshair.style.opacity = p.ads ? (w.zoom >= 4 ? 0 : .16) : 1;
    this.crosshair.style.transform = `scale(${size})`;
  }

  updateObjectiveChips(game) {
    // markers handled at lower frequency
  }

  updateMarkers(game, dt) {
    this.markerAcc += dt;
    if (this.markerAcc < .10) return;
    this.markerAcc = 0;
    const vp = game.renderer.vp;
    const w = game.renderer.width, h = game.renderer.height;
    const cssW = game.renderer.canvas.clientWidth, cssH = game.renderer.canvas.clientHeight;
    if (!vp || !cssW) return;
    const toScreen = (x, y, z) => {
      const p = projectPoint(vp, [x, y, z], w, h);
      if (!p) return null;
      return { x: p.x / w * cssW, y: p.y / h * cssH };
    };
    const seenSquad = new Set(), seenEnemy = new Set(), seenObj = new Set();
    const player = game.player;
    for (const u of game.units) {
      if (u.isPlayer || !u.alive) continue;
      const d = Math.hypot(u.pos.x - player.pos.x, u.pos.z - player.pos.z);
      if (d > (u.team === 'alpha' ? 95 : 62)) continue;
      if (u.team === 'bravo' && !game.hasLOSPlayer(u)) continue;
      const s = toScreen(u.pos.x, u.pos.y + (u.stance === 2 ? 1.9 : u.stance === 1 ? 1.5 : 2.12), u.pos.z);
      if (!s || s.x < 0 || s.x > cssW || s.y < 0 || s.y > cssH) continue;
      const map = u.team === 'alpha' ? this.markerEls.squad : this.markerEls.enemy;
      const key = u.id;
      let el = map.get(key);
      if (!el) {
        el = document.createElement('div');
        el.className = `world-marker ${u.team === 'alpha' ? 'squad' : 'enemy'}`;
        this.worldMarkers.appendChild(el); map.set(key, el);
      }
      el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%)`;
      el.style.display = 'flex';
      if (u.team === 'alpha') el.textContent = `${u.name.split(' ')[0]} ${Math.round(d)}m`;
      else el.textContent = d < 35 ? 'HOSTILE' : '';
      (u.team === 'alpha' ? seenSquad : seenEnemy).add(key);
    }
    for (const [key, el] of this.markerEls.squad) { if (!seenSquad.has(key)) el.style.display = 'none'; }
    for (const [key, el] of this.markerEls.enemy) { if (!seenEnemy.has(key)) el.style.display = 'none'; }
    for (const o of game.world.objectives) {
      const s = toScreen(o.x, 2.1, o.z);
      if (!s || s.x < -50 || s.x > cssW + 50 || s.y < -50 || s.y > cssH + 50) continue;
      const key = o.id;
      let el = this.markerEls.obj.get(key);
      if (!el) {
        el = document.createElement('div');
        el.className = 'world-marker objective';
        el.innerHTML = `<b><span>${o.id}</span></b><small></small>`;
        this.worldMarkers.appendChild(el); this.markerEls.obj.set(key, el);
      }
      el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%)`;
      el.classList.toggle('alpha', o.owner === 'alpha');
      el.classList.toggle('bravo', o.owner === 'bravo');
      el.querySelector('small').textContent = o.contested ? 'CONTESTED' : o.owner ? `${o.owner.toUpperCase()} // ${Math.round(o.progress)}%` : 'NEUTRAL';
      el.style.display = 'flex';
      seenObj.add(key);
    }
    for (const [key, el] of this.markerEls.obj) { if (!seenObj.has(key)) el.style.display = 'none'; }
    this.drawMinimap(game);
  }

  drawMinimap(game) {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const w = this.minimap.width, h = this.minimap.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath(); ctx.arc(w/2, h/2, w/2 - 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(4,9,7,.85)'; ctx.fillRect(0, 0, w, h);
    const half = game.world.half;
    const sc = (w - 22) / (half * 2);
    const px = (x) => w / 2 + x * sc;
    const pz = (z) => h / 2 + z * sc;
    // obstacles
    for (const c of game.world.colliders) {
      if (c.height < .4) continue;
      ctx.fillStyle = c.height > 2.5 ? 'rgba(139,155,139,.28)' : 'rgba(139,155,139,.16)';
      ctx.fillRect(px(c.minX), pz(c.minZ), (c.maxX - c.minX) * sc, (c.maxZ - c.minZ) * sc);
    }
    // zones
    for (const o of game.world.objectives) {
      ctx.strokeStyle = o.owner === 'alpha' ? 'rgba(87,200,255,.75)' : o.owner === 'bravo' ? 'rgba(255,91,78,.75)' : 'rgba(220,230,210,.45)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(px(o.x), pz(o.z), o.radius * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(8,14,11,.9)';
      ctx.font = '9px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.id, px(o.x), pz(o.z));
    }
    // teammate / seen enemy
    for (const u of game.units) {
      if (!u.alive || u.isPlayer) continue;
      if (u.team === 'bravo' && !game.hasLOSPlayer(u)) continue;
      ctx.fillStyle = u.team === 'alpha' ? '#57c8ff' : '#ff5b4e';
      ctx.beginPath(); ctx.arc(px(u.pos.x), pz(u.pos.z), u.team === 'alpha' ? 2.2 : 2.8, 0, Math.PI * 2); ctx.fill();
    }
    // player arrow
    const p = game.player;
    const cx = px(p.pos.x), cz = pz(p.pos.z);
    ctx.save(); ctx.translate(cx, cz); ctx.rotate(game.camera.yaw);
    ctx.fillStyle = '#c9ff3f';
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 5); ctx.lineTo(0, 3); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
    // view cone
    ctx.fillStyle = 'rgba(201,255,63,.06)';
    ctx.beginPath(); ctx.moveTo(cx, cz);
    ctx.arc(cx, cz, 16, game.camera.yaw - Math.PI/2 - .45, game.camera.yaw - Math.PI/2 + .45);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // ring ticks
    ctx.strokeStyle = 'rgba(201,255,63,.16)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(w/2, h/2, w/2 - 3, 0, Math.PI * 2); ctx.stroke();
  }

  showHitmarker(kill = false, head = false) {
    this.hitmarker.classList.remove('show'); void this.hitmarker.offsetWidth;
    this.hitmarker.classList.toggle('kill', kill);
    this.hitmarker.classList.add('show');
    if (this.settings.hitFlash) {
      const flash = document.getElementById('damage-flash');
      // subtle white hit bloom using the existing element with a class toggle
    }
  }

  addKill(killer, victim, weaponName, killerTeam) {
    const row = document.createElement('div');
    row.className = `kill-row ${killerTeam === 'bravo' ? 'team-bravo' : ''}`;
    row.innerHTML = `<span class="${killerTeam === 'alpha' ? 'k-a' : 'k-b'}">${killer}</span><span class="k-w">[${weaponName}]</span><span class="${victim.team === 'alpha' ? 'k-a' : 'k-b'}">${victim.name}</span>`;
    this.killfeed.appendChild(row);
    while (this.killfeed.children.length > 5) this.killfeed.firstElementChild.remove();
    setTimeout(() => row.remove(), 5200);
  }

  addHitDirection(angle) {
    const el = document.createElement('div');
    el.className = 'hit-ind';
    el.style.transform = `rotate(${angle}rad)`;
    document.getElementById('hit-indicators').appendChild(el);
    setTimeout(() => el.remove(), 850);
  }

  addDamageNumber(x, y, z, amount, crit, kill) {
    if (!this.settings.damageNumbers) return;
    const el = document.createElement('div');
    el.className = `dmg-num ${crit ? 'crit' : ''}`;
    el.textContent = `${Math.round(amount)}${crit ? ' ✦' : ''}${kill ? ' ☠' : ''}`;
    const p = projectPoint(this.game.renderer.vp, [x, y, z], this.game.renderer.width, this.game.renderer.height);
    const cw = this.game.renderer.canvas.clientWidth, ch = this.game.renderer.canvas.clientHeight;
    const pos = p ? { x: p.x / this.game.renderer.width * cw, y: p.y / this.game.renderer.height * ch } : { x: innerWidth/2, y: innerHeight/2 };
    el.style.left = `${pos.x}px`; el.style.top = `${pos.y}px`;
    this.dmgNumbers.appendChild(el);
    setTimeout(() => el.remove(), 700);
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), 1900);
  }

  banner(text, ms = 1800, label = 'OBJECTIVE') {
    this.objBanner.querySelector('small').textContent = label;
    $('objective-banner-text').textContent = text;
    this.objBanner.classList.add('show');
    clearTimeout(this.objBannerTimer);
    this.objBannerTimer = setTimeout(() => this.objBanner.classList.remove('show'), ms);
  }

  setFPS(fps) {
    this.fps = fps;
    if (this.screen === 'match') $('settings-fps').textContent = `${Math.round(fps)} FPS`;
  }

  formatTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  showError(msg) {
    const el = $('boot-error');
    el.hidden = false;
    el.textContent = `IRON VEIL // SYSTEM FAULT\n\n${msg}\n\nReload the page or update your browser.`;
  }
}

function miniStat(label, value) {
  return `<div class="mini-stat"><span>${label}</span><i><b style="width:${clamp(value,0,100)}%"></b></i><em>${Math.round(value)}</em></div>`;
}
