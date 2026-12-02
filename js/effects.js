// IRON VEIL — particle, tracer and impact effects.
import { rand, clamp, colorHex } from './math.js';

const C = (hex, f = 1) => {
  const c = colorHex(hex);
  return [clamp(c[0] * f, 0, 1), clamp(c[1] * f, 0, 1), clamp(c[2] * f, 0, 1)];
};

export class Effects {
  constructor(settings) {
    this.settings = settings;
    this.particles = [];
    this.tracers = [];
    this.casings = [];
    this.ambientAcc = 0;
    this.max = 360;
  }

  reset() { this.particles.length = 0; this.tracers.length = 0; this.casings.length = 0; }
  setSettings(s) { this.settings = s; }

  add(p) {
    if (this.particles.length >= this.max) this.particles.shift();
    this.particles.push(p);
  }

  spawn(x, y, z, vx, vy, vz, life, size, color, opts = {}) {
    this.add({
      x, y, z, vx, vy, vz,
      life, max: life, size,
      color: Array.isArray(color) ? color : C(color),
      alpha: opts.alpha ?? 1,
      gravity: opts.gravity ?? 0,
      drag: opts.drag ?? 0,
      grow: opts.grow ?? 0,
      fade: opts.fade ?? 1,
    });
  }

  muzzle(pos, forward, color = '#ffd986', suppressed = false) {
    if (!pos) return;
    const n = suppressed ? 3 : Math.ceil(8 * clamp(this.settings.detail + .4, .6, 1.4));
    for (let i = 0; i < n; i++) {
      const spread = suppressed ? .012 : .08;
      this.spawn(
        pos[0], pos[1], pos[2],
        forward[0] * rand(2, 7) + rand(-spread, spread) * 8,
        forward[1] * rand(2, 7) + rand(-spread, spread) * 8 + .4,
        forward[2] * rand(2, 7) + rand(-spread, spread) * 8,
        rand(.035, .09), rand(.035, .09), color,
        { alpha: 1, drag: .7, grow: .18, fade: 1.8 },
      );
    }
    const smokeN = suppressed ? 1 : Math.ceil(3 * this.settings.detail);
    for (let i = 0; i < smokeN; i++) {
      this.spawn(
        pos[0] + forward[0] * .1, pos[1] + forward[1] * .1, pos[2] + forward[2] * .1,
        forward[0] * rand(.5, 2) + rand(-.4, .4),
        rand(.2, .9),
        forward[2] * rand(.5, 2) + rand(-.4, .4),
        rand(.28, .7), rand(.06, .16), '#8b897c', { alpha: .22, drag: 1.4, grow: .22 },
      );
    }
    // brass
    if (!suppressed) {
      this.casings.push({
        x: pos[0], y: pos[1], z: pos[2],
        vx: rand(-1, 1), vy: rand(1, 2.2), vz: rand(-1, 1), life: .9,
      });
    }
  }

  impact(pos, normal, surface = 'concrete') {
    const col = surface === 'sand' ? '#d4bd8a' : surface === 'wood' ? '#8a6a44' : surface === 'metal' ? '#b7b3a0' : '#b9b5a1';
    const n = Math.ceil(4 * clamp(this.settings.detail + .4, .6, 1.4));
    for (let i = 0; i < n; i++) {
      const dx = normal[0] + rand(-.8, .8), dy = normal[1] + rand(-.1, 1), dz = normal[2] + rand(-.8, .8);
      const d = Math.hypot(dx, dy, dz) || 1;
      const sp = rand(2.5, 8);
      this.spawn(pos[0], pos[1], pos[2], dx/d*sp, dy/d*sp, dz/d*sp, rand(.12, .35), rand(.02, .05), col, { gravity: 8, drag: .5, grow: -.1 });
    }
    this.spawn(pos[0], pos[1], pos[2], 0, .2, 0, .35, .16, '#6e6d62', { alpha: .2, grow: .25 });
  }

