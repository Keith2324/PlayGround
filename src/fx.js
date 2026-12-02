import * as THREE from 'three';
import { makeSpriteTexture, rnd, clamp } from './util.js';

/* ------------------------------------------------------------------
   AUDIO — fully procedural via WebAudio
------------------------------------------------------------------ */
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = .7;
    this.noiseBuf = null;
    this.ambience = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }
  noise(dur, vol, filterType = 'lowpass', freq = 1200, q = .8, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + .003);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + .02);
  }
  tone(freq, dur, vol, type = 'sine', slide = 0, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + .02);
  }
  shot(cls = 'ASSAULT RIFLE', suppressed = false, dist = 0) {
    this.init();
    if (!this.ctx) return;
    const att = clamp(1 - dist / 90, .25, 1);
    if (suppressed) {
      this.noise(.09, .22 * att, 'lowpass', 900, 1);
      this.tone(140, .05, .06 * att, 'square', -60);
      this.noise(.04, .12, 'highpass', 2400, 1);
    } else if (cls === 'SNIPER RIFLE') {
      this.noise(.55, .8 * att, 'lowpass', 1400, .7);
      this.tone(58, .4, .34 * att, 'sine', -36);
      this.noise(.06, .45 * att, 'highpass', 2600, 1);
      this.noise(.3, .1 * att, 'lowpass', 500, 1, .05);
    } else if (cls === 'SUBMACHINE GUN') {
      this.noise(.11, .4 * att, 'lowpass', 2100, .9);
      this.tone(170, .07, .1 * att, 'square', -100);
    } else {
      this.noise(.16, .52 * att, 'lowpass', 1800, .8);
      this.tone(110, .09, .17 * att, 'sine', -60);
      this.noise(.05, .22 * att, 'highpass', 3000, 1);
    }
  }
  enemyShot(dist = 20) {
    this.init();
    if (!this.ctx) return;
    const att = clamp(1 - dist / 70, .12, .7);
    this.noise(.14, .22 * att, 'lowpass', 1200, 1);
    this.tone(90, .09, .05 * att, 'sine', -30);
  }
  reload(stage) {
    this.init(); if (!this.ctx) return;
    if (stage === 'out') { this.noise(.06, .2, 'bandpass', 1800, 4); this.tone(220, .04, .04, 'square', -80); }
    else if (stage === 'in') { this.noise(.05, .24, 'bandpass', 2400, 5); this.tone(300, .03, .05, 'square', -120); }
    else if (stage === 'bolt') { this.noise(.08, .3, 'bandpass', 1500, 2); this.tone(160, .06, .06, 'square', 40); }
    else { this.noise(.04, .15, 'highpass', 2800, 1); this.tone(400, .03, .03, 'square', -160); }
  }
  empty() { this.init(); if (!this.ctx) return; this.noise(.03, .2, 'bandpass', 2600, 5); this.tone(900, .02, .03, 'square', -300); }
  hit(head = false) {
    this.init(); if (!this.ctx) return;
    if (head) { this.tone(1500, .06, .09, 'sine', -600); this.tone(2200, .04, .05, 'sine', -800); }
    else { this.tone(420, .045, .05, 'square', -180); this.noise(.035, .06, 'highpass', 1600, 1); }
  }
  kill() { this.init(); if (!this.ctx) return; this.tone(680, .1, .07, 'sine', -200); this.tone(1020, .16, .05, 'sine', -400, .06); }
  hurt() { this.init(); if (!this.ctx) return; this.noise(.22, .28, 'lowpass', 500, 1); this.tone(95, .2, .12, 'sine', -40); }
  explosion() {
    this.init(); if (!this.ctx) return;
    this.noise(.9, .8, 'lowpass', 900, .7);
    this.tone(48, .7, .4, 'sine', -28);
    this.noise(.25, .35, 'highpass', 2200, 1);
    this.noise(.4, .2, 'lowpass', 300, 1, .1);
  }
  step() { this.init(); if (!this.ctx) return; this.noise(.055, .045, 'lowpass', 600 + Math.random() * 300, 1); }
  ui(up = true) { this.init(); if (!this.ctx) return; this.tone(up ? 720 : 460, .045, .035, 'sine', up ? 180 : -120); }
  wave() { this.init(); if (!this.ctx) return; this.tone(220, .5, .05, 'sawtooth', 40); this.tone(330, .5, .035, 'sine', -20, .06); }
  pickup() { this.init(); if (!this.ctx) return; this.tone(680, .1, .06, 'sine', 200); this.tone(980, .12, .05, 'sine', 200, .09); }
  beginAmbience(kind = 'desert') {
    this.init(); if (!this.ctx || this.ambience) return;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'snow' ? 700 : 420;
    const g = this.ctx.createGain(); g.gain.value = kind === 'snow' ? .035 : .025;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
    this.ambience = { src, g };
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = .09;
    const lg = this.ctx.createGain(); lg.gain.value = .012;
    lfo.connect(lg); lg.connect(g.gain); lfo.start();
  }
  stopAmbience() { if (this.ambience) { try { this.ambience.src.stop(); } catch (e) {} this.ambience = null; } }
}

