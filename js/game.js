// IRON VEIL — match state machine, squad creation, tactical HUD integration.
import { Renderer } from './gl.js';
import { World, buildStudio, LIGHT_ENVS } from './world.js';
import { TouchControls } from './input.js';
import {
  computeLoadout, PRIMARY_WEAPONS, SECONDARY_WEAPONS, GEAR, CAMOS, MUZZLES, OPTICS,
} from './data.js';
import { Effects } from './effects.js';
import { clamp, lerp, rand, randInt, dist, DEG, cameraBasis } from './math.js';
import { updateAI, alertBot } from './ai.js';
import {
  updatePlayer, tryPlayerFire, botFire, updateProjectiles, updateGrenadeList,
  damageUnit, startReload, swapWeapon, updatePlayerCamera, throwPlayerGrenade,
  updateParticlesAndCamera,
} from './combat.js';
import { renderGame } from './render.js';

const ALPHA_NAMES = ['RAVEN-6', 'GHOST-2', 'SABER-4', 'NOMAD-7', 'KESTREL-9'];
const BRAVO_NAMES = ['VIPER-1', 'REAPER-3', 'HAVOC-5', 'WRAITH-8', 'JACKAL-0'];
const SPAWN_WAVE = 7.5;

export class Game {
  constructor(canvas, audio, settings) {
    this.canvas = canvas;
    this.audio = audio;
    this.settings = { ...settings };
    this.renderer = new Renderer(canvas, this.settings);
    this.input = new TouchControls(this);
    this.input.setSettings(this.settings);
    this.mode = 'menu';
    this.matchActive = false;
    this.ended = false;
    this.uiPaused = false;
    this.deploying = false;
    this.thirdPerson = false;
    this.units = [];
    this.projectiles = [];
    this.grenades = [];
    this.particles = [];
    this.score = { alpha: 0, bravo: 0 };
    this.timeLeft = 360;
    this.respawnTimer = SPAWN_WAVE;
    this.matchElapsed = 0;
    this.ui = null;
    this.ping = 18 + Math.round(Math.random() * 16);
    this.autoOptimized = false;
    this.lowFpsTime = 0;
    this.optimizeCooldown = 0;
    this.viewKick = 0;
    this.muzzleFlash = 0;
    this.damageOverlay = 0;
    this.shake = 0;
    this.shakeX = 0; this.shakeY = 0;
    this.lookVelX = 0; this.lookVelY = 0;
    this.gyroPrev = null;
    this.crosshairSpread = 1;
    this.hitFlash = 0;
    this.playerMuzzle = null;
    this.playerMuzzleWeapon = null;
    this.zoneAccum = { alpha: 0, bravo: 0 };
    this.nvActive = false;
    this.effects = new Effects(this.settings);
    this.camera = { pos: [0, 3, 8], yaw: 0, pitch: 0, roll: 0, fov: 82 };
    this.previewWorld = null;
    this.previewUnits = [];
    this.studioBatch = null;
    this.previewUnit = null;
    this.menuTime = 0;
    this.menuAngle = 0.7;
    this.fps = 60;
    this.previewMode = 'menu';
    this.loadout = null;
    this.match = { mode: 'domination', friendlyFire: false, scoreLimit: 50, roundTime: 360, singlePlayer: true };
    this.world = null;
    this.player = null;
    this.computed = null;
    this.deployCount = 0;
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', () => setTimeout(this.resize, 160));
    this.resize();
    this.showMenuPreview();
  }

  resize() {
    this.renderer.resize();
  }

  setUI(ui) { this.ui = ui; }

  setSettings(s) {
    this.settings = { ...s };
    this.effects.setSettings(s);
    this.renderer.setQuality(this.settings);
    if (this.input) this.input.setSettings(this.settings);
    if (this.world) this.updateNV();
  }

  updateNV() {
    const night = this.loadout?.lighting === 'night' || this.loadout?.lighting === 'dusk';
    this.nvActive = !!(this.computed?.gear?.id === 'nvg' && night);
    document.body.classList.toggle('nv-on', this.nvActive);
  }

