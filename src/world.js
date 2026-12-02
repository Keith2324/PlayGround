import * as THREE from 'three';
import { getMap } from './data.js';
import {
  sandTexture, asphaltTexture, snowTexture, concreteTexture, plasterTexture, metalTexture,
  corrugatedTexture, dirtTexture, hazardTexture, createSky, createMountains, atmosphere,
  box, cyl, mesh, clamp, rnd, mulberry32, TAU
} from './util.js';

const _ray = new THREE.Raycaster();

export class World {
  constructor(mapId = 'al-mazrah') {
    this.mapId = mapId;
    this.cfg = getMap(mapId);
    this.scene = new THREE.Scene();
    this.colliders = [];
    this.spawns = [];
    this.nav = [];
    this.bounds = 43;
    this.playerStart = new THREE.Vector3(0, 0, 32);
    this.playerYaw = 0;
    this.fires = [];
    this.animated = [];
    this.lights = [];
    this.build();
  }

  build() {
    const p = this.cfg.palette;
    this.scene.background = new THREE.Color(p.sky2);
    this.scene.fog = new THREE.Fog(p.fog, 38, 190);
    this.setupMaterials();
    this.setupLights();
    this.setupSky();
    this.setupGround();
    if (this.mapId === 'al-mazrah') this.buildDesert();
    else if (this.mapId === 'harbor') this.buildHarbor();
    else this.buildSnow();
    this.buildBounds();
    this.addAtmosphere();
  }

  /* ================= core ================= */
  setupMaterials() {
    const p = this.cfg.palette;
    const std = (o) => new THREE.MeshStandardMaterial(o);
    const desert = this.mapId === 'al-mazrah';
    const snow = this.mapId === 'whiteout';
    const urban = this.mapId === 'harbor';
    this.mats = {
      ground: std({
        map: desert ? sandTexture(34) : urban ? asphaltTexture(30) : snowTexture(30),
        color: desert ? 0xd7c09a : urban ? 0x7d8688 : 0xffffff,
        roughness: desert ? .98 : urban ? .82 : .92, metalness: 0
      }),
      road: std({ map: urban ? asphaltTexture(14) : dirtTexture(12), color: urban ? 0x73797b : 0xa18a66, roughness: .85 }),
      concrete: std({ map: concreteTexture(desert ? '#a3977f' : urban ? '#6c7374' : '#939ba0', 3), roughness: .92 }),
      concreteDark: std({ map: concreteTexture('#5b605c', 2), roughness: .95 }),
      plaster: std({ map: plasterTexture(desert ? '#b9a583' : '#8f9187', 2), roughness: .95 }),
      plasterWarm: std({ map: plasterTexture('#a88b67', 2), roughness: .96 }),
      metal: std({ map: metalTexture('#4e524b', 2), roughness: .55, metalness: .55 }),
      darkMetal: std({ color: 0x272a26, roughness: .6, metalness: .5 }),
      rust: std({ map: metalTexture('#71452a', 2), color: 0x9a7a5e, roughness: .85, metalness: .25 }),
      wood: std({ map: metalTexture('#7a603c', 1), color: 0xa88a5a, roughness: .9 }),
      woodDark: std({ color: 0x4a3a26, roughness: .95 }),
      sandbag: std({ map: dirtTexture(3), color: 0xb9a37c, roughness: 1 }),
      sandbagSnow: std({ map: dirtTexture(3), color: 0xd7dde0, roughness: 1 }),
      glassDark: std({ color: 0x1a2222, roughness: .25, metalness: .5 }),
      glassWarm: std({ color: 0x2a2418, emissive: 0xffa457, emissiveIntensity: .65, roughness: .3 }),
      glassCold: std({ color: 0x17232a, emissive: 0x7fb6d6, emissiveIntensity: .35, roughness: .2 }),
      cloth: std({ color: 0x8a6f4b, roughness: 1, side: THREE.DoubleSide }),
      clothRed: std({ color: 0x8a4230, roughness: 1, side: THREE.DoubleSide }),
      clothTeal: std({ color: 0x3c6b6b, roughness: 1, side: THREE.DoubleSide }),
      white: std({ color: 0xe9eef0, roughness: .9 }),
      black: std({ color: 0x141513, roughness: .9 }),
      accent: new THREE.MeshBasicMaterial({ color: 0xc8f14b }),
      warmGlow: new THREE.MeshBasicMaterial({ color: 0xffb35e }),
      coolGlow: new THREE.MeshBasicMaterial({ color: 0x8fd8ff }),
      snowTop: std({ color: 0xe6ecef, roughness: .95 }),
      water: std({ color: 0x0e1d24, roughness: .18, metalness: .85 }),
      puddle: std({ color: 0x1b2a30, roughness: .08, metalness: .92 }),
      wire: new THREE.LineBasicMaterial({ color: 0x1c1f1b, transparent: true, opacity: .65 }),
      container: {}
    };
    this.containerColors = ['#4c6b64', '#8a4b32', '#3e5670', '#7a6a3e', '#5a5d5a', '#6d3b35'];
    this.containerColors.forEach((c, i) => {
      this.mats.container[i] = std({ map: corrugatedTexture(c, 2), roughness: .7, metalness: .3 });
    });
  }

  setupLights() {
    const desert = this.mapId === 'al-mazrah', urban = this.mapId === 'harbor', snow = this.mapId === 'whiteout';
    const hemi = new THREE.HemisphereLight(
      desert ? 0xdcc59b : urban ? 0x304652 : 0xd8e4ea,
      desert ? 0x4b3a26 : urban ? 0x080c0d : 0x6f7d83,
      desert ? .85 : urban ? .38 : 1.15
    );
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(desert ? 0xffd2a0 : urban ? 0x7d9bb4 : 0xe2edf4, desert ? 2.1 : urban ? .8 : 1.05);
    sun.position.set(desert ? -45 : 38, desert ? 55 : 60, desert ? -30 : -25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const d = 62;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
    sun.shadow.bias = -.0004;
    sun.shadow.normalBias = .03;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
    this.sunDir = sun.position.clone().normalize();
    if (!desert) {
      const fill = new THREE.DirectionalLight(urban ? 0x5a7c8c : 0xbfd6e2, urban ? .4 : .35);
      fill.position.set(30, 20, 30);
      this.scene.add(fill);
    }
  }

  setupSky() {
    this.sky = createSky(this.cfg.palette, {
      sunDir: this.sunDir,
      cloud: this.mapId === 'al-mazrah' ? .42 : this.mapId === 'harbor' ? .7 : .85
    });
    this.scene.add(this.sky);
    const mts = createMountains(this.cfg.palette, {
      seed: this.mapId.length * 17,
      dist: this.mapId === 'harbor' ? 220 : 300,
      height: this.mapId === 'al-mazrah' ? 74 : 58,
      count: 26
    });
    if (this.mapId === 'harbor') {
      mts.children.forEach(m => { m.position.y -= 14; m.material = new THREE.MeshBasicMaterial({ color: 0x0c151a }); });
    }
    this.scene.add(mts);
  }

  setupGround() {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(520, 520, 1, 1), this.mats.ground);
    g.rotation.x = -Math.PI / 2;
    g.receiveShadow = true;
    g.position.y = -.02;
    this.scene.add(g);
  }

