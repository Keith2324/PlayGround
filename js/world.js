// IRON VEIL — procedural battlefield construction, lighting, navigation.
import { Batch, addGround } from './gl.js';
import { colorHex, shade, clamp, segmentAABB, dist2, mulberry32 } from './math.js';

const C = (hex, f = 1) => shade('#' + hex.replace('#', ''), f);

function mixC(a, b, t) {
  const A = colorHex(a), B = colorHex(b);
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
}

export const LIGHT_ENVS = {
  day: {
    sunDir: [.42, .83, .28], sunColor: [1.42, 1.25, .93], ambient: [.34, .39, .35],
    groundAmbient: [.20, .19, .16], skyTop: [.18, .40, .61], skyHorizon: [.70, .72, .64],
    fogColor: [.58, .64, .59], fogDensity: .0062, clouds: .55, fogAmount: .10, night: 0, exposure: 1.02,
  },
  dusk: {
    sunDir: [.62, .17, .35], sunColor: [1.85, .77, .36], ambient: [.24, .21, .25],
    groundAmbient: [.12, .10, .08], skyTop: [.055, .09, .19], skyHorizon: [.66, .31, .18],
    fogColor: [.31, .23, .19], fogDensity: .0095, clouds: .42, fogAmount: .15, night: .25, exposure: 1.05,
  },
  night: {
    sunDir: [-.3, .72, -.42], sunColor: [.30, .42, .68], ambient: [.055, .08, .13],
    groundAmbient: [.022, .03, .045], skyTop: [.004, .012, .035], skyHorizon: [.018, .035, .055],
    fogColor: [.022, .036, .048], fogDensity: .012, clouds: .22, fogAmount: .22, night: 1, exposure: 1.16,
  },
  fog: {
    sunDir: [.34, .72, .26], sunColor: [.72, .76, .70], ambient: [.44, .47, .44],
    groundAmbient: [.22, .23, .21], skyTop: [.48, .53, .52], skyHorizon: [.58, .61, .58],
    fogColor: [.55, .59, .56], fogDensity: .032, clouds: .70, fogAmount: .72, night: .06, exposure: .96,
  },
};

export const MAP_INFO = {
  urban: { half: 36, ground: '#4a4b45', road: '#333734', accent: '#7f755d', spawnZ: 29, surface: 'concrete' },
  desert: { half: 44, ground: '#aa9368', road: '#8d7752', accent: '#c2a973', spawnZ: 37, surface: 'sand' },
  pine: { half: 42, ground: '#3e4b36', road: '#5a5540', accent: '#697054', spawnZ: 35, surface: 'wood' },
  shipyard: { half: 40, ground: '#51575a', road: '#363b3d', accent: '#85745a', spawnZ: 33, surface: 'concrete' },
};

export class World {
  constructor(loadout, settings) {
    this.loadout = loadout;
    this.settings = settings;
    this.mapId = loadout.map || 'urban';
    this.info = MAP_INFO[this.mapId] || MAP_INFO.urban;
    this.half = this.info.half;
    this.batch = new Batch();
    this.colliders = [];
    this.coverPoints = [];
    this.spawns = { alpha: [], bravo: [] };
    this.objectives = [
      { id: 'A', x: 0, z: 0, radius: 3.4, owner: null, progress: 0, contested: 0 },
      { id: 'B', x: 0, z: 0, radius: 3.4, owner: null, progress: 0, contested: 0 },
      { id: 'C', x: 0, z: 0, radius: 3.4, owner: null, progress: 0, contested: 0 },
    ];
    this.rng = mulberry32(this.mapId.split('').reduce((a, c) => a + c.charCodeAt(0) * 73, 9271));
    this.build();
    this.buildNav();
  }

  get env() {
    const base = LIGHT_ENVS[this.loadout.lighting] || LIGHT_ENVS.day;
    return {
      ...base,
      sunDir: base.sunDir,
      fogDensity: base.fogDensity * clamp(1.08 - this.settings.drawDistance / 240, .65, 1.25),
      fogAmount: base.fogAmount,
    };
  }

  addCollider(x, z, w, d, h, tag = 'prop', y = 0) {
    this.colliders.push({
      minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2,
      minY: y, maxY: y + h, height: h, tag,
    });
  }

  box(x, y, z, w, h, d, hex, opts = {}) {
    const c = C(hex, opts.tint || 1);
    this.batch.addBox(x, y + h / 2, z, w, h, d, c, opts.yaw || 0, opts.pitch || 0, opts.roll || 0, opts.emissive || 0);
    if (opts.collider !== false && !opts.visualOnly) this.addCollider(x, z, w, d, h, opts.tag || 'prop', y);
    return c;
  }

  vbox(x, y, z, w, h, d, hex, opts = {}) {
    this.box(x, y, z, w, h, d, hex, { ...opts, collider: false, visualOnly: true });
  }

  cylinder(x, y, z, r, h, hex, opts = {}) {
    this.batch.addCylinder(x, y + h / 2, z, r, h, opts.seg || 7, C(hex, opts.tint || 1), opts.emissive || 0, opts.rTop ?? r);
    if (opts.collider !== false) this.addCollider(x, z, r * 2, r * 2, h, opts.tag || 'prop', y);
  }

  build() {
    const map = this.mapId;
    this.ground();
    if (map === 'urban') this.urban();
    else if (map === 'desert') this.desert();
    else if (map === 'pine') this.pine();
    else this.shipyard();
    this.perimeter();
    this.spawnMarkers();
    this.objectiveProps();
    this.buildCover();
  }