  /* ------------------------------------------------------------------ */
  /* Menu / loadout dioramas                                             */
  /* ------------------------------------------------------------------ */
  showMenuPreview() {
    this.mode = 'menu';
    this.previewMode = 'menu';
    this.matchActive = false;
    this.input.setActive(false);
    if (!this.previewWorld) {
      const s = { ...this.settings, detail: Math.min(this.settings.detail, .8), drawDistance: 120 };
      this.previewWorld = new World({ map: 'urban', lighting: 'dusk', camo: 'matte' }, s);
      this.previewUnits = this.makePreviewSquad();
      this.effects.reset();
    }
  }

  makePreviewSquad() {
    const squad = [];
    const poses = [
      { x: -1.8, z: 2.8, yaw: .55, name: 'GHOST-2', gear: 'helmet', camo: 'matte' },
      { x: 2.4, z: 3.4, yaw: -2.6, name: 'SABER-4', gear: 'plate', camo: 'desert' },
      { x: .2, z: 5.6, yaw: 3.05, name: 'NOMAD-7', gear: 'boonie', camo: 'woodland' },
    ];
    for (let i = 0; i < poses.length; i++) {
      const p = poses[i];
      const weapon = PRIMARY_WEAPONS[i % 2];
      squad.push({
        id: 'preview' + i, team: 'alpha', name: p.name, pos: { x: p.x, y: 0, z: p.z },
        yaw: p.yaw, aimYaw: p.yaw, aimPitch: 0, health: 100, maxHealth: 100, alive: true,
        gearId: p.gear, camoColor: CAMOS.find(c => c.id === p.camo)?.gear || '#35443a',
        weapon, walkPhase: rand(0, 6), moveSpeed: 0, stance: 0, loadoutMuzzle: i % 2 ? 'suppressor' : 'compensator',
        optic: i % 2 ? 'reddot' : 'holo',
      });
    }
    return squad;
  }

  showLoadoutPreview(loadout) {
    this.mode = 'loadout';
    this.previewMode = 'loadout';
    this.matchActive = false;
    this.input.setActive(false);
    if (!this.studioBatch) this.studioBatch = buildStudio();
    const w = computeLoadout(loadout);
    const camo = CAMOS.find(c => c.id === loadout.camo) || CAMOS[0];
    this.previewUnit = {
      id: 'operator', team: 'alpha', name: 'RAVEN-6', pos: { x: 0, y: 0, z: 0 },
      yaw: 2.5, aimYaw: 2.5, aimPitch: -.03, health: w.maxHealth, maxHealth: w.maxHealth, alive: true,
      gearId: loadout.gear, camoColor: camo.gear, weapon: w.primary, walkPhase: 0, moveSpeed: 0,
      stance: 0, loadoutMuzzle: loadout.muzzle, optic: loadout.optic,
    };
    this.camera.pos = [4.7, 2.0, 6.1];
    this.camera.yaw = 2.5;
    this.camera.pitch = -.06;
    this.camera.fov = 38;
    this.camera.roll = 0;
    this.effects.reset();
  }