  /* ================= collision ================= */
  addCollider(minx, miny, minz, maxx, maxy, maxz) {
    this.colliders.push({ min: new THREE.Vector3(minx, miny, minz), max: new THREE.Vector3(maxx, maxy, maxz) });
  }
  addMeshCollider(meshObj, pad = 0) {
    meshObj.updateWorldMatrix(true, true);
    const b = new THREE.Box3().setFromObject(meshObj);
    this.addCollider(b.min.x - pad, Math.max(0, b.min.y) - pad, b.min.z - pad, b.max.x + pad, b.max.y + pad, b.max.z + pad);
  }
  boxCollider(x, z, w, d, h = 2) {
    this.addCollider(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2);
  }
  canStand(x, z, r = .34, y = 0, height = 1.75) {
    if (Math.abs(x) > this.bounds - r || Math.abs(z) > this.bounds - r) return false;
    for (const c of this.colliders) {
      if (y + height <= c.min.y || y >= c.max.y) continue;
      const cx = clamp(x, c.min.x, c.max.x), cz = clamp(z, c.min.z, c.max.z);
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }
  move(pos, dx, dz, r = .34, y = 0, height = 1.75) {
    if (this.canStand(pos.x + dx, pos.z, r, y, height)) pos.x += dx;
    if (this.canStand(pos.x, pos.z + dz, r, y, height)) pos.z += dz;
  }
  rayDistance(origin, dir, maxDist) {
    let best = maxDist;
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const invx = 1 / (dir.x || 1e-9), invy = 1 / (dir.y || 1e-9), invz = 1 / (dir.z || 1e-9);
    for (const c of this.colliders) {
      let t1 = (c.min.x - ox) * invx, t2 = (c.max.x - ox) * invx;
      let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
      t1 = (c.min.y - oy) * invy; t2 = (c.max.y - oy) * invy;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      t1 = (c.min.z - oz) * invz; t2 = (c.max.z - oz) * invz;
      tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
      if (tmax >= Math.max(tmin, 0) && tmin < best && tmin > 0) best = tmin;
    }
    return best;
  }
  lineOfSight(a, b) {
    const dir = b.clone().sub(a);
    const dist = dir.length();
    if (dist < .01) return true;
    dir.multiplyScalar(1 / dist);
    return this.rayDistance(a, dir, dist - .05) >= dist - .06;
  }

  /* ================= props ================= */
  addBox(w, h, d, mat, x, y, z, opts = {}) {
    const b = box(w, h, d, mat, x, y, z, opts.parent || this.scene);
    b.rotation.y = opts.ry || 0;
    if (opts.rz) b.rotation.z = opts.rz;
    if (opts.cast !== undefined) b.castShadow = opts.cast;
    if (opts.receive !== undefined) b.receiveShadow = opts.receive;
    if (opts.collide !== false) this.boxCollider(x, z, w + (opts.pad || 0), d + (opts.pad || 0), Math.max(.4, y + h / 2));
    return b;
  }

  crate(x, z, s = 1, ry = 0, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const h = s * (opts.tall ? 1.35 : 1);
    const body = box(s, h, s, opts.snow ? this.mats.snowTop : this.mats.wood, 0, h / 2, 0, g);
    const dark = opts.snow ? this.mats.concreteDark : this.mats.woodDark;
    for (let i = 0; i < 3; i++) {
      box(s * 1.01, .05, s * 1.01, dark, 0, .12 + i * (h / 3), 0, g);
    }
    box(.09, h * .95, .02, dark, -s * .26, h / 2, s / 2 + .01, g);
    box(.09, h * .95, .02, dark, s * .26, h / 2, s / 2 + .01, g);
    if (opts.snow) box(s * .95, .04, s * .95, this.mats.white, 0, h + .02, 0, g);
    this.boxCollider(x, z, s + .1, s + .1, h);
    return g;
  }

  barrel(x, z, color = 'rust', opts = {}) {
    const mat = opts.snow ? this.mats.rust : color === 'blue' ? this.mats.metal : this.mats.rust;
    const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
    cyl(.3, .3, .92, mat, 0, .46, 0, g, 14);
    [.18, .5, .8].forEach(y => cyl(.315, .315, .035, this.mats.darkMetal, 0, y, 0, g, 14));
    cyl(.3, .3, .02, this.mats.darkMetal, 0, .93, 0, g, 14);
    if (opts.snow) cyl(.31, .32, .035, this.mats.white, 0, .94, 0, g, 14);
    this.boxCollider(x, z, .62, .62, 1);
    return g;
  }

  fireBarrel(x, z, opts = {}) {
    this.barrel(x, z, 'rust', opts);
    const light = new THREE.PointLight(0xff8a3d, opts.snow ? 24 : 38, 16, 2);
    light.position.set(x, 1.4, z);
    this.scene.add(light);
    this.lights.push(light);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.28, .8, 8), new THREE.MeshBasicMaterial({ color: 0xffad55, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.position.set(x, 1.45, z);
    this.scene.add(flame);
    this.fires.push({ light, flame, base: light.intensity, t: Math.random() * 9 });
    return flame;
  }

  sandbags(x, z, ry = 0, len = 3, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const mat = opts.snow ? this.mats.sandbagSnow : this.mats.sandbag;
    const rows = 3, cols = Math.max(2, Math.round(len / .62));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bag = mesh(new THREE.SphereGeometry(.33, 8, 6), mat, -len / 2 + .35 + c * (len - .5) / (cols - 1 || 1), .2 + r * .29, (r % 2) * .08, g);
        bag.scale.set(1.1, .58, .72);
        bag.rotation.y = (Math.random() - .5) * .2;
      }
    }
    this.addCollider(x - len / 2 - .2, 0, z - .5, x + len / 2 + .2, .9, z + .5);
    return g;
  }

  hesco(x, z, ry = 0, len = 4, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    box(len, 1.3, 1, opts.snow ? this.mats.sandbagSnow : this.mats.sandbag, 0, .65, 0, g);
    box(len + .04, .05, 1.04, this.mats.metal, 0, .4, 0, g);
    box(len + .04, .05, 1.04, this.mats.metal, 0, 1.0, 0, g);
    for (let i = 0; i <= len; i += .8) box(.035, 1.34, 1.02, this.mats.metal, -len / 2 + i, .65, 0, g);
    if (opts.snow) box(len, .08, 1.02, this.mats.white, 0, 1.31, 0, g);
    this.boxCollider(x, z, len, 1, 1.4);
    return g;
  }

  barrier(x, z, ry = 0, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    box(2.6, .3, .8, this.mats.concrete, 0, .15, 0, g);
    box(2.3, .7, .5, this.mats.concrete, 0, .6, 0, g);
    box(2.1, .22, .35, this.mats.concreteDark, 0, 1.02, 0, g);
    if (opts.snow) box(2.4, .05, .7, this.mats.white, 0, .34, 0, g);
    this.boxCollider(x, z, ry % Math.PI === 0 ? 2.6 : 1, ry % Math.PI === 0 ? 1 : 2.6, 1.1);
    return g;
  }