  ground() {
    const h = this.half;
    const base = this.info.ground;
    addGround(this.batch, 0, 0, h * 2 + 20, h * 2 + 20, 0, C(base, .8));
    // Individual slabs for scale and tonal variation.
    const tile = this.mapId === 'desert' ? 9 : 7;
    for (let x = -h; x < h; x += tile) {
      for (let z = -h; z < h; z += tile) {
        if (Math.abs(x) > h - 1 || Math.abs(z) > h - 1) continue;
        const n = (Math.sin(x * 3.1 + z * 1.7) + Math.cos(z * 2.2)) * .5;
        const f = .9 + n * .06 + this.rng() * .035;
        this.vbox(x + tile / 2, 0, z + tile / 2, tile - .12, .03, tile - .12, this.shadeHex(base, f), { tint: 1 });
      }
    }
    // Main road / lane
    if (this.mapId === 'desert') {
      this.vbox(0, .035, 0, 10, .02, h * 2 - 4, this.info.road, { tint: 1.02 });
      for (let z = -h + 5; z < h; z += 8) this.vbox(0, .05, z, 7.2, .015, .22, '#d7bd7e', { emissive: .08 });
    } else if (this.mapId === 'pine') {
      this.vbox(0, .04, 0, 8, .02, h * 2 - 3, this.info.road, { tint: .94 });
      for (let i = -h + 6; i < h; i += 11) this.vbox(i, .045, 0, 3.6, .02, h * 2 - 8, '#4c4b3d', { tint: .82 });
    } else if (this.mapId === 'shipyard') {
      this.vbox(0, .04, 0, h * 2 - 2, .025, 9, '#3b4041', { tint: 1 });
      for (let x = -h + 4; x < h; x += 7) this.vbox(x, .06, 0, .18, .02, 9, '#b4a46f', { emissive: .04 });
      this.vbox(-6, .041, -18, 20, .025, 8, '#42494b', { tint: 1.03 });
    } else {
      this.vbox(0, .04, 0, 9, .02, h * 2 - 4, this.info.road, { tint: .97 });
      for (let z = -h + 6; z < h; z += 10) {
        this.vbox(-2.3, .06, z, .15, .02, 4.6, '#a89b72', { emissive: .03 });
        this.vbox(2.3, .06, z, .15, .02, 4.6, '#a89b72', { emissive: .03 });
      }
      this.vbox(-23, .045, 3, 8, .02, h * 2 - 8, this.info.road, { tint: .92 });
      this.vbox(22, .045, -7, 7, .02, h * 2 - 10, this.info.road, { tint: .94 });
    }

    // Scattered ground detail: cracks / patches
    const patches = Math.floor(22 * this.settings.detail) + 6;
    for (let i = 0; i < patches; i++) {
      const x = (this.rng() * 2 - 1) * (h - 4), z = (this.rng() * 2 - 1) * (h - 4);
      const w = .6 + this.rng() * 2.2, d = .15 + this.rng() * .5;
      this.vbox(x, .038, z, w, .012, d, this.shadeHex(this.info.ground, .72 + this.rng() * .2), {});
    }
  }

  shadeHex(hex, f) {
    const c = colorHex(hex); return `#${[c[0]*f,c[1]*f,c[2]*f].map(v=>Math.round(clamp(v,0,1)*255).toString(16).padStart(2,'0')).join('')}`;
  }