  /* ------------------------------------------------------------------ */
  /* Deployment                                                          */
  /* ------------------------------------------------------------------ */
  startMatch(loadout, matchConfig) {
    this.deployCount++;
    this.loadout = { ...loadout };
    this.match = { ...matchConfig };
    this.computed = computeLoadout(this.loadout);
    const s = this.settings;
    this.world = new World(this.loadout, s);
    this.effects.reset();
    this.projectiles.length = 0;
    this.grenades.length = 0;
    this.units.length = 0;
    this.score = { alpha: 0, bravo: 0 };
    this.timeLeft = this.match.roundTime;
    this.matchElapsed = 0;
    this.respawnTimer = SPAWN_WAVE;
    this.ended = false;
    this.uiPaused = false;
    this.thirdPerson = false;
    this.zoneAccum = { alpha: 0, bravo: 0 };
    this.mode = 'match';
    this.previewMode = 'match';
    this.player = this.createPlayerUnit(0);
    this.units.push(this.player);
    for (let i = 1; i < 5; i++) {
      const u = this.createBotUnit('alpha', i, ALPHA_NAMES[i]);
      this.spawnUnit(u, i);
      this.units.push(u);
    }
    for (let i = 0; i < 5; i++) {
      const u = this.createBotUnit('bravo', i, BRAVO_NAMES[i]);
      this.spawnUnit(u, i);
      this.units.push(u);
    }
    this.spawnUnit(this.player, 0);
    this.camera.pos = [this.player.pos.x, 1.65, this.player.pos.z];
    this.camera.yaw = this.player.yaw;
    this.camera.pitch = 0;
    this.camera.fov = this.settings.fov;
    this.player.yaw = this.player.yaw;
    this.player.aimYaw = this.player.yaw;
    this.ammoState = [
      { ammo: this.computed.primary.mag, reserve: this.computed.primary.reserve, fireMode: this.computed.primary.fireModes[0] },
      { ammo: this.computed.secondary.mag, reserve: this.computed.secondary.reserve, fireMode: this.computed.secondary.fireModes[0] },
    ];
    this.player.slot = 0;
    this.player.ammo = this.ammoState[0].ammo;
    this.player.reserve = this.ammoState[0].reserve;
    this.player.fireMode = this.ammoState[0].fireMode;
    this.player.maxHealth = this.computed.primary.maxHealth;
    this.player.health = this.player.maxHealth;
    this.matchActive = true;
    this.input.setActive(true);
    this.input.setSettings(this.settings);
    this.audio.init();
    this.audio.startWind();
    this.updateNV();
    this.computeCamera(0);
    if (this.ui) {
      this.ui.match = this.match;
      this.ui.loadout = this.loadout;
      this.ui.toast(`${this.match.singlePlayer ? 'OFFLINE OPERATION' : 'SKIRMISH'} // ${this.world.mapId.toUpperCase()}`);
      this.ui.banner(this.match.mode === 'domination' ? 'SECURE ZONES A • B • C' : 'ELIMINATE HOSTILE SQUAD', 2600, 'MISSION');
    }
    this.audio.objective(true);
  }

  createPlayerUnit(index) {
    const spawn = this.world.spawns.alpha[index] || this.world.spawns.alpha[0];
    const loadout = this.computed;
    return {
      id: 'player', isPlayer: true, team: 'alpha', name: ALPHA_NAMES[0],
      pos: { x: spawn.x, y: 0, z: spawn.z },
      spawnIndex: index,
      yaw: spawn.yaw, aimYaw: spawn.yaw, aimPitch: 0,
      health: loadout.primary.maxHealth, maxHealth: loadout.primary.maxHealth,
      alive: true, kills: 0, deaths: 0, captures: 0, score: 0,
      ammo: loadout.primary.mag, reserve: loadout.primary.reserve,
      slot: 0, fireMode: loadout.primary.fireModes[0],
      reloading: 0, reloadTime: 1, fireCooldown: 0,
      stance: 0, crouchT: 0, sprinting: false, stamina: 100,
      ads: false, adsAmount: 0, adsHeld: false,
      lean: 0, leanAmount: 0, vy: 0, grounded: true,
      recoilPitch: 0, recoilYaw: 0, spread: 0,
      gearId: loadout.gear.id, camoColor: loadout.camo.gear,
      loadoutMuzzle: this.loadout.muzzle, optic: this.loadout.optic,
      weapon: loadout.primary, walkPhase: 0, moveSpeed: 0,
      grenades: 2, grenadeCd: 0, meleeCd: 0,
      stepTimer: 0, combatTimer: 0, lastDamageTime: -99, suppressed: 0,
      weaponSwap: 0, flash: 0,
    };
  }

