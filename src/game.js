import * as THREE from 'three';
import { computeStats, WEAPONS, findOpItem } from './data.js';
import { buildWeapon, buildSoldier } from './models.js';
import { FX } from './fx.js';
import { clamp, lerp, damp, rnd, disposeGroup } from './util.js';

const EYE = 1.66;
const CROUCH_EYE = 1.12;
const TOTAL_WAVES = 5;
const WAVE_COUNTS = [4, 6, 8, 10, 12];
const BOT_NAMES = ['HOSTILE', 'INSURGENT', 'RAIDER', 'MERC', 'CELL'];
const _dir = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

function raySphere(origin, dir, center, r) {
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : null;
}

export class Game {
  constructor(renderer, onEvent = () => {}) {
    this.renderer = renderer;
    this.onEvent = onEvent;
    this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, .03, 500);
    this.camera.rotation.order = 'YXZ';
    // Dedicated view-model lighting on layer 2 so the weapon reads clearly
    // against both sunlit sand and pitch-black night maps.
    this.camera.layers.enable(2);
    const vmAmb = new THREE.AmbientLight(0xf3f0e4, .5); vmAmb.layers.set(2);
    const vmKey = new THREE.PointLight(0xfff1d8, .95, 3.2, 2); vmKey.position.set(.55, .55, .28); vmKey.layers.set(2);
    const vmFill = new THREE.PointLight(0x9fc0dd, .6, 3, 2); vmFill.position.set(-.6, .08, .2); vmFill.layers.set(2);
    const vmRim = new THREE.PointLight(0xc3cfdd, .3, 2.4, 2); vmRim.position.set(0, -.2, -.75); vmRim.layers.set(2);
    this.camera.add(vmAmb, vmKey, vmFill, vmRim);
    this.mode = 'menu'; // menu | playing | over
    this.paused = true;
    this.viewMode = 'menu';
    this.world = null;
    this.scene = null;
    this.fx = null;
    this.audio = null;
    this.isTouch = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    this.settings = { sensitivity: 1, fov: 78, volume: .7 };
    this.keys = {};
    this.moveInput = new THREE.Vector2();
    this.lookDelta = { x: 0, y: 0 };
    this.aim = { yaw: 0, pitch: 0 };
    this.recoil = { p: 0, y: 0 };
    this.shake = 0;
    this.weaponGroup = null;
    this.stats = null;
    this.ammo = 0; this.reserve = 0;
    this.reloading = false; this.reloadT = 0; this.reloadStage = 0;
    this.trigger = false; this.adsHeld = false; this.adsT = 0; this.touchAds = false;
    this.fireCooldown = 0;
    this.spreadBloom = 0;
    this.sprint = false; this.crouch = false;
    this.grenades = 2;
    this.bots = [];
    this.projectiles = [];
    this.pickups = [];
    this.wave = 0; this.waveState = 'idle'; this.waveTimer = 0; this.spawnQueue = [];
    this.score = 0; this.streak = 0; this.kills = 0; this.headshots = 0; this.shots = 0; this.hits = 0;
    this.timeInAO = 0;
    this.hud = {};
    this.lastDamageT = 9; this.regenDelay = 4;
    this.bobT = 0;
    this.lastStep = 0;
    this.menuT = 0;
    this.deployT = 0;
    this.muzzleLight = null;
    this.lookSway = new THREE.Vector2();
    this.aimAssist = this.isTouch;
    this._bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  /* ================= world / lifecycle ================= */
  setWorld(world) {
    if (this.fx) this.fx.clear();
    this.world = world;
    this.scene = world.scene;
    this.scene.add(this.camera);
    this.fx = new FX(this.scene);
    this.audio = this.fx.audio;
    this.audio.setVolume(this.settings.volume);
    this.audio.beginAmbience(world.mapId === 'whiteout' ? 'snow' : 'desert');
    this.clearEntities();
    if (this.weaponGroup) { this.camera.remove(this.weaponGroup); disposeGroup(this.weaponGroup); this.weaponGroup = null; }
    this.setPreview(this.viewMode);
  }

  setPreview(mode) {
    this.viewMode = mode;
    this.mode = 'menu';
    this.paused = true;
    this.clearEntities();
    this.clearPickups();
    if (this.weaponGroup) this.weaponGroup.visible = false;
    this.camera.fov = 58; this.camera.updateProjectionMatrix();
    if (mode === 'deploy') this.deployT = 0;
  }

  toMenu() {
    this.mode = 'menu';
    this.paused = true;
    this.clearEntities();
    this.clearPickups();
    this.trigger = false;
    if (this.weaponGroup) this.weaponGroup.visible = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.camera.fov = 58; this.camera.updateProjectionMatrix();
  }

  startMission({ weaponId, attachments, operator, mapId, settings }) {
    if (settings) this.settings = { ...this.settings, ...settings };
    this.loadout = { weaponId, attachments };
    this.operator = operator;
    this.mode = 'playing';
    this.paused = false;
    this.wave = 0; this.waveState = 'pre'; this.waveTimer = 3.2;
    this.spawnQueue = []; this.bots = []; this.projectiles = []; this.pickups = [];
    this.score = 0; this.streak = 0; this.kills = 0; this.headshots = 0; this.shots = 0; this.hits = 0;
    this.timeInAO = 0; this.grenades = 2;
    this.stats = computeStats(weaponId, attachments);
    this.ammo = this.stats.mag; this.reserve = WEAPONS[weaponId].base.reserve;
    this.reloading = false; this.reloadT = 0;
    this.aim.yaw = this.world.playerYaw; this.aim.pitch = 0;
    this.recoil.p = 0; this.recoil.y = 0;
    this.player = {
      pos: this.world.playerStart.clone(),
      velY: 0, onGround: true, health: 100, alive: true,
      spread: 0, bloom: 0, damageFlash: 0
    };
    this.adsT = 0; this.adsHeld = false; this.touchAds = false; this.trigger = false;
    this.fireCooldown = 0; this.spreadBloom = 0; this.sprint = false; this.crouch = false;
    this.lastDamageT = 9;
    this.audio.init(); this.audio.beginAmbience(this.world.mapId === 'whiteout' ? 'snow' : 'desert');
    this.buildViewModel();
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(this.player.pos.x, EYE, this.player.pos.z);
    this.emit('mission-start', { mapId, wave: 1 });
    this.emit('notify', { text: 'MISSION START // HOSTILES INBOUND', sub: this.world.cfg.name });
    this.lockAt = performance.now();
    if (!this.isTouch) this.requestLock();
    if (this.isTouch) this.emit('touch-on', {});
  }

