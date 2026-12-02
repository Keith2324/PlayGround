import * as THREE from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
export const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
export const rndi = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const TAU = Math.PI * 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------------- canvas textures ---------------- */
const texCache = new Map();
function canvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}
function finish(c, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function speckle(ctx, w, h, count, colors, min = 0.5, max = 2.5, alpha = 0.4) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.globalAlpha = alpha * Math.random();
    const s = min + Math.random() * (max - min);
    ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
  ctx.globalAlpha = 1;
}
function cracks(ctx, w, h, n, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let i = 0; i < n; i++) {
    let x = Math.random() * w, y = Math.random() * h;
    ctx.beginPath(); ctx.moveTo(x, y);
    const segs = 2 + (Math.random() * 4 | 0);
    for (let j = 0; j < segs; j++) {
      x += (Math.random() - .5) * 60; y += (Math.random() - .5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.globalAlpha = .18 + Math.random() * .3;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function sandTexture(repeat = 20) {
  const key = 'sand' + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(512), x = c.getContext('2d');
  x.fillStyle = '#b49a70'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    const g = x.createRadialGradient(Math.random() * 512, Math.random() * 512, 2, Math.random() * 512, Math.random() * 512, 40 + Math.random() * 100);
    g.addColorStop(0, 'rgba(140,115,78,.12)'); g.addColorStop(1, 'rgba(200,175,130,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  }
  speckle(x, 512, 512, 5200, ['#8d7552', '#cdb289', '#6f5b3e', '#e0c79e', '#a0845c'], .4, 2.2, .35);
  for (let i = 0; i < 110; i++) {
    x.strokeStyle = 'rgba(225,205,165,.13)'; x.lineWidth = 1;
    x.beginPath(); const y = Math.random() * 512;
    x.moveTo(0, y); x.bezierCurveTo(170, y + (Math.random() - .5) * 30, 340, y + (Math.random() - .5) * 30, 512, y + (Math.random() - .5) * 12); x.stroke();
  }
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function asphaltTexture(repeat = 18) {
  const key = 'asphalt' + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(512), x = c.getContext('2d');
  x.fillStyle = '#3b3e3c'; x.fillRect(0, 0, 512, 512);
  speckle(x, 512, 512, 7000, ['#2b2d2c', '#4b4e4c', '#333634', '#585b58'], .4, 2, .5);
  for (let i = 0; i < 12; i++) {
    const px = Math.random() * 512, py = Math.random() * 512, pw = 40 + Math.random() * 120, ph = 30 + Math.random() * 100;
    x.fillStyle = `rgba(${25 + Math.random() * 20},${25 + Math.random() * 20},${25 + Math.random() * 20},.35)`;
    x.fillRect(px, py, pw, ph);
  }
  cracks(x, 512, 512, 14, '#1a1c1b', 1.3);
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function snowTexture(repeat = 22) {
  const key = 'snow' + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(512), x = c.getContext('2d');
  x.fillStyle = '#dce2e4'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 45; i++) {
    const g = x.createRadialGradient(Math.random() * 512, Math.random() * 512, 4, Math.random() * 512, Math.random() * 512, 70);
    g.addColorStop(0, 'rgba(150,165,172,.16)'); g.addColorStop(1, 'rgba(220,230,235,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  }
  speckle(x, 512, 512, 2600, ['#c3ccd0', '#eef2f3', '#b5c0c5'], .4, 1.6, .5);
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function concreteTexture(base = '#8c8d80', repeat = 6) {
  const key = 'concrete' + base + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(512), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 34; i++) {
    x.fillStyle = `rgba(40,40,34,${Math.random() * .1})`;
    x.beginPath();
    const px = Math.random() * 512, py = Math.random() * 512;
    x.ellipse(px, py, 20 + Math.random() * 70, 10 + Math.random() * 50, Math.random() * 3, 0, TAU);
    x.fill();
  }
  speckle(x, 512, 512, 3200, ['#5d5e55', '#b7b8aa', '#76776d'], .4, 1.8, .35);
  cracks(x, 512, 512, 9, '#41423a', 1);
  // grime streaks
  for (let i = 0; i < 26; i++) {
    const px = Math.random() * 512;
    const g = x.createLinearGradient(px, 0, px, 512);
    g.addColorStop(0, 'rgba(45,42,34,.2)'); g.addColorStop(1, 'rgba(45,42,34,0)');
    x.fillStyle = g; x.fillRect(px, Math.random() * 200, 1 + Math.random() * 5, 312);
  }
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function plasterTexture(base = '#b09a75', repeat = 3) {
  const key = 'plaster' + base + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(512), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 55; i++) {
    const g = x.createRadialGradient(Math.random() * 512, Math.random() * 512, 3, Math.random() * 512, Math.random() * 512, 60);
    g.addColorStop(0, `rgba(70,58,40,${Math.random() * .1})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  }
  speckle(x, 512, 512, 2400, ['#8c7654', '#c8b48d', '#dac9a6'], .4, 2, .3);
  cracks(x, 512, 512, 12, '#66573f', 1.1);
  for (let i = 0; i < 30; i++) {
    const px = Math.random() * 512, py = Math.random() * 400;
    x.fillStyle = `rgba(80,68,45,${Math.random() * .14})`;
    x.fillRect(px, py, 2 + Math.random() * 4, 30 + Math.random() * 130);
  }
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function metalTexture(base = '#5a5f58', repeat = 2) {
  const key = 'metal' + base + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(256), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  speckle(x, 256, 256, 1200, ['#2e302c', '#73776d', '#484c45'], .4, 1.6, .35);
  for (let i = 0; i < 8; i++) {
    x.fillStyle = 'rgba(140,80,34,.18)';
    x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 30, 5 + Math.random() * 14, Math.random() * 2, 0, TAU); x.fill();
  }
  for (let i = 0; i < 18; i++) {
    x.fillStyle = `rgba(20,22,19,${Math.random() * .2})`;
    x.fillRect(Math.random() * 256, 0, 1 + Math.random() * 2, 256);
  }
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function corrugatedTexture(base = '#53645e', repeat = 4) {
  const key = 'corr' + base + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(256), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 10) {
    x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(i, 0, 4, 256);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(i + 5, 0, 3, 256);
  }
  speckle(x, 256, 256, 900, ['#2f3b36', '#72857c', '#874a26', '#a3642e'], .5, 2.4, .35);
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function camoTexture(kind = 'desert', size = 256, repeat = 1) {
  const key = 'camo' + kind + size + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(size), x = c.getContext('2d');
  const rand = mulberry32(kind.split('').reduce((a, b) => a + b.charCodeAt(0) * 7, 11));
  const pats = {
    desert: ['#8b7b5a', '#6c6047', '#a2916b', '#4d4534'],
    urban: ['#62676a', '#454a4d', '#7e8487', '#2c3033'],
    woodland: ['#46523a', '#2d3726', '#5d674b', '#232b1c'],
    black: ['#272927', '#1b1d1c', '#333634', '#111312'],
    arctic: ['#c2c9c8', '#98a2a2', '#dde3e2', '#717c7c'],
    blood: ['#4a2a26', '#2c1a18', '#712f26', '#171110'],
    gold: ['#8b6c2a', '#b48f3f', '#6b5220', '#d6b45c'],
    digital: ['#71766f', '#4f544e', '#8a9088', '#363b36']
  };
  const cols = pats[kind] || pats.desert;
  x.fillStyle = cols[0]; x.fillRect(0, 0, size, size);
  if (kind === 'digital') {
    const cell = 8;
    for (let yy = 0; yy < size; yy += cell) for (let xx = 0; xx < size; xx += cell) {
      if (rand() > .55) { x.fillStyle = cols[(rand() * cols.length) | 0]; x.fillRect(xx, yy, cell, cell); }
    }
  } else if (kind === 'gold') {
    const g = x.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#6b5220'); g.addColorStop(.45, '#d6b45c'); g.addColorStop(.62, '#8b6c2a'); g.addColorStop(1, '#c7a24a');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
  } else {
    for (let i = 0; i < 52; i++) {
      x.fillStyle = cols[1 + ((rand() * (cols.length - 1)) | 0)];
      x.beginPath();
      const px = rand() * size, py = rand() * size, r = 14 + rand() * 54;
      x.moveTo(px + r, py);
      for (let a = 0; a < 8; a++) {
        const ang = a / 8 * TAU, rr = r * (.5 + rand() * .8);
        x.lineTo(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr);
      }
      x.closePath(); x.fill();
    }
    for (let i = 0; i < 18; i++) {
      x.strokeStyle = cols[3]; x.globalAlpha = .3; x.lineWidth = 1 + rand() * 2;
      x.beginPath(); x.moveTo(rand() * size, rand() * size);
      x.lineTo(rand() * size, rand() * size); x.stroke();
    }
    x.globalAlpha = 1;
  }
  if (kind === 'black') { x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 0, size, size); }
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function dirtTexture(repeat = 10) {
  const key = 'dirt' + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(256), x = c.getContext('2d');
  x.fillStyle = '#6d5b42'; x.fillRect(0, 0, 256, 256);
  speckle(x, 256, 256, 2800, ['#58472f', '#84704f', '#4a3b28', '#9a8562'], .4, 1.8, .4);
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function hazardTexture(repeat = 1) {
  const key = 'hazard' + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const c = canvas(128), x = c.getContext('2d');
  x.fillStyle = '#c8a834'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#1d1e1a';
  for (let i = -128; i < 256; i += 32) { x.save(); x.translate(i, 0); x.rotate(-.5); x.fillRect(0, -60, 16, 260); x.restore(); }
  speckle(x, 128, 128, 300, ['#8b7222', '#e3c85a'], .5, 2, .4);
  const t = finish(c, repeat); texCache.set(key, t); return t;
}

export function swatch(colors) {
  return `linear-gradient(135deg,${colors[0]} 0%,${colors[0]} 34%,${colors[1]} 34%,${colors[1]} 58%,${colors[2]} 58%,${colors[2]} 78%,${colors[3]} 78%)`;
}

/* ---------------- sky ---------------- */
export function createSky(palette, opts = {}) {
  const geo = new THREE.SphereGeometry(opts.radius || 420, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(palette.sky1) },
      horizonColor: { value: new THREE.Color(palette.sky2) },
      sunColor: { value: new THREE.Color(palette.sun) },
      sunDir: { value: (opts.sunDir || new THREE.Vector3(-.4, .55, -.7)).clone().normalize() },
      cloud: { value: opts.cloud ?? .35 },
      time: { value: 0 }
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDir; uniform float cloud; uniform float time;
      varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.05; a*=.5;} return v; }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y,0.,1.);
        vec3 col = mix(horizonColor, topColor, pow(h,.52));
        float sd = max(dot(d, sunDir), 0.);
        col += sunColor * pow(sd, 380.) * 2.2;
        col += sunColor * pow(sd, 8.) * .13;
        if (h > -.02) {
          vec2 uv = d.xz / (d.y + .24) * .7;
          float c = fbm(uv * 1.9 + vec2(time*.004, 0.));
          float mask = smoothstep(.48,.78,c) * smoothstep(-.01,.2,d.y) * cloud;
          vec3 cloudCol = mix(horizonColor, vec3(.82,.8,.76), .35);
          col = mix(col, cloudCol, mask*.55);
        }
        col += vec3(.05,.045,.035) * smoothstep(.0,.12,abs(d.y));
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export function createMountains(palette, opts = {}) {
  const group = new THREE.Group();
  const rand = mulberry32(opts.seed || 9);
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(palette.fog).multiplyScalar(.72), roughness: 1, metalness: 0 });
  const count = opts.count || 26;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * TAU + rand() * .12;
    const dist = (opts.dist || 300) + rand() * 110;
    const h = (opts.height || 55) * (.35 + rand() * .9);
    const r = 50 + rand() * 90;
    const g = new THREE.ConeGeometry(r, h, 5 + ((rand() * 3) | 0), 1);
    const m = new THREE.Mesh(g, mat);
    m.position.set(Math.cos(ang) * dist, h / 2 - 12, Math.sin(ang) * dist);
    m.rotation.y = rand() * TAU;
    group.add(m);
  }
  return group;
}

export function atmosphere(count, color, size, spread, opacity) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const sp = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - .5) * spread;
    pos[i * 3 + 1] = Math.random() * spread * .5 + .5;
    pos[i * 3 + 2] = (Math.random() - .5) * spread;
    sp[i * 3] = (Math.random() - .5) * .4;
    sp[i * 3 + 1] = -Math.random() * .35 - .05;
    sp[i * 3 + 2] = (Math.random() - .5) * .4;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity, depthWrite: false, sizeAttenuation: true });
  const p = new THREE.Points(geo, mat);
  p.userData.speeds = sp;
  p.frustumCulled = false;
  return p;
}

/* ---------------- small helpers ---------------- */
export function mesh(geo, mat, x = 0, y = 0, z = 0, parent = null) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
export const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cylGeo = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);

export function box(w, h, d, mat, x = 0, y = 0, z = 0, parent = null) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
}

export function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, parent = null, s = 12) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, s), mat, x, y, z, parent);
}

export function disposeGroup(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (!m.userData || !m.userData.shared) m.dispose(); });
    }
  });
}

export function aabbFromMesh(m, pad = 0) {
  m.updateWorldMatrix(true, true);
  const b = new THREE.Box3().setFromObject(m);
  return { min: b.min.clone().addScalar(-pad), max: b.max.clone().addScalar(pad) };
}

export function makeSpriteTexture(draw, size = 128) {
  const c = canvas(size), x = c.getContext('2d');
  draw(x, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const _v1 = new THREE.Vector3();
export const _v2 = new THREE.Vector3();
export const _m1 = new THREE.Matrix4();