  createBotUnit(team, index, name) {
    const spawn = this.world.spawns[team][index] || this.world.spawns[team][0];
    const base = PRIMARY_WEAPONS[randInt(0, PRIMARY_WEAPONS.length - 1)];
    const weapon = { ...base };
    const camo = CAMOS[randInt(0, CAMOS.length - 1)];
    const gear = GEAR[randInt(0, GEAR.length - 1)];
    weapon.recoilV *= rand(.9, 1.1);
    weapon.recoilH *= rand(.9, 1.1);
    const mag = weapon.mag;
    return {
      id: `${team}-bot-${index}-${this.deployCount}`,
      isPlayer: false, team, name,
      pos: { x: spawn.x, y: 0, z: spawn.z },
      spawnIndex: index,
      yaw: spawn.yaw, aimYaw: spawn.yaw, aimPitch: 0,
      health: 100, maxHealth: 100, alive: true,
      kills: 0, deaths: 0, captures: 0, score: 0,
      weapon, ammo: mag, reserve: weapon.reserve, reloading: 0, reloadTime: weapon.reload,
      fireMode: weapon.fireModes[0], fireCd: rand(.4, 1.4),
      burstLeft: 0, think: rand(0, .4), state: 'patrol', stateTime: 0,
      target: null, visible: false, acquired: 0, lastSeen: null, lastSeenTime: 0,
      path: null, pathIndex: 0, pathTimer: 0, dest: null,
      stance: 0, stanceTarget: 0, crouchT: 0, walkPhase: rand(0, 6),
      moveSpeed: 0, alert: 0, strafeTimer: 0, strafeDir: 1,
      gearId: gear.id, camoColor: camo.gear, loadoutMuzzle: ['suppressor','compensator','flashhider'][randInt(0,2)],
      optic: ['iron','reddot','holo','acog'][randInt(0,3)],
      stepTimer: rand(0, .4), sprinting: false, killsAtSpawn: 0,
    };
  }

  spawnUnit(u, index) {
    const list = this.world.spawns[u.team] || this.world.spawns.alpha;
    const spawn = list[index % list.length] || list[0];
    u.pos.x = spawn.x + rand(-.45, .45);
    u.pos.z = spawn.z + rand(-.35, .35);
    u.pos.y = 0;
    u.yaw = spawn.yaw;
    u.aimYaw = spawn.yaw;
    u.aimPitch = 0;
    u.health = u.maxHealth;
    u.alive = true;
    u.stance = 0;
    u.crouchT = 0;
    u.reloading = 0;
    u.fireCooldown = 0;
    u.fireCd = 0.5;
    u.target = null;
    u.visible = false;
    u.path = null;
    u.pathTimer = 0;
    u.state = 'patrol';
    u.stateTime = 0;
    u.alert = 0;
    u.moveSpeed = 0;
    u.sprinting = false;
    if (!u.isPlayer) {
      u.ammo = u.weapon.mag;
      u.reserve = u.weapon.reserve;
      u.think = rand(0, .4);
    } else {
      u.ads = false; u.adsAmount = 0; u.lean = 0; u.leanAmount = 0;
      u.vy = 0; u.grounded = true; u.recoilPitch = 0; u.recoilYaw = 0;
      u.grenades = 2; u.fireMode = this.computed.primary.fireModes[0];
      u.slot = 0;
    }
  }

  respawnUnit(u) {
    this.spawnUnit(u, u.spawnIndex);
    if (u.isPlayer) {
      this.ammoState = [
        { ammo: this.computed.primary.mag, reserve: this.computed.primary.reserve, fireMode: this.computed.primary.fireModes[0] },
        { ammo: this.computed.secondary.mag, reserve: this.computed.secondary.reserve, fireMode: this.computed.secondary.fireModes[0] },
      ];
      u.ammo = this.ammoState[0].ammo;
      u.reserve = this.ammoState[0].reserve;
      u.fireMode = this.ammoState[0].fireMode;
      u.ads = false; u.adsAmount = 0;
      this.camera.pos = [u.pos.x, 1.65, u.pos.z];
      this.audio.objective(true);
      this.ui?.banner('BACK IN THE FIGHT', 1100, 'RESPAWN');
    }
  }

  get activeWeapon() {
    if (!this.player) return this.computed?.primary || PRIMARY_WEAPONS[0];
    if (!this.computed) return this.player.weapon;
    return this.player.slot === 0 ? this.computed.primary : this.computed.secondary;
  }