/* ------------------------------------------------------------------
   VISUAL FX
------------------------------------------------------------------ */
export class FX {
  constructor(scene) {
    this.scene = scene;
    this.audio = new Audio();
    this.tracers = [];
    this.particles = [];
    this.explosions = [];
    this.shells = [];
    this.time = 0;
    this.flashTex = makeSpriteTexture((x, s) => {
      const g = x.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,235,1)');
      g.addColorStop(.2, 'rgba(255,225,150,.95)');
      g.addColorStop(.5, 'rgba(255,160,60,.4)');
      g.addColorStop(1, 'rgba(255,120,20,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
      x.strokeStyle = 'rgba(255,240,190,.9)'; x.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        x.save(); x.translate(s / 2, s / 2); x.rotate(i / 6 * Math.PI * 2);
        x.beginPath(); x.moveTo(0, 0); x.lineTo(s * .55, 0); x.stroke(); x.restore();
      }
    }, 128);
    this.smokeTex = makeSpriteTexture((x, s) => {
      const g = x.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(180,170,150,.55)');
      g.addColorStop(.6, 'rgba(120,115,100,.2)');
      g.addColorStop(1, 'rgba(90,85,70,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    }, 128);
    this.sparkTex = makeSpriteTexture((x, s) => {
      const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,245,210,1)');
      g.addColorStop(.35, 'rgba(255,180,80,.8)');
      g.addColorStop(1, 'rgba(255,120,30,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    }, 64);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  muzzle(pos, dir, opts = {}) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 1 }));
    const scale = (opts.scale || 1) * (opts.suppressed ? .35 : 1);
    sprite.scale.setScalar(.28 * scale + Math.random() * .1 * scale);
    sprite.position.copy(pos);
    this.scene.add(sprite);
    const light = new THREE.PointLight(0xffb35e, opts.suppressed ? 3 : 22, 9, 2);
    light.position.copy(pos);
    this.scene.add(light);
    const life = opts.suppressed ? .035 : .055;
    this.particles.push({ obj: sprite, life, max: life, type: 'flash', light });
  }
  tracer(from, to, color = 0xffd08a, width = .012) {
    const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: .09, max: .09 });
  }
  impact(pos, normal, color = 0xd8c8a8, count = 7, scale = 1) {
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sparkTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color }));
      sprite.scale.setScalar((.04 + Math.random() * .07) * scale);
      sprite.position.copy(pos);
      this.scene.add(sprite);
      const vel = normal.clone().multiplyScalar(1.2 + Math.random() * 2.2).add(new THREE.Vector3((Math.random() - .5) * 2.4, Math.random() * 2, (Math.random() - .5) * 2.4));
      this.particles.push({ obj: sprite, life: .25 + Math.random() * .35, max: .6, vel, gravity: 6, type: 'spark', scale: (.04 + Math.random() * .05) * scale });
    }
    // dust puff
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, depthWrite: false, opacity: .5 }));
    puff.position.copy(pos).addScaledVector(normal, .08);
    puff.scale.setScalar(.35 * scale);
    this.scene.add(puff);
    this.particles.push({ obj: puff, life: .75, max: .75, vel: normal.clone().multiplyScalar(.4), type: 'smoke', grow: 1.4 * scale });
  }
  blood(pos, dir, head = false) {
    const col = head ? 0xd2372a : 0xa62b22;
    for (let i = 0; i < (head ? 10 : 5); i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sparkTex, transparent: true, depthWrite: false, color: col, blending: THREE.NormalBlending, opacity: .8 }));
      sprite.scale.setScalar(.035 + Math.random() * .05);
      sprite.position.copy(pos);
      this.scene.add(sprite);
      const vel = dir.clone().multiplyScalar(1.5 + Math.random() * 2).add(new THREE.Vector3((Math.random() - .5) * 1.8, Math.random() * 1.4, (Math.random() - .5) * 1.8));
      this.particles.push({ obj: sprite, life: .35, max: .35, vel, gravity: 5, type: 'spark' });
    }
  }
  shell(pos, dir, color = 0xc9a04a) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .035, 6), new THREE.MeshStandardMaterial({ color, metalness: .9, roughness: .3 }));
    m.position.copy(pos);
    this.scene.add(m);
    this.shells.push({ obj: m, vel: dir.clone().multiplyScalar(1.4).add(new THREE.Vector3((Math.random() - .5), Math.random() * 1.2, (Math.random() - .5))), rot: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9), life: 2.5, ground: 0 });
  }
  explosion(pos, radius = 3.5) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb35e, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mat);
    sphere.position.copy(pos); sphere.scale.setScalar(.4);
    this.scene.add(sphere);
    const light = new THREE.PointLight(0xff9a48, 140, 22, 2);
    light.position.copy(pos); this.scene.add(light);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.5, .8, 24), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: .75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.set(pos.x, .06, pos.z); ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sparkTex, transparent: true, depthWrite: false, color: i % 3 ? 0xffa23e : 0xff5a2a, blending: THREE.AdditiveBlending }));
      s.scale.setScalar(.15 + Math.random() * .35);
      s.position.copy(pos);
      this.scene.add(s);
      const vel = new THREE.Vector3((Math.random() - .5) * 16, Math.random() * 12, (Math.random() - .5) * 16);
      this.particles.push({ obj: s, life: .4 + Math.random() * .5, max: .9, vel, gravity: 12, type: 'spark' });
    }
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, depthWrite: false, opacity: .55 }));
      s.scale.setScalar(1 + Math.random() * 1.4);
      s.position.set(pos.x + (Math.random() - .5) * 2, pos.y + Math.random(), pos.z + (Math.random() - .5) * 2);
      this.scene.add(s);
      this.particles.push({ obj: s, life: 1.6 + Math.random(), max: 2.6, vel: new THREE.Vector3((Math.random() - .5) * 2, .6 + Math.random(), (Math.random() - .5) * 2), type: 'smoke', grow: 2 });
    }
    this.explosions.push({ sphere, ring, light, life: .55, max: .55, radius });
    this.audio.explosion();
  }
  update(dt) {
    this.time += dt;
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.line.material.opacity = Math.max(0, t.life / t.max) * .85;
      if (t.life <= 0) { this.scene.remove(t.line); t.line.geometry.dispose(); t.line.material.dispose(); this.tracers.splice(i, 1); }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.obj);
        if (p.obj.material) p.obj.material.dispose();
        if (p.light) this.scene.remove(p.light);
        this.particles.splice(i, 1);
        continue;
      }
      const a = Math.max(0, p.life / p.max);
      if (p.type === 'spark' && p.vel) {
        p.obj.position.addScaledVector(p.vel, dt);
        p.vel.y -= (p.gravity || 8) * dt;
        p.obj.material.opacity = a;
      } else if (p.type === 'smoke' && p.vel) {
        p.obj.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(1 - dt * .8);
        if (p.grow) p.obj.scale.setScalar(p.obj.scale.x + p.grow * dt);
        p.obj.material.opacity = a * .45;
      } else if (p.type === 'flash') {
        p.obj.material.opacity = a;
        p.obj.scale.multiplyScalar(1 + dt * 14);
        if (p.light) p.light.intensity = a * 22;
      }
    }
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.life -= dt;
      const a = Math.max(0, e.life / e.max);
      e.sphere.scale.setScalar(.4 + (1 - a) * e.radius * 1.5);
      e.sphere.material.opacity = a * .85;
      e.ring.scale.setScalar(1 + (1 - a) * e.radius * 1.8);
      e.ring.material.opacity = a * .7;
      e.light.intensity = a * 140;
      if (e.life <= 0) {
        this.scene.remove(e.sphere, e.ring, e.light);
        e.sphere.geometry.dispose(); e.sphere.material.dispose();
        e.ring.geometry.dispose(); e.ring.material.dispose();
        this.explosions.splice(i, 1);
      }
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vel.y -= 9.8 * dt;
      s.obj.position.addScaledVector(s.vel, dt);
      s.obj.rotation.x += s.rot.x * dt; s.obj.rotation.y += s.rot.y * dt;
      if (s.obj.position.y < .02) { s.obj.position.y = .02; s.vel.set(0, 0, 0); s.rot.multiplyScalar(.8); }
      if (s.life <= 0) { this.scene.remove(s.obj); s.obj.geometry.dispose(); s.obj.material.dispose(); this.shells.splice(i, 1); }
    }
  }
  clear() {
    for (const t of this.tracers) { this.scene.remove(t.line); t.line.geometry.dispose(); t.line.material.dispose(); }
    this.tracers = [];
    for (const p of this.particles) { this.scene.remove(p.obj); if (p.light) this.scene.remove(p.light); }
    this.particles = [];
    for (const e of this.explosions) this.scene.remove(e.sphere, e.ring, e.light);
    this.explosions = [];
    for (const s of this.shells) this.scene.remove(s.obj);
    this.shells = [];
  }
}