  requestLock() {
    const el = this.renderer.domElement;
    if (document.pointerLockElement === el) return;
    try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }

  pauseGame() {
    if (this.mode !== 'playing' || this.paused) return;
    this.paused = true;
    this.trigger = false; this.adsHeld = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emit('paused', {});
  }

  resume() {
    if (this.mode !== 'playing') return;
    this.paused = false;
    if (!this.isTouch) this.requestLock();
    this.emit('resumed', {});
  }

  buildViewModel() {
    if (this.weaponGroup) { this.camera.remove(this.weaponGroup); disposeGroup(this.weaponGroup); }
    const camo = findOpItem(this.operator?.camo)?.colors || ['#6d6248', '#4a4235'];
    const glove = findOpItem(this.operator?.gloves)?.colors || ['#4b4636'];
    this.weaponGroup = buildWeapon(this.loadout.weaponId, this.loadout.attachments, {
      arms: true, sleeve: camo, glove: glove[0]
    });
    this.weaponGroup.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
      o.layers.set(2);
    });
    // Lift the view-model out of pure silhouette: the player's weapon is lit
    // mostly from behind in first person, so give its materials a faint
    // self-lit component without touching the world-shared material instances.
    const seen = new Set();
    this.weaponGroup.traverse(o => {
      if (!o.isMesh || !o.material || seen.has(o.material)) return;
      seen.add(o.material);
      const m = o.material;
      if (m.emissive && m.color) m.emissive.copy(m.color).multiplyScalar(m.metalness > .4 ? .03 : .06);
      if (m.metalness > .45) { m.metalness = .38; m.roughness = Math.max(m.roughness || 0, .5); }
    });
    this.weaponGroup.position.set(.235, -.215, -.56);
    this.weaponGroup.scale.setScalar(.8);
    if (window.innerWidth < 700) {
      this.weaponGroup.position.set(.14, -.185, -.72);
      this.weaponGroup.scale.setScalar(.64);
    }
    this.weaponGroup.visible = true;
    this.camera.add(this.weaponGroup);
    this.weaponGroup.updateMatrixWorld(true);
    this.muzzleObj = this.weaponGroup.userData.muzzle;
    this.sightHeight = (this.weaponGroup.userData.sightHeight || .19) * this.weaponGroup.scale.x;
    this.vmBase = this.weaponGroup.position.clone();
    this.vmRot = this.weaponGroup.rotation.clone();
  }

  /* ================= input ================= */
  _bindInput() {
    window.addEventListener('keydown', e => {
      if (e.code === 'Escape') { if (this.mode === 'playing') this.pauseGame(); return; }
      if (this.mode !== 'playing' || this.paused) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyR') this.startReload();
      if (e.code === 'KeyG') this.throwGrenade();
      if (e.code === 'Space') { e.preventDefault(); this.jump(); }
      if (e.code === 'ControlLeft' || e.code === 'KeyC') { this.crouch = !this.crouch; }
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.trigger = false; });

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', e => {
      if (this.mode !== 'playing' || this.paused || this.isTouch) return;
      if (e.button === 0) { this.trigger = true; this.firePressed = true; }
      if (e.button === 2) this.adsHeld = true;
    });
    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.trigger = false;
      if (e.button === 2) this.adsHeld = false;
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('mousemove', e => {
      if (this.mode !== 'playing' || this.paused) return;
      if (!this.isTouch && document.pointerLockElement !== canvas) return;
      const s = .0021 * this.settings.sensitivity;
      this.aim.yaw -= e.movementX * s;
      this.aim.pitch = clamp(this.aim.pitch - e.movementY * s, -1.4, 1.4);
      this.lookDelta.x += e.movementX; this.lookDelta.y += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      if (performance.now() - (this.lockAt || 0) < 600) return;
      if (this.mode === 'playing' && !this.paused && !this.isTouch && document.pointerLockElement !== canvas) this.pauseGame();
    });
    // touch look
    let lookId = null, lx = 0, ly = 0;
    canvas.addEventListener('pointerdown', e => {
      if (!this.isTouch || this.mode !== 'playing' || this.paused) return;
      if (lookId !== null) return;
      lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!this.isTouch || e.pointerId !== lookId) return;
      const s = .0042 * this.settings.sensitivity;
      this.aim.yaw -= (e.clientX - lx) * s;
      this.aim.pitch = clamp(this.aim.pitch - (e.clientY - ly) * s, -1.4, 1.4);
      this.lookDelta.x += (e.clientX - lx) * 2; this.lookDelta.y += (e.clientY - ly) * 2;
      lx = e.clientX; ly = e.clientY;
    });
    const endLook = e => { if (e.pointerId === lookId) lookId = null; };
    canvas.addEventListener('pointerup', endLook);
    canvas.addEventListener('pointercancel', endLook);

    // joystick
    const zone = document.getElementById('joystick-zone');
    const knob = document.getElementById('joystick-knob');
    if (zone && knob) {
      let jid = null;
      const setStick = (e) => {
        const r = zone.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const max = r.width * .34;
        const d = Math.hypot(dx, dy);
        if (d > max) { dx *= max / d; dy *= max / d; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        this.moveInput.set(dx / max, -dy / max);
      };
      zone.addEventListener('pointerdown', e => {
        jid = e.pointerId; zone.setPointerCapture(e.pointerId); setStick(e); e.stopPropagation();
      });
      zone.addEventListener('pointermove', e => { if (e.pointerId === jid) { setStick(e); e.stopPropagation(); } });
      const resetStick = e => {
        if (e.pointerId === jid) { jid = null; knob.style.transform = ''; this.moveInput.set(0, 0); }
      };
      zone.addEventListener('pointerup', resetStick);
      zone.addEventListener('pointercancel', resetStick);
    }
    // action buttons
    document.querySelectorAll('[data-touch]').forEach(btn => {
      const act = btn.dataset.touch;
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        if (this.mode !== 'playing' || this.paused) return;
        btn.classList.add('pressed');
        if (act === 'fire') { this.trigger = true; this.firePressed = true; }
        if (act === 'ads') { this.touchAds = !this.touchAds; }
        if (act === 'reload') this.startReload();
        if (act === 'grenade') this.throwGrenade();
        if (act === 'jump') this.jump();
        if (act === 'crouch') this.crouch = !this.crouch;
        if (act === 'pause') this.pauseGame();
      });
      const up = e => { if (act === 'fire') this.trigger = false; btn.classList.remove('pressed'); };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
    });
  }

  jump() {
    if (this.player && this.player.onGround) { this.player.velY = 4.8; this.player.onGround = false; }
  }

  /* ================= firing ================= */
  startReload() {
    if (!this.stats || this.reloading || this.ammo >= this.stats.mag || this.reserve <= 0) {
      if (this.ammo === 0 && this.reserve <= 0) this.emit('notify', { text: 'NO AMMUNITION', sub: 'FIND A RESUPPLY CRATE' });
      return;
    }
    this.reloading = true;
    this.reloadT = 0;
    this.reloadStage = 0;
    this.adsHeld = false;
    this.audio.reload('out');
    this.emit('reload-start', { duration: this.stats.reload });
  }

  finishReload() {
    const need = this.stats.mag - this.ammo;
    const take = Math.min(need, this.reserve);
    this.ammo += take; this.reserve -= take;
    this.reloading = false;
    this.audio.reload('in');
  }

  throwGrenade() {
    if (this.mode !== 'playing' || this.paused || this.grenades <= 0) return;
    this.grenades--;
    this.audio.ui(false);
    const g = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshStandardMaterial({ color: 0x30352c, roughness: .6, metalness: .3 }));
    const eye = this._eyePos();
    g.position.copy(eye);
    this.scene.add(g);
    const dir = this._lookDir().clone();
    const vel = dir.multiplyScalar(13).add(new THREE.Vector3(0, 3.4, 0));
    const p = { mesh: g, pos: g.position, vel, fuse: 2.4, bounces: 0 };
    this.projectiles.push(p);
    g.position.addScaledVector(_right.set(1, 0, 0).applyAxisAngle(_up, this.aim.yaw), .3);
    this.emit('grenade', { count: this.grenades });
  }

  _eyePos() {
    return new THREE.Vector3(this.player.pos.x, this.player.pos.y + (this.crouch ? CROUCH_EYE : EYE), this.player.pos.z);
  }
  _lookDir() {
    this.camera.getWorldDirection(_dir);
    return _dir.clone();
  }

  fire() {
    if (this.mode !== 'playing' || this.paused || this.reloading) return;
    if (this.fireCooldown > 0) return;
    if (this.ammo <= 0) {
      this.audio.empty();
      this.fireCooldown = .22;
      if (this.reserve > 0) this.startReload();
      return;
    }
    const st = this.stats;
    this.ammo--;
    this.shots++;
    this.fireCooldown = 60 / st.rpm;
    if (WEAPONS[this.loadout.weaponId].fire === 'BOLT') this.fireCooldown = Math.max(this.fireCooldown, .55);
    this.audio.shot(WEAPONS[this.loadout.weaponId].cls, st.suppressed, 0);
    this.spreadBloom = Math.min(.024, this.spreadBloom + (this.adsT > .6 ? .0035 : .0068) * st.recoil / 1.4);
    const ads = this.adsT;
    const moveSpread = (Math.hypot(this.moveInput.x, this.moveInput.y) > .1 ? .009 : 0) + (this.sprint ? .02 : 0);
    const stance = this.crouch ? .6 : 1;
    const baseSpread = (.0045 * st.spread) * (1 - ads * .72) * stance + moveSpread * (1 - ads * .6) + this.spreadBloom * (1 - ads * .5);
    const dir = this._lookDir();
    if (this.aimAssist) {
      const assist = this._assistTarget(dir);
      if (assist) dir.lerp(assist.dir, .85).normalize();
    }
    const spread = baseSpread * (.35 + Math.random());
    dir.applyAxisAngle(_up, rnd(-spread, spread));
    _right.set(1, 0, 0).applyAxisAngle(_up, this.aim.yaw);
    dir.applyAxisAngle(_right, rnd(-spread, spread));
    dir.normalize();

    const eye = this.camera.position.clone();
    const hit = this._castShot(eye, dir, st.range * 1.35);
    this.camera.updateMatrixWorld(true);
    const muzzleWorld = new THREE.Vector3();
    if (this.muzzleObj) this.muzzleObj.getWorldPosition(muzzleWorld); else muzzleWorld.copy(eye).addScaledVector(dir, .6);
    const end = hit ? hit.point : eye.clone().addScaledVector(dir, Math.min(st.range * 1.35, 180));
    this.fx.tracer(muzzleWorld, end, st.suppressed ? 0xffe0a0 : 0xffcf86);
    this.fx.muzzle(muzzleWorld, dir, { scale: this.weaponGroup?.userData.muzzleFlashScale || 1, suppressed: st.suppressed });
    const rightV = new THREE.Vector3(1, 0, 0).applyAxisAngle(_up, this.aim.yaw);
    this.fx.shell(eye.clone().addScaledVector(rightV, .18).add(new THREE.Vector3(0, -.02, 0)).addScaledVector(dir, .25), new THREE.Vector3(1.4, .6, 0), 0xd4b25c);
    this.emit('shot', { ammo: this.ammo });

    if (hit) {
      this.hits++;
      if (hit.bot) {
        const head = hit.head;
        let dmg = st.damage * (head ? 2.1 : 1);
        const dist = hit.t;
        if (dist > st.range) dmg *= clamp(1 - (dist - st.range) / (st.range * 1.4), .55, 1);
        this.fx.blood(hit.point, dir, head);
        this._damageBot(hit.bot, dmg, head, hit.point);
        this.audio.hit(head);
        this.emit('hitmarker', { head, kill: hit.bot.dead });
      } else {
        this.fx.impact(hit.point, dir.clone().negate(), this.world.mapId === 'al-mazrah' ? 0xd9c49a : this.world.mapId === 'harbor' ? 0xaab0aa : 0xdfe8ea);
      }
    }
    // recoil
    const adsMul = lerp(1, .55, ads);
    const stanceMul = this.crouch ? .75 : 1;
    const kick = st.recoil * .009 * adsMul * stanceMul * rnd(.8, 1.2);
    this.recoil.p += kick;
    this.recoil.y += rnd(-.4, .4) * st.recoil * .004 * adsMul;
    this.shake = Math.min(.5, this.shake + .035 * st.recoil);
    if (WEAPONS[this.loadout.weaponId].fire === 'BOLT') this.audio.reload('bolt');
    if (this.ammo === 0 && this.reserve > 0) {
      setTimeout(() => { if (this.mode === 'playing' && this.ammo === 0 && !this.reloading) this.startReload(); }, 320);
    }
  }

  _assistTarget(dir) {
    let best = null, bestDot = .994;
    for (const b of this.bots) {
      if (b.dead) continue;
      const target = b.group.position.clone().add(new THREE.Vector3(0, 1.25, 0));
      const d = target.clone().sub(this.camera.position);
      const dist = d.length();
      if (dist > 55) continue;
      d.normalize();
      const dot = d.dot(dir);
      if (dot > bestDot && this.world.lineOfSight(this.camera.position, target)) {
        bestDot = dot; best = { dir: d };
      }
    }
    return best;
  }

  _castShot(origin, dir, maxDist) {
    const wallT = this.world.rayDistance(origin, dir, maxDist);
    let best = null;
    for (const b of this.bots) {
      if (b.dead) continue;
      const p = b.group.position;
      const head = _v.set(p.x, p.y + 1.68, p.z);
      let t = raySphere(origin, dir, head, .21);
      let headshot = true;
      if (!t) {
        for (const [y, r] of [[1.4, .27], [1.15, .3], [.88, .28], [.55, .24]]) {
          t = raySphere(origin, dir, _v.set(p.x, p.y + y, p.z), r);
          if (t) { headshot = false; break; }
        }
      }
      if (t && t < wallT && (!best || t < best.t)) {
        best = { bot: b, t, head: headshot, point: origin.clone().addScaledVector(dir, t) };
      }
    }
    if (best) return best;
    if (wallT < maxDist) return { bot: null, t: wallT, head: false, point: origin.clone().addScaledVector(dir, wallT) };
    return null;
  }

  _damageBot(bot, dmg, head, point) {
    if (bot.dead) return;
    bot.hp -= dmg;
    bot.flinch = .18;
    bot.lastHit = point;
    if (bot.hp <= 0) {
      bot.dead = true; bot.deathT = 0; bot.deathDir = Math.random() > .5 ? 1 : -1;
      this.kills++;
      if (head) this.headshots++;
      this.streak++;
      const points = 100 + (head ? 60 : 0) + Math.min(100, this.streak * 8);
      this.score += points;
      this.audio.kill();
      this.emit('kill', {
        name: bot.name, head, score: points, streak: this.streak,
        text: `${bot.name} ${head ? 'HEADSHOT' : 'ELIMINATED'}`, points
      });
      this.emit('hitmarker', { head, kill: true });
      // drop weapon / slump
      bot.group.traverse(o => { if (o.isMesh && o.material) { o.material = o.material.clone(); o.material.transparent = true; } });
    }
  }

  /* ================= mission flow ================= */
  endMission(complete) {
    if (this.mode === 'over') return;
    this.mode = 'over';
    this.paused = true;
    this.trigger = false;
    if (document.pointerLockElement) document.exitPointerLock();
    const accuracy = this.shots ? Math.round(this.hits / this.shots * 100) : 0;
    const xp = Math.round(this.score * .8) + this.wave * 100 + (complete ? 750 : 0);
    const summary = {
      complete, kills: this.kills, headshots: this.headshots, accuracy,
      score: this.score, waves: complete ? TOTAL_WAVES : Math.max(0, this.wave - 1),
      time: this.timeInAO, xp, streak: this.streak
    };
    this.emit('gameover', summary);
  }

  startWave() {
    this.wave++;
    this.waveState = 'active';
    const count = WAVE_COUNTS[Math.min(WAVE_COUNTS.length - 1, this.wave - 1)];
    this.spawnQueue = [];
    for (let i = 0; i < count; i++) {
      this.spawnQueue.push({ t: i * (1.15 - this.wave * .06), type: this._waveType(i) });
    }
    this.emit('wave', { wave: this.wave, total: TOTAL_WAVES, count });
    this.audio.wave();
  }

  _waveType(i) {
    if (this.wave >= 3 && i % 5 === 4) return 'heavy';
    if (this.wave >= 2 && i % 4 === 2) return 'marksman';
    if (i % 3 === 1) return 'scout';
    return 'rifleman';
  }

  _updateWaves(dt) {
    if (this.waveState === 'pre') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.startWave();
      return;
    }
    if (this.waveState === 'active') {
      if (this.spawnQueue.length) {
        for (const s of this.spawnQueue) s.t -= dt;
        const due = this.spawnQueue.filter(s => s.t <= 0);
        this.spawnQueue = this.spawnQueue.filter(s => s.t > 0);
        const alive = this.bots.filter(b => !b.dead).length;
        for (const s of due) {
          if (alive >= 3 + Math.ceil(this.wave * .9)) { this.spawnQueue.push({ ...s, t: 1 }); continue; }
          this.spawnBot(s.type);
        }
      }
      if (!this.spawnQueue.length && this.bots.every(b => b.dead)) {
        this.waveState = 'done';
        if (this.wave >= TOTAL_WAVES) {
          this.emit('notify', { text: 'AO SECURED', sub: 'ALL HOSTILE WAVES ELIMINATED' });
          setTimeout(() => this.endMission(true), 1200);
        } else {
          this.waveState = 'intermission';
          this.waveTimer = 9;
          this.score += 250 * this.wave;
          this.emit('wave-clear', { wave: this.wave, bonus: 250 * this.wave });
          this.spawnPickup();
        }
      }
    } else if (this.waveState === 'intermission') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.startWave();
    }
  }

  spawnBot(type = 'rifleman') {
    const cfg = {
      rifleman: { hp: 110, speed: 3.1, dmg: 11, interval: 1.5, spread: 4.5, range: 48, scale: 1 },
      heavy: { hp: 210, speed: 2.1, dmg: 15, interval: 1.9, spread: 5.5, range: 40, scale: 1.12 },
      marksman: { hp: 100, speed: 2.7, dmg: 24, interval: 2.6, spread: 1.4, range: 75, scale: 1.02 },
      scout: { hp: 85, speed: 4.0, dmg: 8, interval: 1.1, spread: 6.5, range: 30, scale: .96 }
    }[type] || {};
    const w = this.world;
    let spawn = null;
    const candidates = [...w.spawns].sort(() => Math.random() - .5);
    for (const c of candidates) {
      const dx = c.x - this.player.pos.x, dz = c.z - this.player.pos.z;
      if (Math.hypot(dx, dz) < 16) continue;
      if (w.canStand(c.x, c.z, .4)) { spawn = c.clone(); break; }
    }
    if (!spawn) {
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * Math.PI * 2, d = 22 + Math.random() * 18;
        const x = this.player.pos.x + Math.cos(a) * d, z = this.player.pos.z + Math.sin(a) * d;
        if (w.canStand(x, z, .45)) { spawn = new THREE.Vector3(x, 0, z); break; }
      }
    }
    if (!spawn) return;
    const group = buildSoldier(type);
    group.position.copy(spawn);
    group.scale.setScalar(cfg.scale || 1);
    group.rotation.y = Math.atan2(-(this.player.pos.x - spawn.x), -(this.player.pos.z - spawn.z));
    w.scene.add(group);
    const bot = {
      group, type, hp: cfg.hp * (1 + (this.wave - 1) * .09), maxHp: cfg.hp * (1 + (this.wave - 1) * .09),
      speed: cfg.speed, dmg: cfg.dmg, interval: cfg.interval, spread: cfg.spread, range: cfg.range,
      fireT: rnd(.5, 1.6), dead: false, deathT: 0, flinch: 0,
      name: `${BOT_NAMES[(Math.random() * BOT_NAMES.length) | 0]}-${(Math.random() * 89 + 10) | 0}`,
      walkPhase: Math.random() * 6, strafeDir: Math.random() > .5 ? 1 : -1, strafeT: rnd(1, 3),
      state: 'advance', muzzle: group.userData.muzzle, parts: group.userData.parts
    };
    this.bots.push(bot);
    this.fx.impact(spawn.clone().add(new THREE.Vector3(0, .4, 0)), new THREE.Vector3(0, 1, 0), 0x9a8a6a, 4, .8);
    bot.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }

  spawnPickup() {
    const w = this.world;
    let pos = null;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 7;
      const x = this.player.pos.x + Math.cos(a) * d, z = this.player.pos.z + Math.sin(a) * d;
      if (w.canStand(x, z, .6)) { pos = new THREE.Vector3(x, 0, z); break; }
    }
    if (!pos) pos = new THREE.Vector3(this.player.pos.x + 2, 0, this.player.pos.z + 2);
    const g = new THREE.Group();
    g.position.copy(pos);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, .7, .8), new THREE.MeshStandardMaterial({ color: 0x39442a, roughness: .7, metalness: .3 }));
    crate.position.y = .35; crate.castShadow = true; g.add(crate);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.12, .08, .82), new THREE.MeshBasicMaterial({ color: 0xc8f14b }));
    stripe.position.y = .45; g.add(stripe);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .03, 16), new THREE.MeshBasicMaterial({ color: 0xc8f14b, transparent: true, opacity: .5 }));
    beacon.position.y = .02; g.add(beacon);
    const light = new THREE.PointLight(0xc8f14b, 12, 8, 2); light.position.y = 1.4; g.add(light);
    this.scene.add(g);
    this.pickups.push({ group: g, pos, life: 40, beacon, light, taken: false });
    this.emit('notify', { text: 'RESUPPLY DROP', sub: 'FOLLOW THE GREEN BEACON' });
  }

  clearEntities() {
    for (const b of this.bots) { this.scene.remove(b.group); disposeGroup(b.group); }
    this.bots = [];
    for (const p of this.projectiles) { this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
    this.projectiles = [];
  }
  clearPickups() {
    for (const p of this.pickups) { this.scene.remove(p.group); disposeGroup(p.group); }
    this.pickups = [];
  }

  /* ================= update ================= */
  update(dt) {
    if (!this.world) return;
    const cdt = Math.min(dt, .05);
    this.world.update(cdt, this.camera);
    if (this.mode === 'menu') {
      this._updatePreviewCam(cdt);
      this.fx.update(cdt);
      return;
    }
    if (this.mode === 'over') {
      this.fx.update(cdt);
      this._updateCamera(cdt, true);
      return;
    }
    if (this.paused) { this.fx.update(cdt); return; }
    this.timeInAO += cdt;
    this._updatePlayer(cdt);
    this._updateWeapon(cdt);
    this._updateBots(cdt);
    this._updateProjectiles(cdt);
    this._updatePickups(cdt);
    this._updateWaves(cdt);
    this.fx.update(cdt);
    this._updateCamera(cdt);
    this._updateHud();
  }

  _updatePreviewCam(dt) {
    this.menuT += dt;
    const cfg = this.world.cfg;
    const keys = cfg.menuCam;
    const t = (this.menuT * .035) % 1;
    const seg = t * (keys.length - 1);
    const i = Math.min(keys.length - 2, Math.floor(seg));
    const f = seg - i;
    const smooth = f * f * (3 - 2 * f);
    const a = keys[i], b = keys[i + 1];
    const pos = new THREE.Vector3(lerp(a[0], b[0], smooth), lerp(a[1], b[1], smooth), lerp(a[2], b[2], smooth));
    const target = new THREE.Vector3(lerp(a[3], b[3], smooth), lerp(a[4], b[4], smooth), lerp(a[5], b[5], smooth));
    if (this.viewMode === 'deploy') {
      this.deployT += dt;
      const d = cfg.deployCam;
      const ang = this.deployT * .06;
      cameraPreviewTarget(pos, target, this.camera, d, ang);
    } else {
      const sway = Math.sin(this.menuT * .25) * .6;
      this.camera.position.set(pos.x + sway, pos.y + Math.sin(this.menuT * .4) * .15, pos.z);
      this.camera.lookAt(target);
    }
    this.camera.fov = 58;
    this.camera.updateProjectionMatrix();
  }

  _updatePlayer(dt) {
    const p = this.player;
    if (!p.alive) return;
    const speedBase = 5.15 * clamp(this.stats.mobility / 88, .72, 1.16);
    this.sprint = (this.keys['ShiftLeft'] || this.keys['ShiftRight']) && this.moveInput.y > -.2 && !this.crouch && !this.adsHeld && !this.hardAds;
    const speed = speedBase * (this.sprint ? 1.62 : 1) * (this.crouch ? .55 : 1) * (this.adsT > .5 ? .62 : 1);
    const forward = new THREE.Vector3(-Math.sin(this.aim.yaw), 0, -Math.cos(this.aim.yaw));
    const right = new THREE.Vector3(Math.cos(this.aim.yaw), 0, -Math.sin(this.aim.yaw));
    let mx = this.moveInput.x, mz = this.moveInput.y;
    if (this.keys['KeyW']) mz += 1; if (this.keys['KeyS']) mz -= 1;
    if (this.keys['KeyD']) mx += 1; if (this.keys['KeyA']) mx -= 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const moving = Math.hypot(mx, mz) > .08;
    const dx = (forward.x * mz + right.x * mx) * speed * dt;
    const dz = (forward.z * mz + right.z * mx) * speed * dt;
    this.world.move(p.pos, dx, dz, .34, p.pos.y, 1.7);
    // gravity / jump
    p.velY -= 13.5 * dt;
    p.pos.y += p.velY * dt;
    if (p.pos.y <= 0) { p.pos.y = 0; p.velY = 0; p.onGround = true; }
    // bob + steps
    if (moving && p.onGround) {
      this.bobT += dt * (this.sprint ? 11 : 7.5) * (this.crouch ? .7 : 1);
      if (this.timeInAO - this.lastStep > (this.sprint ? .27 : .4)) { this.audio.step(); this.lastStep = this.timeInAO; }
    } else {
      this.bobT = damp(this.bobT, Math.round(this.bobT / Math.PI) * Math.PI, 8, dt);
    }
    // regen
    this.lastDamageT += dt;
    if (this.lastDamageT > this.regenDelay && p.health < 100) {
      p.health = Math.min(100, p.health + 11 * dt);
    }
    this.hardAds = this.adsT > .75;
    // death
    if (p.health <= 0) {
      p.alive = false;
      this.emit('player-dead', {});
      setTimeout(() => this.endMission(false), 1500);
    }
  }

  _updateWeapon(dt) {
    const st = this.stats;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.spreadBloom = damp(this.spreadBloom, 0, 3.2, dt);
    // ADS
    const wantAds = (this.isTouch ? this.touchAds : this.adsHeld) || this.hardAds && false;
    const canAds = !this.reloading && !this.sprint;
    this.adsT = damp(this.adsT, wantAds && canAds ? 1 : 0, 11, dt);
    const ads = this.adsT;
    this.camera.fov = lerp(this.settings.fov + (this.sprint ? 4 : 0), this.settings.fov / (1 + (st.zoom - 1) * .92), ads);
    this.camera.updateProjectionMatrix();
    // fire input
    const semi = WEAPONS[this.loadout.weaponId].fire === 'BOLT';
    if (!this.reloading && !this.sprint) {
      if (semi) { if (this.trigger && this.firePressed) { this.fire(); this.firePressed = false; } }
      else if (this.trigger) this.fire();
    }
    if (!this.trigger) this.firePressed = false;
    // reload
    if (this.reloading) {
      this.reloadT += dt;
      const prog = this.reloadT / st.reload;
      if (prog > .35 && this.reloadStage < 1) { this.reloadStage = 1; this.audio.reload('stop'); }
      if (prog > .68 && this.reloadStage < 2) { this.reloadStage = 2; this.audio.reload('in'); }
      if (prog >= 1) this.finishReload();
    }
    // recoil recovery
    this.recoil.p = damp(this.recoil.p, 0, 7.5, dt);
    this.recoil.y = damp(this.recoil.y, 0, 7.5, dt);
    this.shake = damp(this.shake, 0, 6, dt);
    // viewmodel pose
    const moving = Math.hypot(this.moveInput.x, this.moveInput.y) > .1 || this.keys['KeyW'] || this.keys['KeyA'] || this.keys['KeyS'] || this.keys['KeyD'];
    const bobX = Math.sin(this.bobT) * .006 * (this.sprint ? 2 : 1);
    const bobY = Math.abs(Math.cos(this.bobT)) * .004 * (this.sprint ? 2.2 : 1);
    this.lookSway.x = damp(this.lookSway.x, clamp(this.lookDelta.x * -0.00035, -.014, .014), 8, dt);
    this.lookSway.y = damp(this.lookSway.y, clamp(this.lookDelta.y * -0.00035, -.014, .014), 8, dt);
    this.lookDelta.x = 0; this.lookDelta.y = 0;
    if (this.weaponGroup) {
      const hip = this.vmBase;
      const sightY = this.sightHeight;
      const adsPos = new THREE.Vector3(0, -sightY + .012, window.innerWidth < 700 ? -.5 : -.3);
      const targetPos = hip.clone().lerp(adsPos, ads);
      targetPos.x += bobX + this.lookSway.x;
      targetPos.y += bobY + this.lookSway.y - (this.reloading ? .18 : 0) - (this.sprint ? .1 : 0);
      targetPos.z += this.recoil.p * 2.6;
      this.weaponGroup.position.lerp(targetPos, 1 - Math.exp(-18 * dt));
      let rx = -this.recoil.p * 1.3, ry = .02;
      if (this.reloading) {
        const prog = this.reloadT / st.reload;
        ry += Math.sin(prog * Math.PI) * .55;
        rx += Math.sin(prog * Math.PI) * .45;
      }
      if (this.sprint) { ry += .35; rx += .15; }
      this.weaponGroup.rotation.x = damp(this.weaponGroup.rotation.x, rx, 12, dt);
      this.weaponGroup.rotation.y = damp(this.weaponGroup.rotation.y, ry, 12, dt);
      this.weaponGroup.rotation.z = damp(this.weaponGroup.rotation.z, this.sprint ? -.18 : 0, 10, dt);
      this.weaponGroup.visible = !(st.zoom >= 4 && ads > .88);
    }
    this.hud.reloading = this.reloading;
    this.hud.reloadProgress = this.reloading ? clamp(this.reloadT / st.reload, 0, 1) : 0;
    this.hud.ads = ads;
    this.hud.scoped = st.zoom >= 4 && ads > .82;
    this.hud.zoom = st.zoom;
    this.hud.spread = clamp((st.spread * (1 - ads * .7)) * .6 + this.spreadBloom * 2, .3, 6);
  }

  _updateCamera(dt, frozen = false) {
    if (!this.player) return;
    const shake = this.shake;
    const bobY = Math.sin(this.bobT * 2) * .018 * (this.sprint ? 2 : 1);
    const eye = this.crouch ? CROUCH_EYE : EYE;
    this.camera.position.set(
      this.player.pos.x + rnd(-1, 1) * shake * .05,
      this.player.pos.y + eye + bobY + rnd(-1, 1) * shake * .04,
      this.player.pos.z + rnd(-1, 1) * shake * .05
    );
    this.camera.rotation.set(
      clamp(this.aim.pitch + this.recoil.p, -1.45, 1.45),
      this.aim.yaw + this.recoil.y,
      0, 'YXZ'
    );
    if (frozen) this.camera.rotation.x = this.aim.pitch + this.recoil.p;
  }

  _updateBots(dt) {
    const playerEye = this._eyePos();
    for (const b of this.bots) {
      if (b.dead) {
        b.deathT += dt;
        const t = Math.min(1, b.deathT / .7);
        b.group.rotation.z = b.deathDir * t * Math.PI * .48;
        b.group.position.y = -t * .35;
        if (b.deathT > 4.5) {
          b.group.position.y = -2.2;
          if (b.deathT > 5.3) {
            b.group.traverse(o => { if (o.isMesh && o.material) { if (o.material.opacity !== undefined) o.material.opacity = Math.max(0, 1 - (b.deathT - 4.5)); } });
          }
        }
        continue;
      }
      const p = b.group.position;
      const toPlayer = new THREE.Vector3(playerEye.x - p.x, 0, playerEye.z - p.z);
      const dist = toPlayer.length();
      toPlayer.normalize();
      const yaw = Math.atan2(-toPlayer.x, -toPlayer.z);
      b.group.rotation.y = yaw;
      b.flinch = Math.max(0, b.flinch - dt);
      const los = this.world.lineOfSight(new THREE.Vector3(p.x, p.y + 1.5, p.z), playerEye);
      const canSee = los && dist < b.range;

      // movement
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafeDir *= -1; b.strafeT = rnd(1.2, 2.8); }
      let mvx = 0, mvz = 0;
      const desired = b.type === 'scout' ? 6 : 12;
      if (!canSee || dist > desired + 5) {
        mvx = toPlayer.x; mvz = toPlayer.z;
      } else if (dist < 6) {
        mvx = -toPlayer.x; mvz = -toPlayer.z;
      } else {
        mvx = -toPlayer.z * b.strafeDir; mvz = toPlayer.x * b.strafeDir;
      }
      const spd = b.speed * (b.type === 'heavy' ? .85 : 1);
      // obstacle avoidance
      const nx = p.x + mvx * spd * dt, nz = p.z + mvz * spd * dt;
      if (this.world.canStand(nx, nz, .38)) {
        p.x = nx; p.z = nz;
        b.walkPhase += dt * spd * 2.1;
      } else {
        const side = new THREE.Vector3(-mvz, 0, mvx);
        const nx2 = p.x + (mvx * .3 + side.x) * spd * dt, nz2 = p.z + (mvz * .3 + side.z) * spd * dt;
        if (this.world.canStand(nx2, nz2, .38)) { p.x = nx2; p.z = nz2; b.walkPhase += dt * spd * 1.8; }
        else { b.strafeDir *= -1; }
      }
      const walking = Math.hypot(mvx, mvz) > .1;
      const swing = Math.sin(b.walkPhase) * (walking ? .5 : .05);
      if (b.parts.legL) b.parts.legL.rotation.x = swing;
      if (b.parts.legR) b.parts.legR.rotation.x = -swing;
      if (b.parts.armL) b.parts.armL.rotation.x = -.85 + swing * .08;
      if (b.parts.armR) b.parts.armR.rotation.x = -1.0 - swing * .05;
      if (b.flinch > 0) b.group.rotation.z = Math.sin(b.flinch * 40) * .05;

      // firing
      b.fireT -= dt;
      if (canSee && dist < b.range && b.fireT <= 0) {
        b.fireT = b.interval * rnd(.85, 1.2);
        const muzzleWorld = new THREE.Vector3();
        if (b.muzzle) b.muzzle.getWorldPosition(muzzleWorld); else muzzleWorld.set(p.x, p.y + 1.3, p.z);
        this.fx.muzzle(muzzleWorld, toPlayer, { scale: .55 });
        this.audio.enemyShot(dist);
        // accuracy
        let chance = clamp(.62 - dist * .008, .14, .6);
        if (this.adsT > .7) chance *= .85;
        if (this.crouch) chance *= .85;
        const moving = Math.hypot(this.moveInput.x, this.moveInput.y) > .1;
        if (moving) chance *= .82;
        chance *= b.type === 'marksman' ? 1.35 : b.type === 'heavy' ? .95 : 1;
        const hit = Math.random() < chance;
        const spread = new THREE.Vector3(rnd(-.6, .6), rnd(-.4, .5), rnd(-.6, .6));
        const endpoint = hit ? playerEye.clone() : playerEye.clone().add(spread);
        this.fx.tracer(muzzleWorld, endpoint, 0xff9d5e, .01);
        if (hit) {
          this._damagePlayer(b.dmg * (1 + (this.wave - 1) * .05), b);
          this.fx.blood(endpoint, toPlayer, false);
        } else {
          this.fx.impact(endpoint, toPlayer.clone().negate(), 0xb9a37c, 3, .6);
        }
      }
    }
    // cull dead bots
    for (let i = this.bots.length - 1; i >= 0; i--) {
      if (this.bots[i].dead && this.bots[i].deathT > 6) {
        this.scene.remove(this.bots[i].group);
        disposeGroup(this.bots[i].group);
        this.bots.splice(i, 1);
      }
    }
  }

  _damagePlayer(dmg, source) {
    if (!this.player.alive) return;
    this.player.health = Math.max(0, this.player.health - dmg);
    this.lastDamageT = 0;
    this.shake = Math.min(1, this.shake + .22);
    this.streak = 0;
    this.audio.hurt();
    this.emit('damage', { health: this.player.health, dmg, source: source.group.position });
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const g = this.projectiles[i];
      g.fuse -= dt;
      g.vel.y -= 13 * dt;
      const pos = g.mesh.position;
      const step = g.vel.clone().multiplyScalar(dt);
      const dist = step.length();
      const dir = step.clone().normalize();
      const hitT = this.world.rayDistance(pos, dir, dist + .1);
      if (hitT < dist && hitT > 0) {
        pos.addScaledVector(dir, hitT);
        // bounce
        const n = this._wallNormal(pos, dir);
        g.vel.reflect(n).multiplyScalar(.45);
        g.bounces++;
        if (g.vel.length() < 1) g.vel.set(0, 0, 0);
      } else {
        pos.add(step);
      }
      if (pos.y < .1) { pos.y = .1; g.vel.y = Math.abs(g.vel.y) * .35; g.vel.x *= .6; g.vel.z *= .6; }
      g.mesh.rotation.x += dt * 6; g.mesh.rotation.z += dt * 3;
      if (g.fuse <= 0) {
        this._explode(pos.clone());
        this.scene.remove(g.mesh); g.mesh.geometry.dispose(); g.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  _wallNormal(pos, dir) {
    // approximate normal by probing
    const eps = .2;
    for (const off of [[-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]]) {
      const p = pos.clone().add(new THREE.Vector3(off[0] * eps, 0, off[2] * eps));
      if (!this.world.canStand(p.x, p.z, .05)) return new THREE.Vector3(off[0], 0, off[2]);
    }
    return new THREE.Vector3(0, 1, 0);
  }

  _explode(pos) {
    this.fx.explosion(pos, 4);
    this.shake = Math.min(1.2, this.shake + .7);
    const distP = this.player.pos.distanceTo(pos);
    if (distP < 5.5) this._damagePlayer(65 * (1 - distP / 5.5), { group: { position: pos } });
    for (const b of this.bots) {
      if (b.dead) continue;
      const d = b.group.position.distanceTo(pos);
      if (d < 5.5) this._damageBot(b, 180 * (1 - d / 5.5), false, pos);
    }
  }

  _updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.beacon.rotation.y += dt * 2;
      p.beacon.material.opacity = .35 + Math.sin(this.timeInAO * 4) * .15;
      p.light.intensity = 10 + Math.sin(this.timeInAO * 5) * 4;
      if (this.player.pos.distanceTo(p.pos) < 2.1 && p.life > 0) {
        this.ammo = this.stats.mag;
        this.reserve = WEAPONS[this.loadout.weaponId].base.reserve;
        this.grenades = Math.min(3, this.grenades + 2);
        this.player.health = Math.min(100, this.player.health + 35);
        this.audio.pickup();
        this.emit('notify', { text: 'RESUPPLIED', sub: 'AMMO + FRAGS + VITALS' });
        p.taken = true;
        p.life = 0;
      }
      if (p.life <= 0) {
        this.scene.remove(p.group); disposeGroup(p.group);
        this.pickups.splice(i, 1);
      }
    }
  }

  _updateHud() {
    const alive = this.bots.filter(b => !b.dead).length + this.spawnQueue.length;
    this.hud = {
      ...this.hud,
      health: Math.round(this.player.health),
      ammo: this.ammo,
      reserve: this.reserve,
      grenades: this.grenades,
      wave: Math.max(1, this.wave),
      totalWaves: TOTAL_WAVES,
      hostiles: alive,
      score: this.score,
      streak: this.streak,
      reloading: this.reloading,
      ads: this.adsT,
      scoped: this.hud.scoped,
      weaponName: WEAPONS[this.loadout.weaponId].name,
      weaponClass: WEAPONS[this.loadout.weaponId].cls,
      fireMode: WEAPONS[this.loadout.weaponId].fire,
      attachments: Object.keys(this.loadout.attachments).length,
      magSize: this.stats.mag,
      alive: this.player.alive,
      waveState: this.waveState
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  emit(type, data) { this.onEvent(type, data); }
}

function cameraPreviewTarget(pos, target, camera, cfg, ang) {
  const r = Math.hypot(cfg[0], cfg[2]);
  camera.position.set(Math.cos(ang) * r, cfg[1] + Math.sin(ang * .7) * 2, Math.sin(ang) * r);
  camera.lookAt(new THREE.Vector3(cfg[3] || 0, cfg[4] || 0, cfg[5] || 0));
}