  get playerEye() {
    const p = this.player;
    return p.stance === 2 ? .55 : p.stance === 1 ? 1.06 : 1.62;
  }

  /* ------------------------------------------------------------------ */
  /* Input methods                                                       */
  /* ------------------------------------------------------------------ */
  onLook(dx, dy, firing = false) {
    if (!this.matchActive || this.uiPaused || this.ended || !this.player?.alive) return;
    const p = this.player;
    p.lastLookTime = this.matchElapsed;
    this.lookVelX = dx;
    this.lookVelY = dy;
    let scale = (p.ads ? this.settings.adsSens : this.settings.hipSens) * .00235;
    if (this.settings.aimAccel) {
      const v = Math.min(1, Math.hypot(dx, dy) / 22);
      scale *= .72 + v * .55;
    }
    let dYaw = dx * scale;
    let dPitch = dy * scale * (this.settings.invertY ? -1 : 1);
    p.yaw += dYaw;
    p.pitch = clamp((p.pitch || 0) - dPitch, -1.32, 1.28);
    this.applyAimAssist(dYaw * .42);
    p.aimYaw = p.yaw;
  }

  applyAimAssist(strength = 0) {
    if (this.settings.aimAssist === 'off' || !this.player?.alive) return;
    const p = this.player;
    if (!p.ads && this.settings.aimAssist !== 'standard') return;
    const amt = this.settings.aimAssist === 'standard' ? .06 : .025;
    const camYaw = p.yaw + p.recoilYaw;
    const camPitch = p.pitch + p.recoilPitch;
    let best = null, bestAng = .16;
    for (const u of this.units) {
      if (!u.alive || u.team === p.team) continue;
      if (!this.world.hasLOS(this.camera.pos?.[0] ?? p.pos.x, 1.6, this.camera.pos?.[2] ?? p.pos.z, u.pos.x, u.pos.y + 1.25, u.pos.z)) continue;
      const dx = u.pos.x - p.pos.x, dz = u.pos.z - p.pos.z;
      const yaw = Math.atan2(dx, -dz);
      const d = Math.hypot(dx, dz);
      const pitch = Math.atan2((u.pos.y + 1.2) - (p.pos.y + this.playerEye), d);
      const ang = Math.hypot(angleWrap(yaw - camYaw), pitch - camPitch);
      if (ang < bestAng) { bestAng = ang; best = { yaw, pitch, d }; }
    }
    if (best) {
      p.yaw += angleWrap(best.yaw - camYaw) * amt;
      p.pitch += (best.pitch - camPitch) * amt * .8;
      p.yaw += strength * .05;
    }
  }

  onGyro(alpha, beta, gamma) {
    if (!this.settings.gyro || !this.matchActive || this.uiPaused || !this.player?.alive) return;
    if (!this.gyroPrev) { this.gyroPrev = { a: alpha, b: beta }; return; }
    let da = alpha - this.gyroPrev.a;
    if (da > 180) da -= 360; if (da < -180) da += 360;
    const db = beta - this.gyroPrev.b;
    this.gyroPrev = { a: alpha, b: beta };
    const p = this.player;
    p.yaw -= da * .0022 * (p.ads ? 1 : 1.25);
    p.pitch = clamp(p.pitch + db * .0012, -1.3, 1.28);
  }

  beginFire() {
    if (!this.matchActive || this.uiPaused || this.ended) return;
    this.player.triggerHeld = true;
    if (!this.player.alive) return;
    tryPlayerFire(this, true);
  }
  endFire() {
    if (!this.player) return;
    this.player.triggerHeld = false;
  }
  clearAutoFire() { if (this.player) this.player.triggerHeld = false; }