  perimeter() {
    const h = this.half;
    const color = this.mapId === 'desert' ? '#8e7853' : this.mapId === 'pine' ? '#4b4d3c' : '#4b504d';
    const wallH = this.mapId === 'desert' ? 3.4 : 4.2;
    const t = .7;
    const gate = 8;
    // Four walls with spawn gates left open.
    this.box(0, 0, -h, h * 2, wallH, t, color, { tag: 'wall' });
    this.box(-h, 0, 0, t, wallH, h * 2, color, { tag: 'wall' });
    this.box(h, 0, 0, t, wallH, h * 2, color, { tag: 'wall' });
    this.box(-h/2 - gate/2, 0, h, h - gate, wallH, t, color, { tag: 'wall' });
    this.box(h/2 + gate/2, 0, h, h - gate, wallH, t, color, { tag: 'wall' });
    // Crenellations
    for (let x = -h + 2; x < h; x += 4) {
      this.vbox(x, wallH, -h, 1.8, .7, 1.1, color, { tint: .9 });
      this.vbox(x, wallH, h, 1.8, .7, 1.1, color, { tint: .9 });
    }
    // Corner buttresses
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this.box(sx * (h - 1), 0, sz * (h - 1), 3, wallH + 1.1, 3, color, { tint: .9, tag: 'wall' });
      this.vbox(sx * (h - 1), wallH + 1.1, sz * (h - 1), 3.8, .25, 3.8, this.shadeHex(color, .8));
    }
    // Barbed fence line in front of walls
    for (let x = -h + 3; x < h; x += 5) {
      if (Math.abs(x) < 5) continue;
      this.vbox(x, 0, -h + 1.1, .08, 1.8, .08, '#353a35');
      this.vbox(x + 2.5, 0, -h + 1.1, 5, .04, .04, '#555c55');
      this.vbox(x + 2.5, 1.1, -h + 1.1, 5, .04, .04, '#555c55');
    }
  }

  spawnMarkers() {
    const z = this.info.spawnZ;
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 2.6;
      this.spawns.alpha.push({ x: a, z, yaw: 0 });
      this.spawns.bravo.push({ x: -a, z: -z, yaw: Math.PI });
    }
    // Painted spawn boxes
    for (const s of [1, -1]) {
      const col = s > 0 ? '#3e7892' : '#913f38';
      this.vbox(0, .042, s * z, 15, .012, 4.4, col, { emissive: .05 });
      for (let i = -2; i <= 2; i++) {
        this.vbox(i * 2.6, .05, s * z, 1.4, .008, 2.6, '#d3d8c9', { emissive: .02 });
      }
    }
  }

  objectiveProps() {
    const h = this.half;
    let pos;
    if (this.mapId === 'urban') pos = [ [-17.5, 8], [0.5, .8], [16.5, 10] ];
    else if (this.mapId === 'desert') pos = [ [-20, 12], [0, 7], [20, 10] ];
    else if (this.mapId === 'pine') pos = [ [-17, -7], [0, 12], [17, 7] ];
    else pos = [ [-18, 8], [0, .5], [18, -7] ];
    pos.forEach(([x, z], i) => {
      this.objectives[i].x = x; this.objectives[i].z = z;
      this.batch.addRing(x, .09, z, 3.2, .16, 32, C('#d4c47d', .8), .35);
      this.batch.addRing(x, .1, z, 2.55, .05, 28, C('#e6d59a', .7), .18);
      // Objective flag pole
      this.vbox(x + 3.7, 0, z + 3.4, .12, 4.5, .12, '#7c8278');
      const flag = i === 0 ? '#c7ceaf' : i === 1 ? '#b9c6b4' : '#cdbf95';
      this.vbox(x + 4.18, 3.8, z + 3.4, 1.0, .65, .04, flag, { emissive: .02 });
      this.vbox(x + 3.7, 3.8, z + 3.4, .04, .65, 1.0, flag, { tint: .88 });
      // Supply crates
      this.crate(x - 2.8, 0, z + 2.2, 1.1, 1.1, 1.1, '#686a56');
      this.crate(x + 2.9, 0, z - 2.5, .95, .9, .95, '#5d6354');
    });
  }

  /* ------------------------------------------------------------------ */
  /* Urban                                                               */
  /* ------------------------------------------------------------------ */
  urban() {
    const d = this.settings.detail;
    const concrete = '#77766c', trim = '#555a54', dark = '#2e3534';
    // Central courtyard apartment blocks.
    this.building(-15, -11, 14, 12, 7.5, '#77746a', 'south', true);
    this.building(15, -13, 12, 12, 9.0, '#6b6a62', 'west', true);
    this.building(17, 13, 12, 11, 6.5, '#7e7869', 'west', true);
    this.building(-17, 15, 13, 11, 7.2, '#6d6c63', 'east', true);
    // Small utility building and central low walls
    this.building(1, -24, 9, 7, 4.2, '#6f7169', 'south', false);
    this.centralPlaza();
    // Market stalls / awnings
    for (let i = 0; i < 3; i++) {
      const x = -7 + i * 6.2, z = 18 + (i % 2) * 3.2;
      this.vbox(x, 0, z, 4.4, 2.5, 3, '#5a4e3e', { tint: .95 });
      this.vbox(x, 2.6, z, 4.8, .16, 3.4, '#8b6b44', { tilt: 0 });
      this.vbox(x, 2.55, z + 1.6, 4.8, .02, .04, '#d1b16c', { emissive: .04 });
      this.vbox(x - 2, 0, z + 1.1, .12, 2.5, .12, '#4a4b43');
      this.vbox(x + 2, 0, z + 1.1, .12, 2.5, .12, '#4a4b43');
      this.crate(x + .4, 0, z - .5, .8, .65, .8, '#7d5e3c');
    }
    // Vehicles
    this.car(-4, 7, 4.5, 1.8, '#435b5b', 0);
    this.car(10, -2, 4.4, 1.85, '#6e6b5c', Math.PI / 2);
    this.car(-24, 2, 4.2, 1.7, '#5f443c', .1);
    // Concrete barriers and dumpsters
    for (let i = 0; i < 6; i++) {
      const x = -9 + i * 3.4, z = 6 + (i % 2) * .7;
      this.box(x, 0, z, 2.6, 1.05, .5, concrete, { tag: 'cover' });
      this.vbox(x, 1.05, z, 2.3, .08, .42, '#8b8c80');
    }
    for (const [x, z, yaw] of [[-7, -2, 0], [20, -3, Math.PI / 2], [-22, 12, 0]]) {
      this.box(x, 0, z, 1.8, 1.25, 1.25, '#435a4a', { yaw, tag: 'cover' });
      this.vbox(x, 1.25, z, 1.7, .1, 1.15, '#354638', { yaw });
    }
    // Barrels, planters, boxes
    for (let i = 0; i < Math.floor(16 * d) + 4; i++) {
      const x = (this.rng() * 2 - 1) * 30, z = (this.rng() * 2 - 1) * 30;
      if (this.nearBuilding(x, z, 1.2)) continue;
      if (this.rng() > .48) this.cylinder(x, 0, z, .36, 1.0, this.rng() > .5 ? '#7a5d3f' : '#4b5c54', { tag: 'cover' });
      else this.crate(x, 0, z, .7 + this.rng() * .5, .7, .7 + this.rng() * .4, '#655e4b');
    }
    // Street lamps
    for (let i = 0; i < 7; i++) {
      const x = -30 + i * 10, z = i % 2 ? 4 : -4;
      this.vbox(x, 0, z, .13, 5.2, .13, '#3e4441');
      this.vbox(x + .55, 5.1, z, 1.2, .08, .08, '#3e4441');
      this.vbox(x + 1.1, 4.86, z, .5, .2, .25, '#c6b77b', { emissive: .7 });
    }
    // Overhead cables between blocks.
    for (let i = 0; i < 5; i++) {
      const y = 6.2 + this.rng() * 1.6;
      this.batch.addBeam([-9, y, -5 + i * 2.2], [8, y - .8, 2 + i * 2], .025, C('#222727'), 0);
    }
    // Rubble piles
    for (let i = 0; i < 8; i++) {
      const x = (this.rng() * 2 - 1) * 28, z = (this.rng() * 2 - 1) * 28;
      for (let j = 0; j < 3; j++) this.vbox(x + this.rng(), .04, z + this.rng(), .25 + this.rng() * .5, .18, .3, '#6b6860');
    }
  }

  centralPlaza() {
    // Low circular planter, statue plinth, sandbags.
    this.cylinder(0, 0, .5, 3.0, .5, '#6f7167', { seg: 16, collider: true, tag: 'lowcover' });
    this.cylinder(0, .5, .5, 2.65, .18, '#44483f', { seg: 16, collider: false });
    this.vbox(0, .65, .5, 1.15, .9, 1.15, '#5e6158');
    this.vbox(0, 1.55, .5, .55, 1.8, .55, '#777a6c');
    this.vbox(0, 3.35, .5, .8, .2, .8, '#4d5049');
    this.sandbagWall(-5, -5, 5, 0);
    this.sandbagWall(5, 4.2, 4.5, Math.PI / 2);
    this.sandbagWall(4, -4, 3.5, Math.PI);
  }

  /* ------------------------------------------------------------------ */
  /* Desert                                                              */
  /* ------------------------------------------------------------------ */
  desert() {
    const d = this.settings.detail;
    const sand = '#b29a6d', wall = '#a58a5b', metal = '#5c5b51';
    // Central bunker with courtyard entrance.
    this.building(0, -10, 13, 9, 4.4, '#9d8459', 'south', true);
    this.building(-19, -18, 9, 7, 3.6, '#a58c60', 'east', false);
    this.building(20, -15, 8, 8, 4.0, '#8f7a52', 'west', false);
    // HQ tent rows
    for (const [x, z, yaw, col] of [[-22, 11, 0, '#91805c'], [-22, 18, 0, '#8a7b58'], [23, 12, Math.PI, '#91835f'], [23, 20, Math.PI, '#887a58']]) {
      this.tent(x, z, 5.5, 7, col, yaw);
    }
    // HESCO barriers
    for (let i = 0; i < 5; i++) {
      this.hesco(-8 + i * 4.2, 11, 3.8, .8, 1.5, i % 2 ? wall : '#b69c6d');
      this.hesco(7 + i * 3.6, -3.5, 3.2, .8, 1.35, i % 2 ? '#a1885c' : wall);
      this.hesco(-12 + i * 3.5, -2, 3.0, .8, 1.4, i % 2 ? wall : '#b69c6d');
    }
    // Watchtowers
    this.watchtower(-31, -28, 7, '#7e6a46');
    this.watchtower(31, 27, 7, '#7e6a46');
    // Vehicles / technicals
    this.technical(-9, 22, 0);
    this.technical(12, 2, Math.PI * .55);
    this.car(25, -3, 4.4, 1.8, '#8b7652', Math.PI / 2);
    // Fuel depot
    for (const [x, z] of [[-26, -7], [-24.3, -7], [-26, -9]]) {
      this.cylinder(x, 0, z, 1.3, 2.4, '#686552', { seg: 12, tag: 'cover' });
      this.cylinder(x, 2.1, z, .15, .5, '#494840', { collider: false });
    }
    // Rocks / low cover
    for (let i = 0; i < Math.floor(22 * d) + 8; i++) {
      const x = (this.rng() * 2 - 1) * 36, z = (this.rng() * 2 - 1) * 36;
      if (this.nearBuilding(x, z, 1.5)) continue;
      const s = .5 + this.rng() * 1.8;
      this.batch.addSphere(x, s * .35, z, s, C(this.rng() > .5 ? '#9e8962' : '#887552', .9), 5, 3);
      this.addCollider(x, z, s * 1.5, s * 1.5, s * .8, 'rock');
    }
    // Crates and ammo pallets
    for (let i = 0; i < 12; i++) {
      const x = (this.rng() * 2 - 1) * 34, z = (this.rng() * 2 - 1) * 34;
      if (this.nearBuilding(x, z, 1.0)) continue;
      this.crate(x, 0, z, .9, .85, .9, '#75654a');
    }
    // Antenna mast
    this.vbox(0, 0, -20, .2, 8, .2, metal);
    this.vbox(0, 8, -20, 2.2, .1, .1, metal);
    this.vbox(0, 6.3, -20, 1.4, .06, .06, metal);
    // Jeeps tracks in sand
    for (let i = 0; i < 40; i++) {
      const x = -30 + i * 1.5;
      this.vbox(x, .036, 24 + Math.sin(i * .4) * 1.2, 1.2, .008, .18, '#8e7751', {});
    }
  }

  tent(x, z, w, d, hex, yaw) {
    const y = 0;
    this.box(x, 0, z, w, 2.3, d, hex, { collider: true, tag: 'cover', yaw: 0 });
    // roof ridge and poles
    this.vbox(x, 2.3, z, w + .5, .1, d + .3, this.shadeHex(hex, .9), {});
    this.vbox(x, 2.4, z, w * .25, .5, d * .55, this.shadeHex(hex, .82), {});
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this.vbox(x + sx * w * .47, 0, z + sz * d * .47, .1, 2.8, .1, '#5d513c');
    }
    this.vbox(x, .1, z + d / 2 + .01, 1.15, 1.9, .02, '#4b4638', { emissive: .01 });
    this.vbox(x - 2.4, .02, z + d / 2 + .12, .85, .8, .6, '#6f6048');
  }

  watchtower(x, z, h, hex) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this.vbox(x + sx * 1.4, 0, z + sz * 1.4, .22, h, .22, hex, {});
      this.vbox(x + sx * .7, h * .5, z + sz * .7, .12, h * .55, .12, hex, {});
    }
    this.vbox(x, h, z, 4.4, .22, 4.4, hex, {});
    this.box(x, h, z, 3.8, 1.8, 3.8, this.shadeHex(hex, .78), { tag: 'cover' });
    this.vbox(x, h + 1.8, z, 4.2, .12, 4.2, this.shadeHex(hex, .65), {});
    this.vbox(x, h + 2.0, z, .12, 2.0, .12, '#4b4b40');
    this.vbox(x, h + 3.5, z, 2.3, .12, .08, '#4b4b40');
  }

  technical(x, z, yaw) {
    this.box(x, 0, z, 4.8, 1.1, 2.0, '#7b7053', { yaw, tag: 'vehicle' });
    this.vbox(x, 1.1, z, 2.0, .85, 1.8, '#5f604d', { yaw });
    this.vbox(x - .9, 1.95, z, .08, .25, 1.2, '#3c3e36', { yaw });
    this.cylinder(x + 1.2, 1.8, z, .08, 1.5, '#292d2a', { collider: false });
    for (const sx of [-1.5, 1.4]) for (const sz of [-.95, .95]) {
      this.batch.addCylinder(x + sx, .42, z + sz, .42, .3, 10, C('#252a27'), 0, .42);
    }
  }

  hesco(x, z, w, d, h, hex) {
    this.box(x, 0, z, w, h, d, hex, { tag: 'cover' });
    for (let i = 1; i < 3; i++) this.vbox(x, h * i / 3, z, w + .03, .05, d + .03, this.shadeHex(hex, .68), {});
    for (let i = -1; i <= 1; i++) this.vbox(x + i * w * .28, 0, z + d / 2 + .02, .04, h, .02, '#6f6048', {});
  }

  /* ------------------------------------------------------------------ */
  /* Pine                                                                */
  /* ------------------------------------------------------------------ */
  pine() {
    const d = this.settings.detail;
    // Cabins
    this.building(-14, 6, 10, 8, 4.2, '#665541', 'south', true);
    this.building(15, -12, 9, 7, 3.8, '#5d503e', 'west', false);
    this.building(-10, -22, 7, 6, 3.2, '#6a5841', 'east', false);
    // Log walls / checkpoint
    for (let i = 0; i < 7; i++) this.logStack(-19 + i * .9, 18, .8, 3.8, '#6c5537');
    for (let i = 0; i < 5; i++) this.logStack(8 + i * 1.0, 16, .9, 2.6, '#715b3c');
    // Fences
    this.fence(-22, -4, 18, 0);
    this.fence(9, -5, 15, Math.PI / 2);
    // Rocks
    for (let i = 0; i < Math.floor(16 * d) + 5; i++) {
      const x = (this.rng() * 2 - 1) * 36, z = (this.rng() * 2 - 1) * 36;
      if (this.nearBuilding(x, z, 2)) continue;
      const s = .6 + this.rng() * 2.4;
      this.batch.addSphere(x, s * .28, z, s, C('#6a6e5c', .86), 5, 3);
      this.addCollider(x, z, s * 1.6, s * 1.5, s * .8, 'rock');
    }
    // Trees
    const count = Math.floor(58 * d) + 12;
    for (let i = 0; i < count; i++) {
      const x = (this.rng() * 2 - 1) * 37, z = (this.rng() * 2 - 1) * 37;
      if (Math.abs(x) < 3 && Math.abs(z) < 9) continue;
      if (this.nearBuilding(x, z, 2.2) || this.nearCollider(x, z, 1.4)) continue;
      this.tree(x, z, .8 + this.rng() * .7);
    }
    // Undergrowth
    for (let i = 0; i < Math.floor(55 * d) + 10; i++) {
      const x = (this.rng() * 2 - 1) * 38, z = (this.rng() * 2 - 1) * 38;
      if (this.nearCollider(x, z, .8)) continue;
      this.batch.addCone(x, .02, z, .45 + this.rng() * .4, .45 + this.rng() * .6, 5, C(this.rng() > .5 ? '#4a5838' : '#5e663e', .9));
    }
    // Broken ridgeline / trench
    for (let i = 0; i < 9; i++) {
      const x = -25 + i * 6, z = -2 + Math.sin(i) * 3;
      this.box(x, 0, z, 4.0, 1.1, 1.4, '#5c6150', { tag: 'cover', yaw: .2 });
      this.vbox(x, 1.1, z, 4.1, .12, 1.5, '#4c5143', {});
    }
    // Wooden lookout
    this.watchtower(22, 20, 5.5, '#6a5639');
    // Campfire ring and crates
    this.batch.addRing(3, .06, 19, 1.15, .18, 16, C('#6e6049'), .05);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      this.vbox(3 + Math.cos(a) * 1.25, .02, 19 + Math.sin(a) * 1.25, .35, .25, .35, '#6f6758');
    }
    for (let i = 0; i < 7; i++) this.crate(-22 + this.rng() * 5, 0, 8 + this.rng() * 4, .8, .75, .8, '#67533a');
  }

  tree(x, z, s) {
    const trunk = '#5a4630';
    this.cylinder(x, 0, z, .72 * s, 1.05 * s, trunk, { seg: 6, tag: 'tree', collider: true });
    this.cylinder(x, 1.0 * s, z, .5 * s, .25 * s, trunk, { seg: 6, collider: false });
    const green = ['#33452f', '#3a4a34', '#2e4130'][Math.floor(this.rng() * 3)];
    this.batch.addCone(x, 1.1 * s, z, 1.8 * s, 2.2 * s, 7, C(green, .9));
    this.batch.addCone(x, 2.6 * s, z, 1.35 * s, 1.9 * s, 7, C(green, 1.04));
    this.batch.addCone(x, 3.75 * s, z, .85 * s, 1.7 * s, 7, C(green, 1.15));
    this.batch.addCone(x, 4.65 * s, z, .42 * s, 1.2 * s, 6, C(green, 1.26));
  }

  logStack(x, z, spacing, h, hex) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 3; i++) {
        this.batch.addCylinder(x + i * spacing * .7, .3 + row * .55, z + row * .06, .24, 3.2, 7, C(hex, .9 + row * .03));
        // Horizonally stacked logs approximated with slender beams.
      }
    }
    this.addCollider(x + spacing * .7, z, spacing * 2, 3.2, h, 'cover');
  }

  fence(x, z, len, yaw) {
    const c = '#5b5543';
    const dx = Math.cos(yaw), dz = Math.sin(yaw);
    for (let i = -len / 2; i <= len / 2; i += 2.2) {
      this.vbox(x + dx * i, 0, z + dz * i, .12, 1.55, .12, c);
    }
    this.vbox(x, 1.3, z, Math.abs(dx) * len + Math.abs(dz) * .1, .06, Math.abs(dz) * len + Math.abs(dx) * .1, c, { yaw });
    this.vbox(x, .7, z, Math.abs(dx) * len + Math.abs(dz) * .1, .06, Math.abs(dz) * len + Math.abs(dx) * .1, c, { yaw });
    this.addCollider(x, z, Math.abs(dx) * len + .3, Math.abs(dz) * len + .3, 1.55, 'fence');
  }

  /* ------------------------------------------------------------------ */
  /* Shipyard                                                            */
  /* ------------------------------------------------------------------ */
  shipyard() {
    const d = this.settings.detail;
    const concrete = '#6c6f6c';
    // Warehouses (open front)
    this.building(-18, 10, 14, 11, 7, '#6c665a', 'east', true);
    this.building(18, -10, 14, 12, 8, '#64665f', 'west', true);
    this.building(0, -27, 11, 7, 5, '#676b66', 'south', false);
    // Container stacks
    const containers = [
      [-5, -17, 6.0, 2.6, 2.5, '#945b3f', 0, 1],
      [1.5, -17, 6.0, 2.6, 2.5, '#466d6b', 0, 2],
      [-7, -20.5, 6.0, 2.6, 2.5, '#737764', 0, 1],
      [8, -21, 6.0, 2.6, 2.5, '#8a5e3d', 0, 3],
      [-11, 0, 2.7, 6.0, 2.5, '#4c6170', Math.PI / 2, 2],
      [10, 5, 6.0, 2.6, 2.5, '#7c5a43', 0, 2],
      [12, 9, 6.0, 2.6, 2.5, '#546d63', 0, 1],
      [-18, -4, 6.0, 2.6, 2.5, '#745842', 0, 1],
      [21, 19, 6.0, 2.6, 2.5, '#5f6f60', 0, 2],
      [-23, 23, 6.0, 2.6, 2.5, '#805f43', 0, 1],
    ];
    for (const [x, z, w, h, dep, col, yaw, stack] of containers) {
      this.container(x, z, w, dep, h, col, yaw);
      if (stack > 1) {
        this.container(x, z, w, dep, h, this.shadeHex(col, .82), yaw, h, false);
        if (stack > 2) this.container(x, z, w, dep, h, this.shadeHex(col, .7), yaw, h * 2, false);
      }
    }
    // Crane
    this.crane(4, -30);
    // Mooring bollards and pipes
    for (let i = 0; i < 13; i++) {
      this.cylinder(-34 + i * 5.6, 0, 28, .28, .8, '#4b4d47', { seg: 8, tag: 'cover' });
      this.vbox(-34 + i * 5.6, .8, 28, .45, .15, .45, '#353a38');
    }
    for (let i = 0; i < 5; i++) {
      this.vbox(-30 + i * 1.8, 1.7, -34, 1.2, .22, .22, '#6f5b3f');
      this.vbox(-30 + i * 1.8, 0, -34, .12, 1.7, .12, '#505049');
    }
    // Cargo flats and forklifts
    for (let i = 0; i < 6; i++) {
      const x = -15 + this.rng() * 30, z = -6 + this.rng() * 22;
      if (this.nearCollider(x, z, 1.4)) continue;
      this.vbox(x, .04, z, 2.4, .16, 2.4, '#5d5745');
      this.crate(x, .15, z, .85, .8, .85, '#705d42');
      this.crate(x + .8, .15, z - .3, .6, .6, .6, '#64553f');
    }
    // Floodlights
    for (const [x, z] of [[-26, -14], [26, 14], [0, 20], [-20, 26]]) {
      this.vbox(x, 0, z, .18, 7, .18, '#454b48');
      this.vbox(x + .9, 6.7, z, 2.0, .12, .12, '#454b48');
      this.vbox(x + 1.8, 6.4, z, .7, .4, .35, '#c4b57d', { emissive: .9 });
    }
    // Railings along catwalk visual
    this.vbox(0, 5.2, -20, 26, .2, 2.2, '#4a4e4a', { collider: false });
    for (let i = -13; i <= 13; i += 2) {
      this.vbox(i, 5.4, -21, .08, 1, .08, '#515550', { collider: false });
      this.vbox(i, 5.4, -19, .08, 1, .08, '#515550', { collider: false });
    }
  }

  container(x, z, w, d, h, hex, yaw = 0, y = 0, collider = true) {
    const c = C(hex, .96);
    this.batch.addBox(x, y + h / 2, z, w, h, d, c, yaw, 0, 0, 0);
    // ribs
    const along = Math.abs(Math.sin(yaw)) > .5 ? w : w;
    for (let i = -along / 2 + .4; i < along / 2; i += .7) {
      const px = x + Math.cos(yaw) * i, pz = z + Math.sin(yaw) * i;
      this.batch.addBox(px, y + h / 2, pz, .06, h - .15, d + .03, c, yaw, 0, 0, 0);
    }
    this.batch.addBox(x, y + h - .08, z, w + .04, .08, d + .04, C(hex, .75), yaw);
    if (collider) {
      const bw = Math.abs(Math.cos(yaw)) * w + Math.abs(Math.sin(yaw)) * d;
      const bd = Math.abs(Math.sin(yaw)) * w + Math.abs(Math.cos(yaw)) * d;
      this.addCollider(x, z, bw, bd, h + y, 'cover', y);
    }
  }

  crane(x, z) {
    const c = '#6b6b5d';
    for (const sx of [-2.5, 2.5]) for (const sz of [-1.5, 1.5]) {
      this.vbox(x + sx, 0, z + sz, .5, 15, .5, c, {});
      for (let i = 1; i < 5; i++) this.vbox(x + sx, i * 2.8, z + sz, .12, 2.8, .12, c, {});
    }
    this.vbox(x, 15, z, 7, .55, 5, c, {});
    this.vbox(x, 15.2, z, 3, 2.4, 3.2, '#555950', {});
    this.batch.addBeam([x, 15.5, z], [x + 12, 12.5, z + 4], .2, C(c, .95), 0);
    this.batch.addBeam([x + 12, 12.5, z + 4], [x + 12, 8, z + 4], .05, C('#3d423e'), 0);
    this.vbox(x + 12, 7.5, z + 4, 1.0, .5, 1.0, '#b7a56c', { emissive: .15 });
  }

  /* ------------------------------------------------------------------ */
  /* General props                                                       */
  /* ------------------------------------------------------------------ */
  building(cx, cz, w, d, h, hex, door = 'south', windows = true) {
    const t = .42;
    const c = C(hex);
    const dark = C('#252d2c');
    const doorW = 2.5;
    const wall = (x, z, ww, dd) => {
      this.box(x, 0, z, ww, h, dd, hex, { tag: 'wall' });
      this.vbox(x, h + .04, z, ww + .18, .22, dd + .18, this.shadeHex(hex, .78), {});
    };
    // front / back
    for (const side of ['north', 'south']) {
      const z = cz + (side === 'south' ? d / 2 : -d / 2);
      if (door === side) {
        const seg = (w - doorW) / 2;
        wall(cx - (doorW / 2 + seg / 2), z, seg, t);
        wall(cx + (doorW / 2 + seg / 2), z, seg, t);
        this.vbox(cx, 2.62, z, doorW, .75, t + .02, this.shadeHex(hex, .92), {});
        this.vbox(cx, 0, z, doorW + .4, .08, .8, '#8a8777', {});
      } else {
        wall(cx, z, w, t);
      }
    }
    // left / right
    for (const side of ['west', 'east']) {
      const x = cx + (side === 'east' ? w / 2 : -w / 2);
      if (door === side) {
        const seg = (d - doorW) / 2;
        wall(x, cz - (doorW / 2 + seg / 2), t, seg);
        wall(x, cz + (doorW / 2 + seg / 2), t, seg);
        this.vbox(x, 2.62, cz, t + .02, .75, doorW, this.shadeHex(hex, .92), {});
      } else {
        wall(x, cz, t, d);
      }
    }
    // roof
    this.vbox(cx, h, cz, w + .5, .3, d + .5, this.shadeHex(hex, .72), {});
    // foundation
    this.vbox(cx, 0, cz, w + .5, .14, d + .5, '#4d514b', { tint: 1 });
    // interior floor
    this.vbox(cx, .05, cz, w - .8, .05, d - .8, '#4d4c43', {});
    // windows
    if (windows) {
      const win = '#263638';
      for (const side of [-1, 1]) {
        this.vbox(cx - w * .26, 1.55, cz + side * (d / 2 + .014), 2.0, 1.15, .04, win, { emissive: .02 });
        this.vbox(cx + w * .26, 1.55, cz + side * (d / 2 + .014), 2.0, 1.15, .04, win, { emissive: .02 });
        this.vbox(cx + side * (w / 2 + .014), 1.55, cz - d * .24, .04, 1.15, 2.0, win, { emissive: .02 });
        this.vbox(cx + side * (w / 2 + .014), 1.55, cz + d * .24, .04, 1.15, 2.0, win, { emissive: .02 });
      }
      for (const side of [-1, 1]) {
        this.vbox(cx, 3.3, cz + side * (d / 2 + .014), w * .62, .75, .04, win, { emissive: .015 });
        this.vbox(cx + side * (w / 2 + .014), 3.3, cz, .04, .75, d * .62, win, { emissive: .015 });
      }
    }
    // roof clutter
    this.vbox(cx + w * .25, h + .3, cz + d * .18, 1.3, .8, 1.0, '#5c5f56', {});
    this.vbox(cx - w * .22, h + .3, cz - d * .14, .8, .55, .8, '#56594f', {});
    this.vbox(cx + w * .28, h + .8, cz + d * .2, .12, 1.4, .12, '#4a4d46', {});
    // interior light strip
    this.vbox(cx, 3.55, cz, w * .5, .06, .1, '#d7c78e', { emissive: .7 });
    // a couple interior crates
    this.crate(cx + w * .22, 0, cz - d * .18, .9, .75, .9, '#6a5b43');
  }

  crate(x, y, z, w, h, d, hex) {
    this.box(x, y, z, w, h, d, hex, { tag: 'cover' });
    const line = this.shadeHex(hex, .7);
    this.vbox(x, y + h * .18, z, w + .02, .045, d + .02, line, {});
    this.vbox(x, y + h * .82, z, w + .02, .045, d + .02, line, {});
    this.vbox(x, y + h / 2, z + d / 2 + .015, w * .9, .07, .01, line, {});
  }

  car(x, z, w, d, hex, yaw) {
    this.box(x, 0, z, w, .68, d, hex, { yaw, tag: 'vehicle' });
    this.vbox(x, .68, z, w * .55, .8, d * .9, this.shadeHex(hex, .84), { yaw });
    this.vbox(x - w * .25, .85, z, w * .34, .5, d * .86, '#25353a', { yaw });
    this.vbox(x + w * .18, .72, z, w * .27, .34, d * .82, '#2b393b', { yaw });
    for (const sx of [-.32, .32]) for (const sz of [-.5, .5]) {
      this.batch.addCylinder(x + sx * w, .34, z + sz * d, .3, .22, 9, C('#1c211f'), 0, .3);
    }
    this.vbox(x - w * .52, .5, z, .12, .18, d * .9, '#9b8a63', { emissive: .1, yaw });
  }

  sandbagWall(x, z, len, yaw) {
    const dx = Math.cos(yaw), dz = Math.sin(yaw);
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      for (let i = -len / 2; i < len / 2; i += .82) {
        const off = (r % 2) * .32;
        this.vbox(x + dx * (i + off), r * .27, z + dz * (i + off), .78, .27, .5, '#877b5a', { yaw, tint: .92 + (i % .3) * .03 });
      }
    }
    this.addCollider(x, z, Math.abs(dx) * len + Math.abs(dz) * .6, Math.abs(dz) * len + Math.abs(dx) * .6, .85, 'cover');
  }

  nearBuilding(x, z, pad) {
    return this.colliders.some(b => b.tag === 'wall' && x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad);
  }
  nearCollider(x, z, pad) {
    return this.colliders.some(b => x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad);
  }

  buildCover() {
    this.coverPoints.length = 0;
    for (const b of this.colliders) {
      if (b.height < .65 || b.height > 2.7) continue;
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
      const candidates = [
        [cx, b.minZ - .9, 0], [cx, b.maxZ + .9, Math.PI],
        [b.minX - .9, cz, Math.PI / 2], [b.maxX + .9, cz, -Math.PI / 2],
      ];
      for (const [x, z, yaw] of candidates) {
        if (Math.abs(x) > this.half - 1 || Math.abs(z) > this.half - 1) continue;
        if (this.colliders.some(o => x > o.minX - .45 && x < o.maxX + .45 && z > o.minZ - .45 && z < o.maxZ + .45 && o.height > .55)) continue;
        this.coverPoints.push({ x, z, yaw, height: b.height, collider: b });
      }
    }
    // Add fallback cover points distributed in lanes.
    for (let i = 0; i < 24; i++) {
      const x = (this.rng() * 2 - 1) * (this.half - 5);
      const z = (this.rng() * 2 - 1) * (this.half - 5);
      if (this.isFree(x, z, .8)) this.coverPoints.push({ x, z, yaw: this.rng() * Math.PI * 2, height: .8, collider: null });
    }
  }

  isFree(x, z, r = .45) {
    return !this.colliders.some(b => x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r);
  }

  /* ------------------------------------------------------------------ */
  /* Navigation                                                          */
  /* ------------------------------------------------------------------ */
  buildNav() {
    this.cell = 2.0;
    this.navMin = -this.half + 1;
    this.navSize = Math.floor((this.half * 2 - 2) / this.cell);
    this.nav = new Uint8Array(this.navSize * this.navSize);
    for (let iz = 0; iz < this.navSize; iz++) {
      for (let ix = 0; ix < this.navSize; ix++) {
        const x = this.navMin + (ix + .5) * this.cell;
        const z = this.navMin + (iz + .5) * this.cell;
        let blocked = false;
        for (const b of this.colliders) {
          if (b.height < .5) continue;
          if (x > b.minX - .6 && x < b.maxX + .6 && z > b.minZ - .6 && z < b.maxZ + .6) { blocked = true; break; }
        }
        this.nav[iz * this.navSize + ix] = blocked ? 1 : 0;
      }
    }
  }

  navIndex(x, z) {
    const ix = Math.floor((x - this.navMin) / this.cell);
    const iz = Math.floor((z - this.navMin) / this.cell);
    return [clamp(ix, 0, this.navSize - 1), clamp(iz, 0, this.navSize - 1)];
  }
  navWorld(ix, iz) {
    return [this.navMin + (ix + .5) * this.cell, this.navMin + (iz + .5) * this.cell];
  }
  navFree(ix, iz) { return ix >= 0 && iz >= 0 && ix < this.navSize && iz < this.navSize && !this.nav[iz * this.navSize + ix]; }

  nearestFree(ix, iz) {
    if (this.navFree(ix, iz)) return [ix, iz];
    for (let r = 1; r < 8; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        if (this.navFree(ix + dx, iz + dz)) return [ix + dx, iz + dz];
      }
    }
    return null;
  }

  findPath(sx, sz, tx, tz, maxNodes = 2400) {
    let [six, siz] = this.navIndex(sx, sz), [tix, tiz] = this.navIndex(tx, tz);
    const s = this.nearestFree(six, siz), t = this.nearestFree(tix, tiz);
    if (!s || !t) return [[tx, tz]];
    const W = this.navSize, total = W * W;
    const open = [{ i: s[1] * W + s[0], g: 0, f: 0 }];
    const came = new Int32Array(total).fill(-1);
    const g = new Float32Array(total).fill(1e9);
    const closed = new Uint8Array(total);
    const startI = s[1] * W + s[0], goalI = t[1] * W + t[0];
    g[startI] = 0;
    const heur = (i) => {
      const x = i % W, z = (i / W) | 0;
      return Math.hypot(x - t[0], z - t[1]);
    };
    open[0].f = heur(startI);
    let visited = 0;
    const dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
    while (open.length && visited < maxNodes) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      const cur = open.splice(bi, 1)[0];
      const ci = cur.i;
      if (ci === goalI) {
        const path = [];
        let p = ci;
        while (p !== -1) { const x = p % W, z = (p / W) | 0; path.push(this.navWorld(x, z)); p = came[p]; }
        path.reverse();
        // smooth line of sight in 2D
        const smooth = [path[0]];
        let anchor = 0;
        for (let i = 2; i < path.length; i++) {
          if (!this.los2D(path[anchor][0], path[anchor][1], path[i][0], path[i][1])) {
            smooth.push(path[i - 1]); anchor = i - 1;
          }
        }
        smooth.push(path[path.length - 1]);
        return smooth.slice(1);
      }
      if (closed[ci]) continue;
      closed[ci] = 1;
      visited++;
      const cx = ci % W, cz = (ci / W) | 0;
      for (const [dx, dz, cost] of dirs) {
        const nx = cx + dx, nz = cz + dz;
        if (!this.navFree(nx, nz)) continue;
        if (dx && dz && (!this.navFree(cx + dx, cz) || !this.navFree(cx, cz + dz))) continue;
        const ni = nz * W + nx;
        const ng = cur.g + cost;
        if (ng < g[ni]) {
          g[ni] = ng; came[ni] = ci;
          open.push({ i: ni, g: ng, f: ng + heur(ni) });
        }
      }
    }
    return [[tx, tz]];
  }

  los2D(ax, az, bx, bz) {
    // March samples against blockers for a cheap nav smoothing check.
    const d = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(d / 1.3);
    for (let i = 1; i < steps; i++) {
      const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (!this.isFree(x, z, .5)) return false;
    }
    return true;
  }

  hasLOS(ax, ay, az, bx, by, bz) {
    for (const b of this.colliders) {
      if (b.height < .55) continue;
      if (segmentAABB(ax, ay, az, bx, by, bz, b) >= 0) return false;
    }
    return true;
  }

  rayWorld(ax, ay, az, bx, by, bz) {
    let best = 1, hit = null;
    for (const b of this.colliders) {
      const t = segmentAABB(ax, ay, az, bx, by, bz, b);
      if (t >= 0 && t < best) { best = t; hit = b; }
    }
    return hit ? { t: best, collider: hit } : null;
  }

  bestCover(x, z, threatX, threatZ, maxDist = 22) {
    let best = null, bestScore = -1e9;
    for (const c of this.coverPoints) {
      const d2 = dist2(x, z, c.x, c.z);
      if (d2 > maxDist * maxDist) continue;
      // Prefer cover near us that blocks the threat and is not too close to the threat.
      const blocks = !this.hasLOS(c.x, .95, c.z, threatX, 1.4, threatZ);
      const dt = Math.sqrt(dist2(threatX, threatZ, c.x, c.z));
      const score = (blocks ? 18 : 0) - Math.sqrt(d2) * .45 + Math.min(dt, 25) * .35;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  resolveMovement(x, z, oldX, oldZ, radius = .38) {
    let nx = x, nz = z;
    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.colliders) {
        if (b.height < .28) continue;
        if (nx > b.minX - radius && nx < b.maxX + radius && nz > b.minZ - radius && nz < b.maxZ + radius) {
          const cx = clamp(nx, b.minX, b.maxX), cz = clamp(nz, b.minZ, b.maxZ);
          const dx = nx - cx, dz = nz - cz;
          const d = Math.hypot(dx, dz);
          if (d > .0001) {
            const push = radius - d;
            nx += dx / d * push; nz += dz / d * push;
          } else {
            const l = nx - b.minX, r = b.maxX - nx, t = nz - b.minZ, bo = b.maxZ - nz;
            const m = Math.min(l, r, t, bo);
            if (m === l) nx = b.minX - radius;
            else if (m === r) nx = b.maxX + radius;
            else if (m === t) nz = b.minZ - radius;
            else nz = b.maxZ + radius;
          }
        }
      }
    }
    return [nx, nz];
  }

  segmentBlocked(ax, az, bx, bz, radius = .4) {
    const d = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(d / 1.0));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!this.isFree(ax + (bx - ax) * t, az + (bz - az) * t, radius)) return true;
    }
    return false;
  }
}