  carWreck(x, z, ry = 0, color = 0x4a4a40, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: .75, metalness: .35 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c3a26, roughness: .95 });
    box(1.9, .55, 4.25, bodyMat, 0, .55, 0, g);
    box(1.72, .58, 2.1, rustMat, 0, 1.05, .1, g);
    box(1.6, .35, .06, this.mats.glassDark, 0, 1.08, -1, g);
    box(1.6, .38, .06, this.mats.glassDark, 0, 1.08, 1.15, g);
    box(1.86, .16, .35, this.mats.darkMetal, 0, .38, -2.12, g);
    box(1.86, .16, .35, this.mats.darkMetal, 0, .38, 2.12, g);
    for (const [wx, wz] of [[-.95, -1.35], [.95, -1.35], [-.95, 1.4], [.95, 1.4]]) {
      const wheel = cyl(.36, .36, .25, this.mats.black, wx, .36, wz, g, 12);
      wheel.rotation.z = Math.PI / 2;
      if (opts.burnt && wz < 0) wheel.scale.setScalar(.7);
    }
    if (opts.snow) box(1.9, .06, 4.2, this.mats.white, 0, .82, 0, g);
    this.boxCollider(x, z, Math.abs(Math.cos(ry)) > .5 ? 2 : 4.4, Math.abs(Math.cos(ry)) > .5 ? 4.4 : 2, 1.4);
    return g;
  }

  marketStall(x, z, ry = 0, cloth = 'cloth') {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const wood = this.mats.woodDark;
    for (const [lx, lz] of [[-1.2, -1], [1.2, -1], [-1.2, 1], [1.2, 1]]) {
      box(.07, 2.5, .07, wood, lx, 1.25, lz, g);
    }
    const top = box(2.9, .08, 2.4, this.mats[cloth] || this.mats.cloth, 0, 2.5, 0, g);
    top.rotation.z = .04;
    box(2.3, .12, 1.2, this.mats.wood, 0, .9, 0, g);
    box(.08, .9, .08, wood, -1, .45, -.6, g);
    box(.08, .9, .08, wood, 1, .45, -.6, g);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.MeshStandardMaterial({ color: [0xa8763b, 0x8f5c2e, 0x6e884a][i % 3], roughness: .9 });
      mesh(new THREE.SphereGeometry(.12, 6, 5), c, -.8 + (i % 3) * .45, 1.02, -.2 + Math.floor(i / 3) * .3, g);
    }
    box(1.4, .06, .5, this.mats.clothRed, -.6, .96, -.45, g).rotation.y = .2;
    this.boxCollider(x, z, 2.4, 2, 2.5);
    return g;
  }

  palm(x, z, h = 6, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4a34, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: opts.snow ? 0x53604d : 0x45552f, roughness: .95, side: THREE.DoubleSide });
    let yy = 0;
    for (let i = 0; i < 7; i++) {
      const seg = cyl(.19 - i * .014, .22 - i * .014, h / 7, trunkMat, Math.sin(i * .7) * .15, yy + h / 14, Math.cos(i * .4) * .1, g, 7);
      seg.rotation.z = .05 * Math.sin(i);
      yy += h / 7;
    }
    const crown = new THREE.Group(); crown.position.set(Math.sin(4.9) * .15, h, Math.cos(2.8) * .1); g.add(crown);
    for (let i = 0; i < 9; i++) {
      const ang = i / 9 * TAU;
      const leaf = mesh(new THREE.PlaneGeometry(2.2, .65, 4, 1), leafMat, Math.cos(ang) * 1, .1, Math.sin(ang) * 1, crown);
      leaf.rotation.set(-.5, -ang, 0);
      leaf.rotation.order = 'YXZ';
      leaf.scale.set(1, 1, 1);
      const droop = leaf.geometry.attributes.position;
      for (let v = 0; v < droop.count; v++) {
        const xx = droop.getX(v);
        droop.setY(v, droop.getY(v) - Math.abs(xx) * .18);
      }
      droop.needsUpdate = true;
    }
    if (!opts.snow) {
      for (let i = 0; i < 4; i++) mesh(new THREE.SphereGeometry(.1, 5, 4), new THREE.MeshStandardMaterial({ color: 0x7a4b25, roughness: 1 }), (Math.random() - .5) * .5, h - .3, (Math.random() - .5) * .5, g);
    }
    this.boxCollider(x, z, .5, .5, h);
    return g;
  }

  pine(x, z, h = 7, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.random() * TAU; this.scene.add(g);
    cyl(.18, .26, h * .35, this.mats.woodDark, 0, h * .17, 0, g, 7);
    const green = new THREE.MeshStandardMaterial({ color: 0x31402f, roughness: 1 });
    for (let i = 0; i < 4; i++) {
      const r = 1.9 - i * .36, y = h * .3 + i * h * .18;
      mesh(new THREE.ConeGeometry(r, h * .34, 8), green, 0, y + h * .1, 0, g);
      if (opts.snow) mesh(new THREE.ConeGeometry(r * .82, h * .16, 8), this.mats.white, 0, y + h * .2, 0, g);
    }
    this.boxCollider(x, z, .6, .6, h);
    return g;
  }

  streetlight(x, z, ry = 0, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    cyl(.09, .13, 5.6, this.mats.darkMetal, 0, 2.8, 0, g, 8);
    const arm = box(.08, .08, 1.5, this.mats.darkMetal, 0, 5.55, .65, g);
    box(.42, .14, .5, this.mats.darkMetal, 0, 5.5, 1.4, g);
    const lamp = box(.34, .04, .4, this.mats.warmGlow, 0, 5.42, 1.4, g);
    if (opts.light !== false) {
      const l = new THREE.PointLight(0xffb35e, this.mapId === 'harbor' ? 30 : 10, 14, 2);
      l.position.set(x + Math.sin(ry) * 1.4, 5.2, z + Math.cos(ry) * 1.4);
      this.scene.add(l); this.lights.push(l);
    }
    this.boxCollider(x, z, .3, .3, 5.6);
    return g;
  }

  container(x, z, ry = 0, colorIndex = 0, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const mat = this.mats.container[colorIndex % this.containerColors.length];
    const w = 2.45, h = 2.6, d = opts.short ? 3.1 : 6.1;
    box(w, h, d, mat, 0, h / 2 + (opts.y || 0), 0, g);
    // door end
    box(w * .96, h * .94, .04, this.mats.darkMetal, 0, h / 2 + (opts.y || 0), d / 2 + .03, g);
    for (let i = -1; i <= 1; i += 2) {
      box(.07, h * .9, .08, this.mats.metal, i * .45, h / 2 + (opts.y || 0), d / 2 + .07, g);
      box(.3, .05, .1, this.mats.metal, i * .45, h * .55 + (opts.y || 0), d / 2 + .07, g);
    }
    // top corner castings
    for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
      box(.18, .16, .18, this.mats.darkMetal, ix * (w / 2 - .1), h + (opts.y || 0) - .08, iz * (d / 2 - .1), g);
    }
    if (opts.snow) box(w, .07, d, this.mats.white, 0, h + (opts.y || 0) + .02, 0, g);
    const ex = Math.abs(Math.cos(ry)) > .5 ? w : d, ez = Math.abs(Math.cos(ry)) > .5 ? d : w;
    this.addCollider(x - ex / 2, opts.y || 0, z - ez / 2, x + ex / 2, h + (opts.y || 0), z + ez / 2);
    return g;
  }

  fence(x, z, len = 6, ry = 0, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const posts = Math.ceil(len / 2.5);
    for (let i = 0; i <= posts; i++) {
      box(.06, 2.3, .06, this.mats.darkMetal, -len / 2 + i * len / posts, 1.15, 0, g);
    }
    for (let i = 0; i < 5; i++) box(len, .015, .015, this.mats.darkMetal, 0, .4 + i * .4, 0, g);
    // diagonal wire
    const pts = [];
    for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(-len / 2 + i * len / 7, .7 + (i % 2) * .1, .02));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    g.add(new THREE.Line(geo, this.mats.wire));
    this.boxCollider(x, z, Math.abs(Math.cos(ry)) > .5 ? len : .3, Math.abs(Math.cos(ry)) > .5 ? .3 : len, 2.3);
    return g;
  }

  cable(a, b, sag = 1.2, mat = null) {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      pts.push(new THREE.Vector3(
        a.x + (b.x - a.x) * t,
        a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag,
        a.z + (b.z - a.z) * t
      ));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat || this.mats.wire);
    this.scene.add(line);
    return line;
  }

  rubble(x, z, spread = 2, count = 8, opts = {}) {
    const mat = opts.snow ? this.mats.concreteDark : this.mats.concreteDark;
    for (let i = 0; i < count; i++) {
      const s = .15 + Math.random() * .55;
      const b = box(s, s * .5, s * .8, Math.random() > .5 ? mat : this.mats.rust, x + (Math.random() - .5) * spread, s * .2, z + (Math.random() - .5) * spread);
      b.rotation.set(Math.random(), Math.random() * TAU, Math.random() * .3);
    }
    if (opts.snow) {
      for (let i = 0; i < 4; i++) {
        const dune = mesh(new THREE.SphereGeometry(.5 + Math.random(), 7, 5), this.mats.snowTop, x + (Math.random() - .5) * spread, .04, z + (Math.random() - .5) * spread);
        dune.scale.set(1.4, .25, 1.2);
      }
    }
  }

  sign(x, y, z, w, h, text, opts = {}) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = opts.bg || '#0d1310'; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = opts.color || '#c8f14b'; ctx.lineWidth = 3; ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = opts.color || '#c8f14b';
    ctx.font = 'bold 52px "Arial Narrow", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 62);
    if (opts.sub) { ctx.font = '18px monospace'; ctx.fillStyle = 'rgba(220,230,210,.6)'; ctx.fillText(opts.sub, 256, 102); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: opts.transparent, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    plane.position.set(x, y, z);
    if (opts.ry) plane.rotation.y = opts.ry;
    this.scene.add(plane);
    if (opts.light) {
      const l = new THREE.PointLight(opts.light, 18, 10, 2);
      l.position.set(x, y, z + (opts.ry ? 0 : 1));
      this.scene.add(l); this.lights.push(l);
    }
    return plane;
  }

  watchtower(x, z, ry = 0, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const wood = opts.snow ? this.mats.darkMetal : this.mats.woodDark;
    const legOff = 1.2;
    for (const [lx, lz] of [[-legOff, -legOff], [legOff, -legOff], [-legOff, legOff], [legOff, legOff]]) {
      const leg = box(.16, 5, .16, wood, lx, 2.5, lz, g);
      leg.rotation.z = lx * .035; leg.rotation.x = lz * .035;
    }
    box(3.1, .18, 3.1, this.mats.wood, 0, 5, 0, g);
    box(3.1, 1.1, .1, wood, 0, 5.6, -1.55, g);
    box(3.1, 1.1, .1, wood, 0, 5.6, 1.55, g);
    box(.1, 1.1, 3.1, wood, -1.55, 5.6, 0, g);
    box(.1, 1.1, 3.1, wood, 1.55, 5.6, 0, g);
    box(3.6, .16, 3.6, this.mats.darkMetal, 0, 6.25, 0, g);
    // ladder
    for (let i = 0; i < 9; i++) box(.06, .06, .5, this.mats.metal, 1.2, .5 + i * .5, 1.75, g);
    box(.06, 5, .06, this.mats.metal, 1.05, 2.5, 1.75, g);
    box(.06, 5, .06, this.mats.metal, 1.35, 2.5, 1.75, g);
    this.boxCollider(x, z, 3.4, 3.4, 6.3);
    return g;
  }

  radarDish(x, y, z, scale = 1) {
    const g = new THREE.Group(); g.position.set(x, y, z); this.scene.add(g);
    cyl(.22, .3, 2.6, this.mats.metal, 0, 1.3, 0, g, 10);
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(1.55, 18, 10, 0, TAU, 0, Math.PI * .32),
      new THREE.MeshStandardMaterial({ color: 0xb5b9b2, roughness: .55, metalness: .5, side: THREE.DoubleSide })
    );
    dish.scale.set(1, .55, 1);
    dish.rotation.set(-.9, 0, .3);
    dish.position.set(.3, 3.1, .2);
    dish.castShadow = true;
    g.add(dish);
    box(.08, 1.4, .08, this.mats.metal, 0, 3.2, .55, g);
    const strut = box(.06, .06, 1.4, this.mats.metal, 0, 3.5, 1, g); strut.rotation.x = -.4;
    this.animated.push({ type: 'radar', obj: dish, speed: .25 });
    return g;
  }

  buildBounds() {
    const B = this.bounds + .5;
    this.addCollider(-B, 0, -B, B, 12, -B + .6);
    this.addCollider(-B, 0, B - .6, B, 12, B);
    this.addCollider(-B, 0, -B, -B + .6, 12, B);
    this.addCollider(B - .6, 0, -B, B, 12, B);
  }

  addAtmosphere() {
    const snow = this.mapId === 'whiteout', urban = this.mapId === 'harbor';
    this.ambientParticles = atmosphere(
      snow ? 900 : urban ? 500 : 320,
      snow ? 0xffffff : urban ? 0x8fa6b4 : 0xd8c39b,
      snow ? .13 : urban ? .05 : .07,
      110,
      snow ? .75 : urban ? .35 : .3
    );
    this.ambientParticles.position.y = 0;
    this.scene.add(this.ambientParticles);
  }

  /* ================= buildings ================= */
  wallRun(cx, cz, len, ry, h, opts = {}) {
    const t = opts.thickness || .32;
    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    group.rotation.y = ry;
    this.scene.add(group);
    const mat = opts.mat || this.mats.plaster;
    const doorW = opts.door ? (opts.doorW || 2.2) : 0;
    const doorCenter = opts.doorCenter || 0;
    const doorStart = doorCenter - doorW / 2, doorEnd = doorCenter + doorW / 2;
    const sill = 1.0, winTop = 2.0;
    const winW = .95, winGap = 2.55;

    const localBox = (w, hh, d, x, y, z) => box(w, hh, d, mat, x, y, z, group);

    // bottom strip
    if (doorW > 0) {
      const lw = (doorStart + len / 2);
      const rw = (len / 2 - doorEnd);
      if (lw > .05) localBox(lw, sill, t, -len / 2 + lw / 2, sill / 2, 0);
      if (rw > .05) localBox(rw, sill, t, len / 2 - rw / 2, sill / 2, 0);
    } else {
      localBox(len, sill, t, 0, sill / 2, 0);
    }
    // upper strip
    localBox(len, h - winTop, t, 0, (h + winTop) / 2, 0);

    // windows
    const windows = [];
    if (opts.windows !== false) {
      const n = Math.max(1, Math.floor(len / winGap));
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + (i + .5) * (len / n);
        if (doorW > 0 && x > doorStart - winW / 2 && x < doorEnd + winW / 2) continue;
        windows.push(x);
      }
    }
    // solid pillars between windows from sill..winTop
    let cursor = -len / 2;
    const holes = windows.map(x => [x - winW / 2, x + winW / 2]);
    if (doorW > 0) holes.push([doorStart, doorEnd]);
    holes.sort((a, b) => a[0] - b[0]);
    for (const [a, b] of holes) {
      if (a > cursor + .02) localBox(a - cursor, winTop - sill, t, (cursor + a) / 2, (sill + winTop) / 2, 0);
      cursor = Math.max(cursor, b);
    }
    if (cursor < len / 2 - .02) localBox(len / 2 - cursor, winTop - sill, t, (cursor + len / 2) / 2, (sill + winTop) / 2, 0);

    // window frames + sills
    for (const x of windows) {
      localBox(winW + .12, .07, t + .16, x, sill - .02, 0);
      localBox(winW + .12, .07, t + .16, x, winTop + .02, 0);
      localBox(.06, winTop - sill, t + .14, x - winW / 2, (sill + winTop) / 2, 0);
      localBox(.06, winTop - sill, t + .14, x + winW / 2, (sill + winTop) / 2, 0);
      // glass
      if (opts.glass !== false) {
        const gm = opts.glassMat || this.mats.glassDark;
        localBox(winW - .08, winTop - sill - .08, .02, x, (sill + winTop) / 2, 0);
        const frame = localBox(.025, winTop - sill, .03, x, (sill + winTop) / 2, 0);
        frame.material = this.mats.darkMetal;
        frame.scale.x = 1;
        localBox(.025, winTop - sill, .04, x, (sill + winTop) / 2, 0).material = this.mats.darkMetal;
      }
    }
    // door frame
    if (doorW > 0) {
      localBox(.1, 2.16, t + .1, doorStart, 1.08, 0);
      localBox(.1, 2.16, t + .1, doorEnd, 1.08, 0);
      localBox(doorW + .2, .1, t + .1, doorCenter, 2.16, 0);
      // hanging door panel, opened inward
      if (opts.doorPanel !== false) {
        const door = box(doorW * .93, 2.05, .06, opts.doorMat || this.mats.woodDark, doorEnd + .45, 1.02, .4, group);
        door.rotation.y = -1.0;
      }
    }
    // collider spans (doorway is walkable, everything else solid)
    const addLocalCollider = (a, b, y0, y1) => {
      const cs = Math.cos(ry), sn = Math.sin(ry);
      const pts = [[a, -t / 2], [b, -t / 2], [a, t / 2], [b, t / 2]].map(([lx, lz]) =>
        [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs]);
      const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
      this.addCollider(Math.min(...xs), y0, Math.min(...zs), Math.max(...xs), y1, Math.max(...zs));
    };
    if (doorW > 0) {
      if (doorStart > -len / 2 + .02) addLocalCollider(-len / 2, doorStart, 0, h);
      if (doorEnd < len / 2 - .02) addLocalCollider(doorEnd, len / 2, 0, h);
      addLocalCollider(-len / 2, len / 2, 2.16, h);
    } else {
      addLocalCollider(-len / 2, len / 2, 0, h);
    }
    return group;
  }

  building(x, z, w, d, h, opts = {}) {
    const ry = opts.ry || 0;
    const mat = opts.mat || this.mats.plaster;
    const hw = w / 2, hd = d / 2;
    // group transform for visuals, but wallRun accepts world-ish coords; only support ry=0 for simplicity
    // floor
    const floor = box(w, .1, d, this.mats.concreteDark, x, .05, z, this.scene);
    floor.receiveShadow = true;
    // roof
    const roofMat = opts.roofMat || this.mats.concreteDark;
    box(w + .5, .28, d + .5, roofMat, x, h + .14, z, this.scene);
    // parapet
    if (opts.parapet !== false) {
      const ph = .85, py = h + .28 + ph / 2;
      box(w + .5, ph, .25, mat, x, py, z - hd - .12, this.scene);
      box(w + .5, ph, .25, mat, x, py, z + hd + .12, this.scene);
      box(.25, ph, d + .5, mat, x - hw - .12, py, z, this.scene);
      box(.25, ph, d + .5, mat, x + hw + .12, py, z, this.scene);
    }
    // walls
    const wallOpts = { mat, thickness: .3, door: false, windows: true, glassMat: opts.glassMat };
    this.wallRun(x, z - hd, w, 0, h, { ...wallOpts, door: opts.door === 'n', doorCenter: opts.doorX || 0, doorW: opts.doorW, doorPanel: opts.doorPanel });
    this.wallRun(x, z + hd, w, 0, h, { ...wallOpts, door: opts.door === 's', doorCenter: opts.doorX || 0, doorW: opts.doorW, doorPanel: opts.doorPanel });
    this.wallRun(x - hw, z, d, Math.PI / 2, h, { ...wallOpts, door: opts.door === 'w', doorCenter: opts.doorZ || 0, doorW: opts.doorW, doorPanel: opts.doorPanel });
    this.wallRun(x + hw, z, d, Math.PI / 2, h, { ...wallOpts, door: opts.door === 'e', doorCenter: opts.doorZ || 0, doorW: opts.doorW, doorPanel: opts.doorPanel });

    // interior details
    if (opts.interior !== false) {
      const il = new THREE.PointLight(opts.interiorColor || 0xffc27a, opts.interiorIntensity || 6, Math.max(w, d) * .8, 2);
      il.position.set(x, Math.min(2.4, h - .6), z);
      this.scene.add(il); this.lights.push(il);
      if (opts.interiorCrates !== false) {
        this.crate(x + hw * .4, z + hd * .35, .8, .3);
        this.crate(x - hw * .45, z - hd * .1, .7, -.2);
        this.barrel(x - hw * .1, z + hd * .45);
      }
      if (opts.table) {
        box(1.8, .12, .9, this.mats.wood, x - hw * .3, 1, z, this.scene);
        box(.08, 1, .08, this.mats.woodDark, x - hw * .3 - .7, .5, z, this.scene);
        box(.08, 1, .08, this.mats.woodDark, x - hw * .3 + .7, .5, z, this.scene);
      }
    }
    return { x, z, w, d, h };
  }

  ruinedWall(x, z, len, ry = 0, h = 2.4, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const mat = opts.mat || this.mats.plaster;
    const segs = 5;
    for (let i = 0; i < segs; i++) {
      const sh = h * (.45 + Math.random() * .65);
      const b = box(len / segs - .04, sh, .3, mat, -len / 2 + (i + .5) * len / segs, sh / 2, 0, g);
      b.rotation.z = (Math.random() - .5) * .04;
    }
    this.boxCollider(x, z, Math.abs(Math.cos(ry)) > .5 ? len : .4, Math.abs(Math.cos(ry)) > .5 ? .4 : len, h);
    if (opts.snow) box(len, .08, .34, this.mats.white, 0, h * .5, 0, g);
    return g;
  }

  /* ================= MAP: DESERT ================= */
  buildDesert() {
    // roads
    const road1 = new THREE.Mesh(new THREE.PlaneGeometry(90, 7.5), this.mats.road);
    road1.rotation.x = -Math.PI / 2; road1.position.set(0, .01, 4); road1.receiveShadow = true; this.scene.add(road1);
    const road2 = new THREE.Mesh(new THREE.PlaneGeometry(6, 90), this.mats.road);
    road2.rotation.x = -Math.PI / 2; road2.position.set(-15, .012, 0); road2.receiveShadow = true; this.scene.add(road2);
    // road edge stones
    for (let i = -40; i < 44; i += 3.4) {
      if (Math.random() > .2) box(.6, .18, .45, this.mats.concreteDark, i, .09, .9 + Math.random() * .15, this.scene).rotation.y = Math.random();
    }

    this.playerStart.set(0, 0, 32); this.playerYaw = 0;

    // main souk building
    this.building(0, -4, 18, 11, 5.6, { door: 's', doorX: 0, doorW: 2.6, mat: this.mats.plasterWarm, table: true });
    // rooftop dish + crates
    this.radarDish(4, 5.8, -7, .55);
    this.crate(-5, -7, 1, .2);
    this.sign(0, 3.4, 1.8, 4.4, 1.1, 'SOUK // 07', { sub: 'AL-MAZRAH', bg: '#2b2418', color: '#e8d2a2' });
    this.cable(new THREE.Vector3(-6, 5.9, 1.7), new THREE.Vector3(-22, 5.4, 3), .6);
    this.cable(new THREE.Vector3(6, 5.9, 1.7), new THREE.Vector3(24, 5.6, 1), .8);

    // west compound
    this.building(-27, -20, 15, 13, 7.2, { door: 'e', doorZ: 1.5, doorW: 2.4, mat: this.mats.plaster, interiorIntensity: 3 });
    this.crate(-29, -18, .9, .4, { tall: true });
    this.hesco(-36, -12, 0, 4);
    this.sandbags(-19, -12, -.2, 3);
    this.palm(-15, -12, 6.4);
    this.barrel(-17, -16, 'rust');
    this.barrel(-16.2, -15.4, 'blue');

    // east house
    this.building(28, -22, 13, 11, 5.2, { door: 'w', doorZ: 0, doorW: 2.2, mat: this.mats.plasterWarm, interior: true });
    this.carWreck(19, -14, 1.1, 0x555246, { burnt: true });
    this.sandbags(17, -9, .5, 2.6);
    this.crate(33, -12, 1, -.2);
    this.crate(32, -13.2, .75, .3);

    // shops south west / east
    this.building(-28, 15, 13, 10, 4.6, { door: 'e', doorZ: 0, doorW: 2.4, mat: this.mats.plasterWarm, table: true });
    this.marketStall(-18, 8, .2, 'clothRed');
    this.marketStall(-22, 12, -.1, 'clothTeal');
    this.palm(-18, 15, 5.8);
    this.barrel(-23, 7);
    this.crate(-20, 5.5, .9, .1);

    this.building(29, 14, 14, 11, 6, { door: 'n', doorX: 0, doorW: 2.3, mat: this.mats.plaster, interiorIntensity: 4 });
    this.marketStall(18, 10, .4, 'cloth');
    this.marketStall(22, 5, -.2, 'clothRed');
    this.palm(24, 18, 6.7);
    this.sandbags(25, 22, 1.2, 3.2);
    this.barrel(17, 18);

    // north block ruins / wall
    this.building(0, -33, 16, 8, 6, { door: 's', doorW: 2.2, mat: this.mats.plasterWarm, windows: true, interior: true });
    this.ruinedWall(-16, -30, 9, 0, 3.2);
    this.ruinedWall(16, -32, 8, .2, 2.8);
    this.hesco(9, -26, .1, 4.5);
    this.barrel(-9, -27);
    this.carWreck(-12, -26, .4, 0x5b5344, { burnt: true });
    this.sandbags(5, -24, -.3, 2.8);

    // south ruins / start area cover
    this.ruinedWall(-13, 24, 8, 0, 2.4);
    this.ruinedWall(14, 24, 7, .3, 2.1);
    this.hesco(-17, 29, 0, 4);
    this.hesco(17, 31, 0, 4);
    this.sandbags(0, 20, 0, 3.4);
    this.crate(-4, 25, 1, .2);
    this.crate(-3, 24, .75, -.3);
    this.barrel(6, 28);
    this.carWreck(-7, 29, 1.4, 0x4b4d42, { burnt: true });
    this.palm(-19, 20, 6.2);
    this.palm(20, 20, 5.6);

    // center plaza cover
    this.sandbags(-8, 12, .2, 3.5);
    this.sandbags(8, 6, -.4, 3);
    this.barrier(5, 15, 0);
    this.barrier(-3, 16, .1);
    this.barrel(10, 10);
    this.barrel(10.8, 10.6);
    this.crate(12, 12, .9, .4);
    this.marketStall(2, 9, 0, 'clothTeal');
    this.carWreck(11, -1, .2, 0x756a51, { burnt: true });
    this.carWreck(-10, 2, 1.8, 0x4e4c3f);

    // south facing perimeter rubble and palms
    this.palm(-33, 34, 7);
    this.palm(34, 35, 6.3);
    this.rubble(-36, 25, 4, 10);
    this.rubble(34, 26, 4, 10);
    this.palm(33, -31, 6.8);

    // extra far cover / compound walls
    this.ruinedWall(-37, -4, 10, Math.PI / 2, 3);
    this.ruinedWall(37, 4, 10, Math.PI / 2, 3.4);
    this.hesco(30, -35, .2, 5);
    this.sandbags(-38, -28, .1, 3.6);
    this.barrel(-39, -27);
    this.crate(38, -31, 1.1, .2);

    // distant village silhouettes
    const rand = mulberry32(42);
    for (let i = 0; i < 22; i++) {
      const ang = rand() * TAU, dist = 62 + rand() * 80;
      const w = 6 + rand() * 12, h = 4 + rand() * 9, d = 6 + rand() * 12;
      const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#8f7c5d').multiplyScalar(.7 + rand() * .25), roughness: 1 });
      const b = box(w, h, d, mat, Math.cos(ang) * dist, h / 2, Math.sin(ang) * dist, this.scene);
      b.castShadow = false;
      if (rand() > .6) box(w * .8, 2, d * .8, mat, Math.cos(ang) * dist, h + 1, Math.sin(ang) * dist, this.scene).castShadow = false;
    }
    // dry dunes outside
    for (let i = 0; i < 16; i++) {
      const ang = rand() * TAU, dist = 72 + rand() * 60;
      const d = mesh(new THREE.SphereGeometry(10 + rand() * 22, 8, 5), new THREE.MeshStandardMaterial({ color: 0xb09a73, roughness: 1 }), Math.cos(ang) * dist, -4, Math.sin(ang) * dist, this.scene);
      d.scale.set(1.6, .25, 1.2); d.castShadow = false;
    }

    this.spawns = [
      new THREE.Vector3(-37, 0, -6), new THREE.Vector3(37, 0, -8), new THREE.Vector3(0, 0, -39),
      new THREE.Vector3(-33, 0, 32), new THREE.Vector3(34, 0, 31), new THREE.Vector3(-38, 0, 18),
      new THREE.Vector3(38, 0, 20), new THREE.Vector3(-20, 0, -36), new THREE.Vector3(20, 0, -36),
      new THREE.Vector3(-8, 0, 36), new THREE.Vector3(9, 0, 37)
    ];
    this.nav = [
      new THREE.Vector3(0, 0, 12), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-8, 0, 8),
      new THREE.Vector3(8, 0, 12), new THREE.Vector3(-18, 0, 4), new THREE.Vector3(18, 0, 0),
      new THREE.Vector3(-25, 0, -8), new THREE.Vector3(24, 0, -10), new THREE.Vector3(0, 0, -22),
      new THREE.Vector3(-12, 0, -20), new THREE.Vector3(12, 0, -20), new THREE.Vector3(-8, 0, 20)
    ];
  }

  /* ================= MAP: HARBOR ================= */
  buildHarbor() {
    this.playerStart.set(0, 0, 33); this.playerYaw = 0;

    // wet asphalt already ground, add road markings
    const markMat = new THREE.MeshBasicMaterial({ color: 0xa4a88e, transparent: true, opacity: .25 });
    for (let i = -36; i < 40; i += 7) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .14), markMat);
      m.rotation.x = -Math.PI / 2; m.position.set(i, .015, 7); this.scene.add(m);
    }
    for (let i = -36; i < 40; i += 7) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.14, 3.4), markMat);
      m.rotation.x = -Math.PI / 2; m.position.set(-4, .015, i); this.scene.add(m);
    }
    // puddles
    const puddlePos = [[4, 12], [-8, 4], [12, -4], [-14, 20], [18, 22], [0, -12], [-24, -4], [26, 10], [8, 30], [-30, 26]];
    for (const [x, z] of puddlePos) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(1.4 + Math.random() * 2, 12), this.mats.puddle);
      p.rotation.x = -Math.PI / 2; p.position.set(x, .025, z); p.scale.set(1.8, 1, 1); p.receiveShadow = true; this.scene.add(p);
    }

    // warehouses west
    this.building(-27, -8, 24, 16, 9.5, { door: 'e', doorZ: 2, doorW: 4, mat: this.mats.concrete, parapet: false, interiorIntensity: 9, glassMat: this.mats.glassWarm, table: true });
    // roof industrial units
    box(5, 2, 4, this.mats.metal, -31, 10.5, -10, this.scene);
    box(3, 1.4, 3, this.mats.concreteDark, -20, 10.2, -4, this.scene);
    this.streetlight(-14, 4, 2.4, { light: false });

    // office block east
    this.building(27, -23, 16, 14, 15, { door: 'w', doorZ: 0, doorW: 2.5, mat: this.mats.concrete, windows: true, glassMat: this.mats.glassCold, interior: false });
    this.sign(27, 12, -15.7, 6, 1.5, 'KARST PORT', { sub: 'AUTHORITY // 07', bg: '#101a1e', color: '#8fd8ff', light: 0x78c8ff, ry: 0 });
    // rooftop antenna
    cyl(.04, .06, 5, this.mats.metal, 30, 17.5, -24, this.scene, 6);
    box(.6, .1, .1, this.mats.metal, 30.5, 19, -24, this.scene);

    // control building north
    this.building(0, -35, 15, 8, 5.2, { door: 's', doorW: 2.2, mat: this.mats.concrete, glassMat: this.mats.glassWarm, interiorIntensity: 5 });
    this.sign(0, 4.1, -30.7, 3.6, .8, 'BERTH 04', { bg: '#101a1e', color: '#ffb35e' });

    // containers yard
    const stacks = [
      [4, -6, 0, 0, 0], [4, -6, 0, 1, 2.62], [4, -6, 0, 3, 5.24],
      [-4, -7, Math.PI / 2, 1, 0], [-11, -6, 0, 2, 0], [12, -6, 0, 4, 0],
      [17, -2, Math.PI / 2, 0, 0], [17, 6, Math.PI / 2, 2, 0], [17, 14, Math.PI / 2, 3, 0],
      [-15, 4, 0, 5, 0], [-15, 12, 0, 2, 0], [-22, 16, 0, 1, 0],
      [7, 16, Math.PI / 2, 0, 0], [7, 22, Math.PI / 2, 4, 0], [7, 22, Math.PI / 2, 2, 2.62],
      [-9, 20, 0, 3, 0], [22, 24, Math.PI / 2, 1, 0], [-33, 7, 0, 4, 0],
      [26, 2, 0, 2, 0], [26, 2, 0, 0, 2.62],
      [-25, 26, .3, 5, 0], [12, 31, 0, 3, 0], [-33, 32, Math.PI / 2, 0, 0]
    ];
    for (const [x, z, ry, ci, y] of stacks) this.container(x, z, ry, ci, { y });

    // gantry crane far east (outside)
    this.gantryCrane(48, -8);

    // lighting / fires
    this.fireBarrel(-6, 12);
    this.fireBarrel(20, 20);
    this.streetlight(10, 6, 2.8);
    this.streetlight(-10, 18, -1.2);
    this.streetlight(-21, -1, .4);
    this.streetlight(24, 14, -2.2);
    this.streetlight(0, -24, 0);
    this.fireBarrel(-36, 20);

    // props
    this.barrier(-2, 17, 0);
    this.barrier(9, 8, .2);
    this.barrier(-18, -18, 0);
    this.crate(13, 26, 1.2, .2);
    this.crate(14, 27, .9, -.1);
    this.crate(-20, 28, 1.1, .4);
    this.barrel(-13, 14);
    this.barrel(-12.2, 14.8);
    this.barrel(11, -12, 'blue');
    this.barrel(11.8, -12.3);
    this.barrel(-36, 14);
    this.fence(-38, 8, 16, Math.PI / 2);
    this.fence(36, 34, 16, 0);
    this.fence(-5, 38, 18, 0);
    this.carWreck(-20, 10, .4, 0x3e4a4b, {});
    this.carWreck(22, -10, 1.7, 0x4a4038, {});
    this.carWreck(31, 26, .2, 0x394247, {});
    this.hesco(-24, -24, 0, 4);
    this.hesco(-24, -28, 0, 4);
    this.hesco(12, -20, .2, 4);
    this.rubble(-15, -24, 3, 8);
    this.marketStall(-32, 26, .1, 'clothTeal');
    this.marketStall(30, 34, -.2, 'clothRed');
    this.palm(-34, 38, 6);
    this.palm(34, 38, 6.4, { snow: false });

    // shipping crates / boxes stacked near walls
    for (let i = 0; i < 5; i++) this.crate(-36 + i * 1.2, -34 + (i % 2) * .4, .8, i * .3);

    // water at far east horizon
    const water = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), this.mats.water);
    water.rotation.x = -Math.PI / 2; water.position.set(160, -.4, 0); this.scene.add(water);

    // distant port skyline
    const rand = mulberry32(72);
    for (let i = 0; i < 20; i++) {
      const ang = rand() * TAU, dist = 95 + rand() * 75;
      const w = 8 + rand() * 20, h = 5 + rand() * 22, d = 8 + rand() * 20;
      const b = box(w, h, d, new THREE.MeshBasicMaterial({ color: 0x0b1215 }), Math.cos(ang) * dist, h / 2 - 1, Math.sin(ang) * dist, this.scene);
      b.castShadow = false;
      if (rand() > .55) {
        for (let j = 0; j < 6; j++) {
          if (rand() > .5) box(.6, .35, .1, new THREE.MeshBasicMaterial({ color: 0xffc27a }), Math.cos(ang) * dist - w / 2 + 1 + j * (w - 2) / 5, h * .3 + rand() * h * .5, Math.sin(ang) * dist - d / 2 - .06);
        }
      }
    }

    this.spawns = [
      new THREE.Vector3(-36, 0, -34), new THREE.Vector3(33, 0, -35), new THREE.Vector3(-39, 0, 27),
      new THREE.Vector3(38, 0, 24), new THREE.Vector3(-10, 0, -40), new THREE.Vector3(16, 0, -37),
      new THREE.Vector3(-39, 0, -6), new THREE.Vector3(39, 0, 6), new THREE.Vector3(0, 0, 39),
      new THREE.Vector3(-28, 0, 37), new THREE.Vector3(27, 0, 39)
    ];
    this.nav = [
      new THREE.Vector3(0, 0, 18), new THREE.Vector3(0, 0, 6), new THREE.Vector3(-12, 0, 6),
      new THREE.Vector3(12, 0, 0), new THREE.Vector3(-24, 0, 10), new THREE.Vector3(22, 0, 12),
      new THREE.Vector3(-5, 0, -2), new THREE.Vector3(-18, 0, -18), new THREE.Vector3(18, 0, -18),
      new THREE.Vector3(-8, 0, 26), new THREE.Vector3(13, 0, 26), new THREE.Vector3(25, 0, -28)
    ];
  }

  gantryCrane(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); this.scene.add(g);
    const mat = new THREE.MeshBasicMaterial({ color: 0x1b2326 });
    box(1, 30, 1, mat, -6, 15, 0, g);
    box(1, 30, 1, mat, 6, 15, 0, g);
    box(14, 1.4, 1.2, mat, 0, 30, 0, g);
    box(1, 8, 1, mat, 0, 25, 0, g);
    box(24, 1, 1.2, mat, 0, 28, 12, g);
    box(1, 28, 1, mat, 12, 14, 12, g);
    return g;
  }

  /* ================= MAP: SNOW ================= */
  buildSnow() {
    this.playerStart.set(0, 0, 33); this.playerYaw = 0;

    // snow drifts
    const rand = mulberry32(19);
    for (let i = 0; i < 34; i++) {
      const x = (rand() - .5) * 86, z = (rand() - .5) * 86;
      if (Math.abs(x) < 8 && z > 20) continue;
      const d = mesh(new THREE.SphereGeometry(1 + rand() * 3, 8, 5), this.mats.snowTop, x, -.1, z, this.scene);
      d.scale.set(1.6 + rand(), .28, 1.3 + rand()); d.receiveShadow = true;
    }
    // paths
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xaab3b8, roughness: .9, transparent: true, opacity: .45 });
    const path = new THREE.Mesh(new THREE.PlaneGeometry(9, 80), pathMat);
    path.rotation.x = -Math.PI / 2; path.position.set(0, .02, 0); this.scene.add(path);

    // radar station (main)
    this.building(-7, -13, 22, 15, 6.4, { door: 's', doorW: 3, mat: this.mats.concrete, glassMat: this.mats.glassWarm, interiorIntensity: 12, table: true });
    this.radarDish(-12, 6.6, -16, 1.15);
    this.sign(-7, 4.5, -5.4, 5.2, 1, 'KOLA ARRAY', { sub: 'DEW LINE // 09', bg: '#1a2429', color: '#d8e4ea' });
    box(4, 1.6, 3, this.mats.metal, 1, 7.2, -16, this.scene);
    this.streetlight(-1, -3, 2.8, { light: false });

    // bunkers
    this.building(-28, -22, 13, 10, 4.6, { door: 'e', doorZ: 0, doorW: 2.2, mat: this.mats.concrete, parapet: false, interiorIntensity: 4 });
    this.building(27, -24, 14, 11, 5.2, { door: 'w', doorZ: 0, doorW: 2.4, mat: this.mats.concrete, interiorIntensity: 6 });
    this.building(0, -37, 12, 7, 4.2, { door: 's', doorW: 2, mat: this.mats.concrete, interior: false, glassMat: this.mats.glassWarm });

    // containers and supply
    this.container(-20, 6, Math.PI / 2, 3, { snow: true });
    this.container(-20, 6, Math.PI / 2, 0, { y: 2.62, snow: true });
    this.container(18, 4, 0, 2, { snow: true });
    this.container(24, 12, .2, 1, { snow: true });
    this.container(-33, 12, Math.PI / 2, 4, { snow: true });
    this.container(7, 24, Math.PI / 2, 0, { snow: true });
    this.crate(-24, 12, 1.1, .3, { snow: true });
    this.crate(13, 18, 1, .2, { snow: true });
    this.crate(14.2, 18.5, .8, -.4, { snow: true });
    this.crate(30, 20, 1.2, .1, { snow: true });
    this.barrel(8, 12, 'rust', { snow: true });
    this.barrel(8.8, 12.6, 'blue', { snow: true });
    this.fireBarrel(-15, 18, { snow: true });
    this.fireBarrel(22, -6, { snow: true });

    // watchtower south east
    this.watchtower(23, 22, -.4);
    this.hesco(16, 28, 0, 4, { snow: true });
    this.hesco(-16, 28, 0, 4, { snow: true });
    this.sandbags(-6, 22, .1, 3.4, { snow: true });
    this.sandbags(9, 26, -.2, 3, { snow: true });

    // barriers and wreck
    this.barrier(1, 18, 0, { snow: true });
    this.barrier(-12, 8, .2, { snow: true });
    this.carWreck(-18, 26, .5, 0x4e5a5f, { snow: true });
    this.carWreck(17, -12, 1.9, 0x465156, { snow: true });
    this.ruinedWall(-35, 2, 8, Math.PI / 2, 2.6, { snow: true });
    this.ruinedWall(35, -2, 9, Math.PI / 2, 2.9, { snow: true });
    this.fence(-9, 36, 18, 0);
    this.fence(30, 34, 12, .2);

    // pine forest perimeter
    for (let i = 0; i < 26; i++) {
      const ang = rand() * TAU, dist = 38 + rand() * 18;
      const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
      if (Math.abs(x) < 9 && z > 20) continue;
      this.pine(x, z, 5 + rand() * 4, { snow: true });
    }
    this.pine(-37, 30, 8, { snow: true });
    this.pine(37, 30, 7, { snow: true });

    // distant mountains (already) + treeline silhouettes
    for (let i = 0; i < 40; i++) {
      const ang = rand() * TAU, dist = 55 + rand() * 40;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3 + rand() * 3, 8 + rand() * 10, 6), new THREE.MeshBasicMaterial({ color: 0x53626a }));
      cone.position.set(Math.cos(ang) * dist, 4, Math.sin(ang) * dist);
      this.scene.add(cone);
    }

    this.spawns = [
      new THREE.Vector3(-36, 0, -34), new THREE.Vector3(34, 0, -32), new THREE.Vector3(-39, 0, 22),
      new THREE.Vector3(38, 0, 24), new THREE.Vector3(-14, 0, -38), new THREE.Vector3(15, 0, -38),
      new THREE.Vector3(-38, 0, -8), new THREE.Vector3(38, 0, 4), new THREE.Vector3(0, 0, 38),
      new THREE.Vector3(-25, 0, 35), new THREE.Vector3(26, 0, 36)
    ];
    this.nav = [
      new THREE.Vector3(0, 0, 20), new THREE.Vector3(0, 0, 8), new THREE.Vector3(-10, 0, 12),
      new THREE.Vector3(10, 0, 10), new THREE.Vector3(-20, 0, 18), new THREE.Vector3(20, 0, 16),
      new THREE.Vector3(-4, 0, -2), new THREE.Vector3(-18, 0, -8), new THREE.Vector3(18, 0, -10),
      new THREE.Vector3(-10, 0, -26), new THREE.Vector3(10, 0, -26), new THREE.Vector3(26, 0, 28)
    ];
  }

  /* ================= loop ================= */
  update(dt, camera) {
    if (this.sky) this.sky.material.uniforms.time.value += dt;
    if (this.ambientParticles) {
      const pos = this.ambientParticles.geometry.attributes.position;
      const sp = this.ambientParticles.userData.speeds;
      const snow = this.mapId === 'whiteout';
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + sp[i * 3 + 1] * dt * (snow ? 2.2 : 1);
        if (y < .2) y = 42;
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + sp[i * 3] * dt + Math.sin(this.sky.material.uniforms.time.value + i) * .003);
        pos.setZ(i, pos.getZ(i) + sp[i * 3 + 2] * dt);
        if (pos.getX(i) > 55) pos.setX(i, -55);
        if (pos.getX(i) < -55) pos.setX(i, 55);
        if (pos.getZ(i) > 55) pos.setZ(i, -55);
        if (pos.getZ(i) < -55) pos.setZ(i, 55);
      }
      pos.needsUpdate = true;
    }
    for (const f of this.fires) {
      f.t += dt;
      const flick = .72 + Math.sin(f.t * 17) * .12 + Math.sin(f.t * 7.3) * .1 + Math.random() * .08;
      f.light.intensity = f.base * flick;
      f.flame.scale.set(.9 + flick * .2, .8 + Math.random() * .45, .9 + flick * .2);
      f.flame.rotation.y += dt * .8;
    }
    for (const a of this.animated) {
      if (a.type === 'radar') a.obj.rotation.y += dt * a.speed;
    }
    if (this.pausedFires) {}
  }
}