  setADS(v) {
    if (!this.player) return;
    this.player.ads = !!v;
    if (v) {
      this.player.stance = 0;
      this.player.sprinting = false;
    }
  }
  setADSHold(v) {
    if (!this.player) return;
    this.player.adsHeld = !!v;
    if (this.settings.stanceMode === 'hold') this.setADS(v);
  }
  cycleStance() {
    if (!this.player?.alive) return;
    const p = this.player;
    p.stance = (p.stance + 1) % 3;
    p.ads = false;
    p.crouchT = p.stance === 0 ? 0 : p.stance === 1 ? .55 : .95;
    this.audio.ui();
  }
  setCrouchHeld(on) {
    if (!this.player?.alive) return;
    if (on) { this.player.stance = 1; this.player.crouchT = .55; }
    else if (this.player.stance === 1) { this.player.stance = 0; this.player.crouchT = 0; }
  }
  setLean(dir) {
    if (!this.player) return;
    this.player.lean = clamp(dir, -1, 1);
  }
  jump() {
    if (!this.player?.alive || this.player.stance === 2 || !this.player.grounded) return;
    this.player.vy = 4.5;
    this.player.grounded = false;
    this.player.stance = 0;
    this.audio.footstep(.3, this.world.info.surface);
  }
  reload() {
    if (!this.matchActive || !this.player?.alive) return;
    startReload(this, this.player);
  }
  throwGrenade() {
    if (!this.matchActive || !this.player?.alive) return;
    throwPlayerGrenade(this);
  }
  cycleFireMode() {
    if (!this.player) return;
    const w = this.activeWeapon;
    if (w.fireModes.length < 2) { this.ui?.toast(`${w.name} // ${w.fireModes[0]} ONLY`); return; }
    const i = w.fireModes.indexOf(this.player.fireMode);
    this.player.fireMode = w.fireModes[(i + 1) % w.fireModes.length];
    this.audio.ui();
    this.ui?.toast(`FIRE MODE // ${this.player.fireMode}`);
  }
  toggleSecondary() {
    if (!this.matchActive || !this.player?.alive) return;
    swapWeapon(this);
  }
  toggleView() {
    if (!this.matchActive) return;
    this.thirdPerson = !this.thirdPerson;
    if (this.thirdPerson) this.player.ads = false;
    this.audio.ui();
    this.ui?.toast(this.thirdPerson ? 'CAMERA // THIRD PERSON' : 'CAMERA // FIRST PERSON');
    this.computeCamera(0);
  }
  togglePause() {
    if (!this.matchActive || this.ended) return;
    if (this.uiPaused) this.ui?.hidePause();
    else this.ui?.showPause();
  }
  setUIPaused(v) {
    this.uiPaused = !!v;
    if (v) this.input.releaseAll();
  }
  restartMatch() {
    this.input.setActive(false);
    this.startMatch(this.loadout, this.match);
  }
  endMatchToMenu() {
    this.matchActive = false;
    this.ended = false;
    this.input.setActive(false);
    this.showMenuPreview();
  }