/* Studio environment for the loadout operator preview. */
export function buildStudio() {
  const batch = new Batch();
  batch.addCylinder(0, -.4, 0, 6.0, .8, 32, C('#252b28'), 0, 6.0);
  batch.addRing(0, .04, 0, 3.1, .08, 48, C('#c9ff3f', .6), .8);
  batch.addRing(0, .05, 0, 2.75, .025, 40, C('#c9ff3f', .55), .45);
  batch.addBox(0, -.08, 0, 12, .1, 12, C('#101613'), 0);
  // angular hangar walls
  batch.addBox(0, 2.8, -7, 16, 5.8, .3, C('#151d19'), 0);
  batch.addBox(-7, 2.8, 0, .3, 5.8, 13, C('#151d19'), 0);
  batch.addBox(7, 2.8, 0, .3, 5.8, 13, C('#111814'), 0);
  for (let i = -3; i <= 3; i++) {
    batch.addBox(i * 2.1, 2.8, -6.8, .07, 5.8, .03, C('#2c3930'), 0, 0, 0, .07);
  }
  batch.addBox(-4.5, .35, -2.8, 1.3, .7, 1.3, C('#303932'), 0);
  batch.addBox(4.3, .35, -2.5, 1.1, .7, 1.1, C('#303932'), 0);
  batch.addBox(-4.2, 1.05, -2.8, .8, .7, .8, C('#39443b'), .2);
  return batch;
}