  hit(pos, crit = false) {
    const col = crit ? '#ffb44d' : '#c95845';
    const n = crit ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const sp = rand(1.2, 4);
      this.spawn(pos[0], pos[1], pos[2], rand(-1, 1) * sp, rand(-.2, 1.1) * sp, rand(-1, 1) * sp, rand(.18, .4), rand(.025, .06), col, { gravity: 7, drag: .8 });
    }
  }

  explosion(pos) {
    for (let i = 0; i < 38; i++) {
      const a = rand(0, Math.PI * 2), r = Math.pow(Math.random(), .5);
      const sp = rand(2, 15);
      this.spawn(pos[0], pos[1] + .2, pos[2], Math.cos(a) * r * sp, rand(1, 11), Math.sin(a) * r * sp,
        rand(.3, 1.2), rand(.05, .2), i % 3 === 0 ? '#ffb34f' : i % 3 === 1 ? '#ff6b2e' : '#c8c2a8',
        { gravity: 9, drag: .35, grow: .1 });
    }
    for (let i = 0; i < 18; i++) {
      this.spawn(pos[0] + rand(-1,1), pos[1] + rand(.1,1.4), pos[2] + rand(-1,1),
        rand(-1.2,1.2), rand(.5,2.6), rand(-1.2,1.2), rand(1.2, 2.6), rand(.4, .9), i % 4 === 0 ? '#57544a' : '#2f2e29',
        { alpha: .38, drag: .5, grow: .5 });
    }
    for (let i = 0; i < 12; i++) {
      this.spawn(pos[0], pos[1] + .2, pos[2], rand(-9,9), rand(2,10), rand(-9,9), rand(.5,.9), rand(.025,.06), '#ffe6a0', { gravity: 14, drag: .2 });
    }
  }

  dustPuff(pos, color = '#b3a987', amount = 5) {
    for (let i = 0; i < amount; i++) {
      this.spawn(pos[0] + rand(-.3,.3), pos[1] + rand(0,.3), pos[2] + rand(-.3,.3),
        rand(-1.2,1.2), rand(.2,1.3), rand(-1.2,1.2), rand(.5,1.2), rand(.1,.26), color,
        { alpha: .24, drag: 1, grow: .3 });
    }
  }

  ambient(camera, dt, menu = false) {
    this.ambientAcc += dt;
    const rate = menu ? .11 : .18;
    if (this.ambientAcc < rate) return;
    this.ambientAcc = 0;
    const bx = camera.pos[0] + Math.sin(camera.yaw) * rand(3, 18);
    const bz = camera.pos[2] - Math.cos(camera.yaw) * rand(3, 18);
    const by = rand(.2, menu ? 7 : 3.4);
    this.spawn(bx, by, bz, rand(-.12,.12), rand(-.05,.08), rand(-.12,.12), rand(3, 7), rand(.018, .05), '#d4c9a7', { alpha: .22 });
  }

  update(dt, world) {
    if (!this.particles.length && !this.tracers.length && !this.casings.length) return;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.vy -= p.gravity * dt;
      const drag = Math.max(0, 1 - p.drag * dt);
      p.vx *= drag; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.size = Math.max(.005, p.size + p.grow * dt);
      if (p.y < .05 && p.vy < 0) { p.y = .05; p.vy *= -.25; p.vx *= .6; p.vz *= .6; }
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) this.tracers.splice(i, 1);
    }
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      c.vy -= 15 * dt;
      c.x += c.vx*dt; c.y += c.vy*dt; c.z += c.vz*dt;
      if (c.y < .05) { c.y = .05; c.vy *= -.3; c.vx *= .6; c.vz *= .6; }
      if (c.life <= 0) this.casings.splice(i, 1);
    }
  }

  tracer(a, b, color = '#ffdd8a', life = .085, width = .013) {
    this.tracers.push({ a: [...a], b: [...b], color, life, max: life, width });
  }

  draw(batch) {
    for (const t of this.tracers) {
      const f = clamp(t.life / t.max, 0, 1);
      const c = C(t.color, .55 + f * .6);
      batch.addBeam(t.a, t.b, t.width * (.7 + f * .3), c, .5 + f * .8);
    }
    for (const c of this.casings) {
      batch.addBox(c.x, c.y, c.z, .016, .016, .045, C('#b69a58'), 0, 0, 0, .02);
    }
  }

  buildArray(alphaScale = 1) {
    const out = new Float32Array(this.particles.length * 8);
    let i = 0;
    for (const p of this.particles) {
      out[i++] = p.x; out[i++] = p.y; out[i++] = p.z;
      out[i++] = p.color[0]; out[i++] = p.color[1]; out[i++] = p.color[2];
      out[i++] = p.size;
      const l = clamp(p.life / p.max, 0, 1);
      out[i++] = p.alpha * alphaScale * (p.fade === 1 ? Math.min(1, l * 1.7) : l);
    }
    return out;
  }
}