  /* ------------------------------------------------------------------ */
  /* Loop                                                                */
  /* ------------------------------------------------------------------ */
  update(dt) {
    dt = Math.min(dt, .05);
    if (this.mode === 'match' && this.matchActive && !this.uiPaused && !this.ended) {
      this.matchElapsed += dt;
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.finishMatch(this.score.alpha >= this.score.bravo ? 'alpha' : 'bravo');
      }
      updatePlayer(this, dt);
      for (const u of this.units) if (!u.isPlayer) updateAI(this, u, dt);
      updateProjectiles(this, dt);
      updateGrenadeList(this, dt);
      this.effects.update(dt, this.world);
      this.updateObjectives(dt);
      this.updateRespawnWave(dt);
      this.effects.ambient(this.camera, dt, false);
      this.lookVelX *= Math.exp(-9 * dt);
      this.lookVelY *= Math.exp(-9 * dt);
      this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);
      this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
      this.updateHUDData(dt);
      if (!this.ended) this.checkScoreLimit();
    } else if (this.mode === 'menu') {
      this.menuTime += dt;
      this.menuAngle += dt * .045;
      this.effects.update(dt, this.previewWorld);
      this.effects.ambient(this.camera, dt, true);
      this.updateMenuCamera();
    } else if (this.mode === 'loadout') {
      this.menuTime += dt;
      this.effects.update(dt, null);
      this.camera.yaw = 2.5 + Math.sin(this.menuTime * .14) * .065;
      this.camera.pitch = -.06 + Math.sin(this.menuTime * .11) * .015;
    } else if (this.mode === 'score') {
      this.effects.update(dt, this.world);
      updatePlayerCamera(this, dt);
    }
  }

  updateMenuCamera() {
    if (!this.previewWorld) return;
    const t = this.menuTime;
    const radius = 21 + Math.sin(t * .06) * 2.4;
    const x = Math.cos(this.menuAngle) * radius;
    const z = Math.sin(this.menuAngle) * radius;
    this.camera.pos = [x, 7.8 + Math.sin(t * .08) * .6, z];
    this.camera.yaw = Math.atan2(-x, z);
    this.camera.pitch = -.235;
    this.camera.roll = 0;
    this.camera.fov = 72;
  }

  updateHUDData(dt) {
    const p = this.player;
    if (!p) return;
    this.ping = clamp(16 + Math.sin(this.matchElapsed * .7) * 5 + (this.autoOptimized ? 4 : 0), 8, 47);
    this.computeCamera(dt);
    const w = this.activeWeapon;
    if (w) {
      this.playerMuzzleWeapon = w;
      if (!this.thirdPerson) {
        // Renderer path fills the exact muzzle position.
      } else {
        const b = cameraBasis(p.aimYaw, p.aimPitch);
        this.playerMuzzle = [p.pos.x + b.right[0] * .2 + b.forward[0] * 1.0, p.pos.y + 1.2 + b.up[1] * .05, p.pos.z + b.right[2] * .2 + b.forward[2] * 1.0];
      }
    }
  }

  computeCamera(dt) {
    updatePlayerCamera(this, dt);
  }

  updateObjectives(dt) {
    if (!this.world) return;
    if (this.match.mode === 'domination') {
      for (const o of this.world.objectives) {
        let a = 0, b = 0;
        for (const u of this.units) {
          if (!u.alive || u.pos.y > 1.2) continue;
          if (dist(u.pos.x, u.pos.z, o.x, o.z) <= o.radius) {
            if (u.team === 'alpha') a++; else b++;
          }
        }
        o.contested = (a > 0 && b > 0) ? 1 : 0;
        const near = a > b ? a : b;
        if (a === b || near === 0) {
          if (o.owner === null && o.progress > 0) o.progress = Math.max(0, o.progress - dt * .05);
          continue;
        }
        const team = a > b ? 'alpha' : 'bravo';
        if (o.owner === team) { o.progress = 1; continue; }
        if (o.capTeam && o.capTeam !== team) o.progress = Math.max(0, o.progress - dt * .22);
        if (o.progress <= 0.001) o.capTeam = team;
        o.progress = clamp(o.progress + dt * (.16 + near * .035) - (o.capTeam !== team ? dt * .19 : 0), 0, 1);
        if (o.progress >= 1) {
          const old = o.owner;
          o.owner = team;
          o.capTeam = null;
          o.progress = 1;
          if (old !== team) {
            this.score[team] = Math.min(this.match.scoreLimit, this.score[team] + 3);
            if (team === 'alpha') this.audio.objective(true);
            else this.audio.objective(false);
            this.ui?.banner(`${team.toUpperCase()} SECURED ${o.id}`, 1700, 'OBJECTIVE');
            for (const u of this.units) if (u.alive && u.team === team && dist(u.pos.x,u.pos.z,o.x,o.z) < o.radius + 2) u.captures++;
          }
        }
      }
      for (const team of ['alpha', 'bravo']) {
        const owned = this.world.objectives.filter(o => o.owner === team).length;
        if (owned) {
          this.zoneAccum[team] += dt * owned * .22;
          if (this.zoneAccum[team] >= 1) {
            const add = Math.floor(this.zoneAccum[team]);
            this.zoneAccum[team] -= add;
            this.score[team] = Math.min(this.match.scoreLimit, this.score[team] + add);
          }
        }
      }
      // objective callouts
      this.objCallout = (this.objCallout || 0) - dt;
      if (this.objCallout <= 0) {
        this.objCallout = 6.5;
        const contested = this.world.objectives.find(o => o.contested);
        if (contested) this.ui?.banner(`CONTESTED // ${contested.id}`, 1000, 'OBJECTIVE');
      }
    }
  }

  updateRespawnWave(dt) {
    this.respawnTimer -= dt;
    if (this.respawnTimer <= 0) {
      this.respawnTimer = SPAWN_WAVE;
      let any = false;
      for (const u of this.units) {
        if (!u.alive) { this.respawnUnit(u); any = true; }
      }
      if (any) {
        this.ui?.banner('RESPAWN WAVE INBOUND', 1300, 'REINFORCEMENTS');
        if (this.player.alive) this.audio.objective(true);
      }
    }
  }

  checkScoreLimit() {
    if (this.ended) return;
    if (this.score.alpha >= this.match.scoreLimit || this.score.bravo >= this.match.scoreLimit) {
      this.finishMatch(this.score.alpha >= this.score.bravo ? 'alpha' : 'bravo');
    }
  }

  finishMatch(winner) {
    if (this.ended) return;
    this.ended = true;
    this.winner = winner;
    this.matchActive = false;
    this.mode = 'score';
    this.input.setActive(false);
    this.audio.objective(winner === 'alpha');
    for (const u of this.units) u.alive = u.alive;
    setTimeout(() => {
      this.ui?.showScoreboard(this);
    }, 850);
    this.ui?.toast(winner === 'alpha' ? 'OPERATION COMPLETE // VICTORY' : 'OPERATION FAILED // DEFEAT');
  }

  updatePerformance(fps, dt) {
    this.fps = fps;
    this.optimizeCooldown -= dt;
    if (!this.settings.autoOptimize || !this.matchActive || this.uiPaused) { this.lowFpsTime = 0; return; }
    if (fps < 25) this.lowFpsTime += dt; else this.lowFpsTime = Math.max(0, this.lowFpsTime - dt * .5);
    if (this.lowFpsTime > 2.0 && this.optimizeCooldown <= 0) {
      this.lowFpsTime = 0;
      this.optimizeCooldown = 5;
      this.autoOptimized = true;
      let changed = false;
      if (this.settings.renderScale > .5) {
        this.settings.renderScale = Math.max(.5, +(this.settings.renderScale - .07).toFixed(2));
        changed = true;
      }
      if (this.settings.shadows !== 'off') {
        this.settings.shadows = this.settings.shadows === 'high' ? 'medium' : this.settings.shadows === 'medium' ? 'low' : 'off';
        changed = true;
      }
      if (this.settings.post !== 'off') { this.settings.post = 'off'; changed = true; }
      if (changed) {
        this.renderer.setQuality(this.settings);
        this.renderer.resize();
        if (this.ui) {
          this.ui.settings = this.settings;
          this.ui.reflectSettings();
          this.ui.save();
          this.ui.toast('AUTO-FPS // RENDER SCALE + SHADOWS REDUCED');
        }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Combat helpers used by modules                                      */
  /* ------------------------------------------------------------------ */
  botFire(u, target) {
    botFire(this, u, target);
  }

  alertEnemies(pos, radius, source) {
    for (const u of this.units) {
      if (!u.alive || u.isPlayer || u === source) continue;
      if (source && u.team === source.team) continue;
      if (dist(u.pos.x, u.pos.z, pos[0], pos[2]) > radius) continue;
      alertBot(this, u, source, .7);
    }
  }

  hasLOSPlayer(u) {
    if (!this.player) return false;
    const p = this.player;
    const eye = this.playerEye;
    return this.world.hasLOS(p.pos.x, p.pos.y + eye, p.pos.z, u.pos.x, u.pos.y + 1.35, u.pos.z);
  }

  addScore(team, amount) {
    this.score[team] = Math.min(this.match.scoreLimit, this.score[team] + amount);
  }

  get cameraForward() {
    return cameraBasis(this.camera.yaw, this.camera.pitch).forward;
  }
}

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
