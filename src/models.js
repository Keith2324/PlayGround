import * as THREE from 'three';
import { WEAPONS, ATTACHMENTS, findOpItem, DEFAULT_OPERATOR } from './data.js';
import { camoTexture, box, cyl, mesh } from './util.js';

const attach = (equipped, cat) => {
  const id = equipped && equipped[cat];
  return id ? ATTACHMENTS.find(a => a.id === id) : null;
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* =========================================================
   WEAPON MODEL
   ========================================================= */
export function buildWeapon(weaponId, equipped = {}, opts = {}) {
  const w = WEAPONS[weaponId] || WEAPONS.m4a1;
  const model = w.model;
  const camoA = attach(equipped, 'camo');
  const camo = camoA ? camoA.camo : opts.camo || 'black';
  const camoTex = camoTexture(camo, 256, 2.5);
  const gold = camo === 'gold';

  const group = new THREE.Group();
  group.name = 'weapon-' + weaponId;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: gold ? 0xf2d27a : 0xc9c8bc, map: camoTex,
    roughness: gold ? .28 : .62, metalness: gold ? .82 : .18
  });
  const polyMat = new THREE.MeshStandardMaterial({ color: 0x1d1f1b, roughness: .82, metalness: .06 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x2c2f2a, roughness: .34, metalness: .82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x141613, roughness: .5, metalness: .5 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x3a3d33, roughness: .7, metalness: .25 });
  const glowMat = new THREE.MeshBasicMaterial({ color: opts.reticleColor || 0xff3524 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x5f93a0, roughness: .06, metalness: .3, transparent: true, opacity: .28 });
  const glassGlow = new THREE.MeshBasicMaterial({ color: 0x234f4a, transparent: true, opacity: .5 });

  const add = (geo, mat, x, y, z, parent = group) => mesh(geo, mat, x, y, z, parent);
  const bx = (w2, h, d, mat, x, y, z, parent = group) => add(new THREE.BoxGeometry(w2, h, d), mat, x, y, z, parent);
  const cy = (r, h, mat, x, y, z, parent = group, seg = 10) => add(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y, z, parent);
  const rz = (r, h, mat, x, y, z, parent = group, seg = 10) => {
    const m = cy(r, h, mat, x, y, z, parent, seg); m.rotation.x = Math.PI / 2; return m;
  };

  const len = model.len;
  const isSniper = weaponId === 'hdr';
  const receiverY = 0;

  /* ---- receiver ---- */
  bx(len, .085, .075, bodyMat, 0, .005, 0);
  bx(len * .92, .042, .082, metalMat, 0, .062, 0);
  bx(len * .6, .052, .068, polyMat, 0, -.052, .012);
  // ejection port / bolt
  bx(.075, .032, .012, darkMat, -.022, .025, .0);
  bx(.05, .012, .06, metalMat, .028, .048, .09);
  // selector
  bx(.018, .018, .014, darkMat, -.002, -.005, .048);
  // trigger guard
  bx(.052, .008, .008, polyMat, .004, -.09, .02);
  bx(.008, .028, .008, polyMat, -.022, -.075, .02);
  bx(.008, .028, .008, polyMat, .028, -.075, .02);
  bx(.011, .03, .009, metalMat, .004, -.078, .018);
  // charging handle
  bx(.06, .012, .02, darkMat, -.008, .052, .15);
  // sling loops
  bx(.016, .03, .012, metalMat, -.044, -.01, .12);

  /* ---- barrel + handguard ---- */
  const barrelExt = { short: -.055, mid: 0, long: .085, heavy: .10, precision: .16 }[attach(equipped, 'barrel')?.visual] || 0;
  const barreL = model.barrel + barrelExt;
  const hgLen = model.barrel * .88 + barrelExt * .8;
  const hgWidth = isSniper ? .082 : .072;
  bx(hgLen, hgWidth, .076, bodyMat, 0, .008, -len / 2 - hgLen / 2);
  // rail
  bx(hgLen * .96, .014, .05, metalMat, 0, .058, -len / 2 - hgLen / 2);
  for (let i = 0; i < 7; i++) bx(.014, .012, .054, darkMat, 0, .067, -len / 2 - .04 - i * (hgLen / 8));
  // vents
  for (let i = 0; i < 5; i++) {
    bx(.026, .016, .012, darkMat, .036, .014, -len / 2 - .06 - i * (hgLen / 6));
    bx(.026, .016, .012, darkMat, -.036, .014, -len / 2 - .06 - i * (hgLen / 6));
  }
  const barrelZ = -len / 2 - hgLen - barreL * .42;
  rz(.011, barreL, metalMat, 0, .014, barrelZ);
  // gas block
  bx(.034, .036, .03, metalMat, 0, .03, -len / 2 - hgLen - .015);
  // muzzle device
  const muzzleVis = attach(equipped, 'muzzle')?.visual;
  let muzzleZ = -len / 2 - hgLen - barreL * .84;
  let muzzleLen = .05;
  if (muzzleVis) {
    if (muzzleVis === 'suppressor') { muzzleLen = .16; cy(.021, muzzleLen, darkMat, 0, .014, muzzleZ - .045); rx(.022, .158, darkMat, 0, .014, muzzleZ - .045); }
    else if (muzzleVis === 'suppressor-long') { muzzleLen = .24; cy(.024, muzzleLen, darkMat, 0, .014, muzzleZ - .09); rx(.025, .238, darkMat, 0, .014, muzzleZ - .09); }
    else if (muzzleVis === 'compensator') { muzzleLen = .07; cy(.02, muzzleLen, metalMat, 0, .014, muzzleZ - .02); bx(.03, .01, .052, darkMat, 0, .036, muzzleZ - .02); bx(.03, .01, .052, darkMat, 0, -.008, muzzleZ - .02); }
    else if (muzzleVis === 'brake') { muzzleLen = .08; bx(.044, .034, .07, metalMat, 0, .014, muzzleZ - .025); for (let i = 0; i < 3; i++) bx(.048, .008, .008, darkMat, 0, .014 + i * .011 - .011, muzzleZ - .01 - i * .014); }
    else if (muzzleVis === 'flashhider') { muzzleLen = .07; cy(.016, .06, metalMat, 0, .014, muzzleZ - .018); for (let i = 0; i < 4; i++) { const t = bx(.008, .018, .04, metalMat, 0, .014, muzzleZ - .025); t.rotation.z = i * Math.PI / 2; } }
    else if (muzzleVis === 'breacher') { muzzleLen = .06; cy(.028, .06, metalMat, 0, .014, muzzleZ - .02, group, 8); bx(.05, .01, .05, darkMat, 0, .014, muzzleZ - .02); }
  } else {
    cy(.016, .05, metalMat, 0, .014, muzzleZ - .01);
    cy(.010, .02, darkMat, 0, .014, muzzleZ - .02);
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, .014, muzzleZ - muzzleLen - .04);
  group.add(muzzle);

  /* helper for crossed cylinders */
  function rx(r, h, mat, x, y, z, parent = group) {
    const m = add(new THREE.CylinderGeometry(r, r, h, 10), mat, x, y, z, parent);
    m.rotation.z = Math.PI / 2; return m;
  }

  /* ---- iron sights ---- */
  bx(.016, .022, .018, darkMat, 0, .09, -len / 2 - .02);
  bx(.006, .03, .012, metalMat, 0, .112, -len / 2 - .02);
  bx(.032, .016, .02, darkMat, 0, .085, len / 2 - .06);
  bx(.02, .008, .03, darkMat, 0, .094, len / 2 - .06);
  for (let i = 0; i < 4; i++) bx(.004, .006, .012, metalMat, -.012 + i * .008, .098, len / 2 - .06);

  /* ---- stock ---- */
  const stockVis = attach(equipped, 'stock')?.visual || model.stock;
  const stockRoot = new THREE.Group();
  stockRoot.position.set(0, .015, len / 2);
  group.add(stockRoot);
  if (stockVis === 'tactical') {
    bx(.05, .036, .055, metalMat, 0, .005, .025, stockRoot);
    bx(.026, .028, .14, metalMat, 0, .002, .12, stockRoot);
    bx(.062, .086, .16, bodyMat, 0, -.005, .25, stockRoot);
    bx(.07, .095, .022, polyMat, 0, -.008, .335, stockRoot);
    bx(.052, .025, .09, polyMat, 0, -.045, .22, stockRoot);
  } else if (stockVis === 'fixed') {
    bx(.06, .078, .24, bodyMat, 0, -.008, .12, stockRoot);
    bx(.067, .095, .022, darkMat, 0, -.012, .245, stockRoot);
    bx(.05, .04, .1, polyMat, 0, -.055, .1, stockRoot);
  } else if (stockVis === 'skeleton') {
    bx(.04, .02, .03, metalMat, 0, .01, .015, stockRoot);
    bx(.022, .012, .19, metalMat, 0, .025, .11, stockRoot);
    bx(.022, .012, .19, metalMat, 0, -.03, .11, stockRoot);
    bx(.048, .085, .028, polyMat, 0, 0, .215, stockRoot);
  } else if (stockVis === 'grenadier') {
    bx(.06, .09, .22, bodyMat, 0, 0, .11, stockRoot);
    bx(.08, .12, .035, polyMat, 0, -.01, .23, stockRoot);
    // cheek riser
    bx(.052, .032, .12, polyMat, 0, .065, .15, stockRoot);
    bx(.04, .04, .07, metalMat, 0, -.065, .16, stockRoot);
  } else if (stockVis === 'sniper') {
    bx(.055, .085, .25, bodyMat, 0, 0, .12, stockRoot);
    bx(.06, .125, .03, polyMat, 0, -.01, .255, stockRoot);
    bx(.052, .038, .12, darkMat, 0, .078, .14, stockRoot);
    bx(.02, .06, .03, metalMat, 0, -.075, .21, stockRoot);
    bx(.01, .11, .012, metalMat, 0, -.12, .21, stockRoot);
  } else {
    bx(.04, .04, .06, metalMat, 0, 0, .02, stockRoot);
  }

  /* ---- grip ---- */
  const gripA = bx(.048, .115, .062, polyMat, 0, -.086, .055);
  gripA.rotation.x = .22;
  bx(.052, .03, .068, accentMat, 0, -.138, .075);
  for (let i = 0; i < 3; i++) bx(.05, .006, .05, darkMat, 0, -.07 - i * .022, .058 + i * .012);
  // rear grip attachments add tape
  const gripVis = attach(equipped, 'grip')?.visual;
  if (gripVis) {
    const gm = gripVis === 'rubberized' ? accentMat : darkMat;
    bx(.056, .07, .052, gm, 0, -.095, .052).rotation.x = .22;
  }

  /* ---- magazine ---- */
  const magA = attach(equipped, 'magazine');
  const magVis = magA?.visual || model.mag;
  const magRoot = new THREE.Group();
  magRoot.position.set(0, -.06, -.055);
  group.add(magRoot);
  if (magVis === 'drum') {
    const d = cy(.085, .055, metalMat, 0, -.085, 0, magRoot, 18);
    d.rotation.x = Math.PI / 2; d.rotation.z = Math.PI / 2;
    bx(.07, .07, .06, darkMat, 0, -.02, 0, magRoot);
  } else if (magVis === 'box' || magVis === 'light') {
    bx(.06, .14, .075, metalMat, 0, -.075, 0, magRoot);
    bx(.065, .02, .08, darkMat, 0, -.148, 0, magRoot);
  } else {
    const big = magVis === 'extended' ? 1.45 : 1;
    const curve = magVis === 'banana' || magVis === 'extended' ? .12 : .04;
    for (let i = 0; i < 3; i++) {
      const seg = bx(.055, .062 * big, .068, metalMat, 0, -.038 - i * .058 * big, i * curve * .35, magRoot);
      seg.rotation.x = i * curve * .45;
    }
    bx(.06, .018, .075, darkMat, 0, -.038 - 3 * .058 * big, 1.1 * curve, magRoot);
    if (magVis === 'fast') {
      bx(.075, .03, .08, accentMat, 0, -.02, 0, magRoot);
      bx(.012, .09, .02, darkMat, 0, -.08, .03, magRoot);
    }
  }

  /* ---- underbarrel ---- */
  const under = attach(equipped, 'underbarrel');
  const ux = -len / 2 - hgLen * .55;
  if (under) {
    const v = under.visual;
    if (v === 'vertical') {
      bx(.032, .115, .04, polyMat, 0, -.075, ux);
      bx(.044, .018, .052, darkMat, 0, -.135, ux);
      for (let i = 0; i < 3; i++) bx(.037, .008, .043, accentMat, 0, -.055 - i * .022, ux);
    } else if (v === 'angled') {
      const a = bx(.05, .095, .055, polyMat, 0, -.06, ux + .025); a.rotation.x = -.5;
    } else if (v === 'bipod') {
      bx(.03, .04, .05, metalMat, 0, -.05, ux);
      const l1 = bx(.012, .16, .012, metalMat, -.045, -.13, ux + .03); l1.rotation.z = .28;
      const l2 = bx(.012, .16, .012, metalMat, .045, -.13, ux + .03); l2.rotation.z = -.28;
      bx(.016, .016, .04, darkMat, -.08, -.21, ux + .03);
      bx(.016, .016, .04, darkMat, .08, -.21, ux + .03);
    } else if (v === 'rubber') {
      bx(.078, .04, hgLen * .45, polyMat, 0, -.035, -len / 2 - hgLen * .42);
      for (let i = 0; i < 5; i++) bx(.08, .008, .012, darkMat, 0, -.035, -len / 2 - hgLen * .25 - i * .035);
    } else if (v === 'launcher') {
      const tube = cy(.032, .26, darkMat, -.008, -.085, ux - .02, group, 12);
      tube.rotation.x = Math.PI / 2;
      bx(.055, .08, .055, polyMat, -.008, -.045, ux + .10);
      bx(.02, .032, .03, metalMat, .02, -.055, ux + .02);
    }
  }

  /* ---- laser / light ---- */
  const laser = attach(equipped, 'laser');
  if (laser) {
    const lx = .044;
    const lz = -len / 2 - hgLen * .22;
    bx(.03, .026, .06, darkMat, lx, .008, lz);
    const vis = laser.visual;
    if (vis === 'laser' || vis === 'laser-ir' || vis === 'combo') {
      const lens = cy(.008, .006, glowMat, lx + .012, .008, lz - .03, group, 8);
      lens.rotation.x = Math.PI / 2;
    }
    if (vis === 'light' || vis === 'combo') {
      cy(.014, .03, metalMat, lx, .008, lz - .035);
      const lens = cy(.0125, .008, glassGlow, lx, .008, lz - .05, group, 12);
      lens.rotation.x = Math.PI / 2;
    }
  }

  /* ---- optic ---- */
  const opticA = attach(equipped, 'optic');
  const optic = new THREE.Group();
  optic.position.set(0, .082, -.02);
  group.add(optic);
  const ov = opticA?.visual;
  let scoped = false;
  let sightHeight = .085;
  if (ov === 'reflex') {
    bx(.06, .025, .075, darkMat, 0, .005, 0, optic);
    bx(.062, .045, .014, darkMat, 0, .04, -.028, optic);
    bx(.062, .012, .05, darkMat, 0, .068, 0, optic);
    bx(.056, .042, .008, glassMat, 0, .04, -.021, optic);
    const dot = add(new THREE.SphereGeometry(.0035, 6, 6), glowMat, 0, .04, -.019, optic);
    sightHeight = .115;
  } else if (ov === 'holo') {
    bx(.075, .035, .09, darkMat, 0, .008, 0, optic);
    bx(.07, .055, .012, darkMat, 0, .045, -.04, optic);
    bx(.062, .04, .01, glassMat, 0, .045, -.034, optic);
    bx(.05, .008, .014, glowMat, 0, .045, -.029, optic);
    sightHeight = .125;
  } else if (ov === 'acog') {
    bx(.06, .03, .07, darkMat, 0, .008, 0, optic);
    const t = cy(.027, .16, darkMat, 0, .05, 0, optic, 14); t.rotation.x = Math.PI / 2;
    cy(.038, .035, darkMat, 0, .05, -.09, optic, 14).rotation.x = Math.PI / 2;
    cy(.036, .012, glassGlow, 0, .05, -.11, optic, 14).rotation.x = Math.PI / 2;
    cy(.028, .04, darkMat, 0, .05, .09, optic, 14).rotation.x = Math.PI / 2;
    // chevron
    const ch = new THREE.Mesh(new THREE.ConeGeometry(.006, .014, 3), glowMat);
    ch.position.set(0, .058, -.105); ch.rotation.x = Math.PI / 2; optic.add(ch);
    sightHeight = .135; scoped = true;
  } else if (ov === 'thermal') {
    bx(.085, .06, .11, darkMat, 0, .028, 0, optic);
    cy(.03, .06, darkMat, 0, .05, -.065, optic, 12).rotation.x = Math.PI / 2;
    const screen = bx(.058, .042, .006, new THREE.MeshBasicMaterial({ color: 0x1c3a2e }), 0, .048, .057, optic);
    bx(.04, .02, .007, glowMat, 0, .045, .061, optic);
    sightHeight = .15; scoped = true;
  } else if (ov === 'sniper') {
    bx(.05, .03, .09, darkMat, 0, .01, 0, optic);
    const t = cy(.034, .24, darkMat, 0, .06, 0, optic, 16); t.rotation.x = Math.PI / 2;
    cy(.05, .055, darkMat, 0, .06, -.135, optic, 16).rotation.x = Math.PI / 2;
    cy(.048, .018, glassGlow, 0, .06, -.162, optic, 16).rotation.x = Math.PI / 2;
    cy(.038, .05, darkMat, 0, .06, .13, optic, 16).rotation.x = Math.PI / 2;
    bx(.01, .06, .04, metalMat, 0, .035, -.04, optic);
    bx(.01, .06, .04, metalMat, 0, .035, .06, optic);
    sightHeight = .16; scoped = true;
  } else if (ov === 'canted') {
    const cg = new THREE.Group(); cg.position.set(.05, .015, .05); cg.rotation.z = -.45; optic.add(cg);
    bx(.03, .04, .05, darkMat, 0, .02, 0, cg);
    bx(.028, .032, .006, glassMat, 0, .035, -.026, cg);
    add(new THREE.SphereGeometry(.003, 6, 6), glowMat, 0, .035, -.022, cg);
  }
  // mounting rail under optic
  if (ov) bx(.04, .014, .06, metalMat, 0, -.008, 0, optic);

  /* ---- hands (view model only) ---- */
  if (opts.arms) {
    const sleeve = opts.sleeve || [0x6d6248, 0x4a4235];
    const glove = opts.glove || 0x3a352a;
    const sleeveMat = new THREE.MeshStandardMaterial({ color: sleeve[0], roughness: .95, metalness: 0 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: glove, roughness: .9, metalness: 0 });
    const foreEnd = -len / 2 - hgLen * .38;
    // support hand under the handguard
    const lh = bx(.082, .068, .115, gloveMat, 0, -.038, foreEnd); lh.rotation.x = -.08;
    const lc = bx(.09, .11, .1, sleeveMat, -.01, -.13, foreEnd + .17); lc.rotation.x = -.42;
    // trigger hand wrapped around the grip
    const rh = bx(.078, .105, .095, gloveMat, .002, -.112, .06); rh.rotation.x = .2;
    const rc = bx(.095, .15, .1, sleeveMat, .04, -.245, .155); rc.rotation.x = -.62;
  }

  group.userData.muzzle = muzzle;
  group.userData.sightHeight = sightHeight;
  group.userData.scoped = scoped;
  group.userData.optic = ov;
  group.userData.muzzleFlashScale = isSniper ? 1.35 : 1;
  group.userData.length = len + hgLen + barreL;
  return group;
}

/* =========================================================
   OPERATOR MODEL
   ========================================================= */
function camoFor(id) {
  const it = findOpItem(id);
  return { colors: it?.colors || ['#6d6248', '#4a4235', '#8a7b59', '#2d2a21'], pattern: it?.model?.camo || 'desert' };
}
const colorMat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: .88, metalness: .04, ...extra });

export function buildOperator(op = DEFAULT_OPERATOR, weaponId = 'm4a1', equipped = {}, opts = {}) {
  const root = new THREE.Group();
  const camo = camoFor(op.camo);
  const skin = new THREE.MeshStandardMaterial({ color: 0x9b7656, roughness: .9 });
  const uniformA = colorMat(camo.colors[0]);
  const uniformB = colorMat(camo.colors[1]);
  const pants = colorMat(camo.colors[2]);
  const dark = colorMat('#23251f');
  const strap = colorMat('#31332a');
  const vestItem = findOpItem(op.vest);
  const vestMat = colorMat(vestItem?.colors[0] || '#4a4838');
  const vestMat2 = colorMat(vestItem?.colors[1] || '#333126');
  const gloveItem = findOpItem(op.gloves);
  const gloveMat = colorMat(gloveItem?.colors[0] || '#4b4636');
  const bootMat = colorMat('#25241f', { roughness: .95 });
  const metalMat = colorMat('#2c2f2a', { metalness: .6, roughness: .4 });

  const parts = {};
  const add = (geo, mat, x, y, z, parent = root) => mesh(geo, mat, x, y, z, parent);
  const bx = (w, h, d, mat, x, y, z, parent = root) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);

  // legs
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-.095, .92, 0); legR.position.set(.095, .92, 0);
  root.add(legL, legR);
  [[legL, -.0], [legR, 0]].forEach(([g]) => {
    bx(.15, .38, .16, pants, 0, -.19, 0, g);
    bx(.13, .35, .14, uniformB, 0, -.54, .01, g);
    // knee pad
    bx(.13, .11, .05, dark, 0, -.5, -.075, g);
    // boot
    bx(.14, .12, .26, bootMat, 0, -.78, .04, g);
    bx(.145, .05, .27, colorMat('#161713'), 0, -.835, .045, g);
  });
  parts.legL = legL; parts.legR = legR;

  // hips
  bx(.32, .15, .21, uniformB, 0, .98, 0);
  bx(.35, .06, .235, strap, 0, 1.02, 0);

  // torso
  const torso = new THREE.Group();
  torso.position.set(0, 1.0, 0);
  root.add(torso);
  parts.torso = torso;
  bx(.36, .44, .22, uniformA, 0, .23, 0, torso);
  bx(.38, .2, .235, uniformB, 0, .41, 0, torso);
  bx(.14, .07, .14, colorMat('#8a6f52'), 0, .47, 0, torso);

  // vest
  const vstyle = vestItem?.model?.style || 'carrier';
  bx(.4, .35, .27, vestMat, 0, .24, -.005, torso);
  bx(.42, .1, .285, vestMat2, 0, .4, 0, torso);
  // mag pouches
  for (let i = 0; i < 3; i++) {
    bx(.085, .13, .055, vestMat2, -.12 + i * .12, .19, -.16, torso);
    bx(.075, .02, .06, dark, -.12 + i * .12, .245, -.162, torso);
  }
  bx(.19, .12, .045, colorMat('#3d3b2e'), .1, .34, -.15, torso);
  bx(.085, .085, .04, dark, -.09, .35, -.148, torso);
  if (vstyle === 'heavy') {
    bx(.13, .13, .06, vestMat2, -.25, .29, 0, torso);
    bx(.13, .13, .06, vestMat2, .25, .29, 0, torso);
    bx(.13, .3, .14, vestMat2, -.2, .1, .09, torso);
  }
  if (vstyle === 'assault') {
    bx(.07, .12, .05, metalMat, .16, .42, -.12, torso);
    bx(.012, .1, .012, dark, .17, .50, -.12, torso);
    bx(.1, .04, .045, dark, -.14, .09, -.15, torso);
  }
  if (vstyle === 'recon') {
    bx(.05, .13, .04, dark, -.17, .18, -.14, torso);
    bx(.3, .03, .03, strap, 0, .32, -.16, torso);
  }
  if (vstyle === 'chest') {
    // slimmer
    torso.children.forEach(c => { if (c.geometry?.parameters?.width === .4) c.scale.set(.86, .75, .8); });
  }
  // radio / antenna
  if (vstyle !== 'chest') {
    bx(.06, .13, .05, dark, .19, .31, .13, torso);
    bx(.012, .2, .012, metalMat, .22, .45, .13, torso);
  }

  // shoulders / arms
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-.235, 1.42, 0);
  armR.position.set(.235, 1.42, 0);
  root.add(armL, armR);
  bx(.115, .27, .14, uniformA, 0, -.13, 0, armL);
  bx(.1, .26, .11, uniformB, 0, -.35, -.02, armL);
  bx(.095, .1, .12, gloveMat, 0, -.48, -.04, armL);
  bx(.12, .27, .14, uniformA, 0, -.13, 0, armR);
  bx(.105, .26, .115, uniformB, 0, -.34, -.03, armR);
  bx(.095, .1, .12, gloveMat, 0, -.47, -.06, armR);
  add(new THREE.SphereGeometry(.075, 8, 6), uniformA, 0, -.01, 0, armL);
  add(new THREE.SphereGeometry(.075, 8, 6), uniformA, 0, -.01, 0, armR);
  parts.armL = armL; parts.armR = armR;

  // head + face
  const head = new THREE.Group();
  head.position.set(0, 1.56, 0);
  root.add(head);
  parts.head = head;
  add(new THREE.SphereGeometry(.125, 14, 12), skin, 0, .1, 0, head).scale.set(.92, 1.06, .94);
  bx(.18, .07, .18, skin, 0, .03, 0, head);
  const faceItem = findOpItem(op.face);
  const fstyle = faceItem?.model?.style;
  if (fstyle === 'balaclava' || fstyle === 'respirator') {
    const mask = add(new THREE.SphereGeometry(.128, 12, 10), colorMat(fstyle === 'respirator' ? '#282a26' : '#171816'), 0, .1, -.006, head);
    mask.scale.set(.96, 1.02, 1.0);
    const eye = new THREE.MeshBasicMaterial({ color: 0x0b0c0b });
    add(new THREE.BoxGeometry(.16, .028, .01), eye, 0, .14, -.117, head);
    if (fstyle === 'respirator') {
      bx(.105, .07, .055, colorMat('#373a34'), 0, .035, -.1, head);
      add(new THREE.CylinderGeometry(.028, .03, .03, 10), colorMat('#41443d'), .065, .04, -.1, head).rotation.z = .5;
    }
  } else if (fstyle === 'shemagh') {
    bx(.25, .12, .22, colorMat(faceItem.colors[0]), 0, .012, -.01, head);
    const scarf = bx(.19, .13, .1, colorMat(faceItem.colors[1]), 0, -.035, -.07, head);
    scarf.rotation.x = .2;
    bx(.18, .045, .05, colorMat(faceItem.colors[0]), 0, .09, -.1, head);
  }
  if (fstyle === 'goggles' || fstyle === 'balaclava' || fstyle === 'respirator') {
    bx(.2, .05, .055, dark, 0, .145, -.085, head);
    const lens = bx(.17, .04, .012, new THREE.MeshStandardMaterial({ color: 0xc58d3a, roughness: .15, metalness: .5 }), 0, .145, -.116, head);
    bx(.01, .07, .2, strap, -.1, .13, 0, head);
  }
  add(new THREE.SphereGeometry(.016, 6, 6), skin, 0, .1, -.118, head);

  // helmet
  const helmItem = findOpItem(op.helmet);
  const hstyle = helmItem?.model?.style || 'mich';
  const helmMat = colorMat(helmItem?.colors[0] || '#4b4c3e');
  const helmDark = colorMat(helmItem?.colors[1] || '#2b2c24');
  if (hstyle === 'mich') {
    const h = add(new THREE.SphereGeometry(.145, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), helmMat, 0, .16, 0, head);
    h.scale.set(1.05, .95, 1.05);
    bx(.2, .03, .24, helmDark, 0, .09, 0, head);
    bx(.02, .06, .14, helmDark, .13, .16, 0, head);
    bx(.02, .06, .14, helmDark, -.13, .16, 0, head);
    bx(.045, .05, .03, dark, 0, .16, -.15, head);
  } else if (hstyle === 'fast') {
    const h = add(new THREE.SphereGeometry(.138, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2.1), helmMat, 0, .17, 0, head);
    h.scale.set(1.02, .9, 1.02);
    bx(.03, .05, .16, helmDark, .12, .16, 0, head);
    bx(.03, .05, .16, helmDark, -.12, .16, 0, head);
    bx(.05, .04, .035, dark, 0, .17, -.13, head);
    // headset
    bx(.055, .07, .08, dark, .135, .07, 0, head);
    bx(.05, .06, .06, dark, -.135, .07, 0, head);
    bx(.02, .02, .16, dark, 0, .02, -.08, head);
  } else if (hstyle === 'boonie') {
    add(new THREE.CylinderGeometry(.2, .23, .04, 16), helmMat, 0, .19, 0, head);
    add(new THREE.CylinderGeometry(.12, .14, .12, 12), helmMat, 0, .25, 0, head);
    bx(.02, .08, .16, helmDark, 0, .19, -.14, head).rotation.x = .15;
  } else if (hstyle === 'cap') {
    add(new THREE.SphereGeometry(.135, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmMat, 0, .2, 0, head).scale.set(1, .7, 1);
    bx(.2, .022, .11, helmMat, 0, .195, -.15, head);
    bx(.16, .02, .12, dark, 0, .2, -.02, head);
  } else if (hstyle === 'heavy') {
    const h = add(new THREE.SphereGeometry(.155, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.7), helmMat, 0, .16, 0, head);
    h.scale.set(1.05, 1, 1.08);
    // face shield
    const shield = bx(.23, .17, .025, new THREE.MeshStandardMaterial({ color: 0x7d8c8f, roughness: .1, metalness: .4, transparent: true, opacity: .35 }), 0, .07, -.14, head);
    shield.rotation.x = -.08;
    bx(.25, .02, .04, helmDark, 0, .155, -.14, head);
    bx(.07, .06, .04, dark, 0, .19, -.15, head);
  }

  // patch
  const patch = findOpItem(op.patch);
  if (patch) {
    bx(.075, .08, .012, colorMat(patch.colors[0]), -.2, .31, -.13, torso);
    bx(.045, .03, .004, colorMat(patch.colors[1]), -.2, .31, -.137, torso);
  }

  // weapon in hands
  let wGroup = null;
  if (opts.weapon !== false) {
    wGroup = buildWeapon(weaponId, equipped, { camo: camo.pattern });
    wGroup.position.set(.06, 1.16, -.28);
    wGroup.rotation.set(.05, -.3, .08);
    wGroup.scale.setScalar(.95);
    root.add(wGroup);
  }

  // pose arms toward weapon
  armL.rotation.set(-.72, 0, .3);
  armR.rotation.set(-.92, -.12, -.24);
  armL.position.set(-.22, 1.38, -.1);
  armR.position.set(.22, 1.36, -.05);
  legL.rotation.z = .02; legR.rotation.z = -.02;

  root.userData.parts = parts;
  root.userData.weapon = wGroup;
  root.userData.height = 1.85;
  root.userData.camoPattern = camo.pattern;
  return root;
}

/* =========================================================
   ENEMY SOLDIER MODEL
   ========================================================= */
export function buildSoldier(style = 'rifleman') {
  const root = new THREE.Group();
  const configs = {
    rifleman: { uniform: '#5a5540', vest: '#3f3d2e', accent: '#8f2f22', skin: '#8a6548', helmet: '#4b4a3c' },
    heavy: { uniform: '#4b4d45', vest: '#2f322c', accent: '#8f2f22', skin: '#7a5944', helmet: '#2f312c' },
    marksman: { uniform: '#605b46', vest: '#454334', accent: '#b48f3f', skin: '#946c4c', helmet: '#565343' },
    scout: { uniform: '#54523f', vest: '#36372b', accent: '#8f2f22', skin: '#8a6548', helmet: '#42412f' }
  };
  const c = configs[style] || configs.rifleman;
  const uniform = colorMat(c.uniform);
  const vestM = colorMat(c.vest);
  const accent = colorMat(c.accent);
  const skin = colorMat(c.skin);
  const dark = colorMat('#22231e');
  const boot = colorMat('#1d1e19');
  const metal = colorMat('#2b2d28', { metalness: .5, roughness: .45 });

  const bx = (w, h, d, mat, x, y, z, parent = root) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  const parts = {};

  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-.1, .9, 0); legR.position.set(.1, .9, 0);
  root.add(legL, legR);
  for (const g of [legL, legR]) {
    bx(.16, .4, .17, uniform, 0, -.2, 0, g);
    bx(.135, .36, .15, colorMat(c.vest), 0, -.56, .01, g);
    bx(.145, .12, .27, boot, 0, -.77, .05, g);
  }
  parts.legL = legL; parts.legR = legR;

  bx(.34, .16, .22, uniform, 0, .98, 0);
  const torso = new THREE.Group(); torso.position.y = 1.0; root.add(torso); parts.torso = torso;
  bx(.38, .44, .23, uniform, 0, .23, 0, torso);
  bx(.42, .36, .28, vestM, 0, .25, 0, torso);
  for (let i = 0; i < 3; i++) bx(.085, .12, .05, dark, -.12 + i * .12, .2, -.165, torso);
  bx(.04, .04, .02, accent, -.17, .36, -.155, torso);
  bx(.06, .13, .05, dark, .18, .3, .13, torso);

  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-.235, 1.4, 0); armR.position.set(.235, 1.4, 0);
  root.add(armL, armR);
  bx(.115, .28, .14, uniform, 0, -.14, 0, armL);
  bx(.1, .26, .11, uniform, 0, -.37, -.03, armL);
  bx(.085, .09, .1, dark, 0, -.5, -.05, armL);
  bx(.12, .28, .14, uniform, 0, -.14, 0, armR);
  bx(.1, .27, .115, uniform, 0, -.36, -.04, armR);
  bx(.085, .09, .1, dark, 0, -.49, -.07, armR);
  mesh(new THREE.SphereGeometry(.072, 8, 6), uniform, 0, -.01, 0, armL);
  mesh(new THREE.SphereGeometry(.072, 8, 6), uniform, 0, -.01, 0, armR);
  parts.armL = armL; parts.armR = armR;

  const head = new THREE.Group(); head.position.y = 1.55; root.add(head); parts.head = head;
  mesh(new THREE.SphereGeometry(.12, 10, 8), skin, 0, .11, 0, head).scale.set(.94, 1.05, .95);
  mesh(new THREE.SphereGeometry(.142, 12, 8, 0, Math.PI * 2, 0, Math.PI / 1.9), colorMat(c.helmet), 0, .15, 0, head).scale.set(1.02, .95, 1.04);
  bx(.2, .025, .24, dark, 0, .095, 0, head);
  bx(.16, .03, .01, colorMat('#161713'), 0, .12, -.115, head);
  if (style === 'heavy') bx(.23, .15, .03, colorMat('#7f8a85', { transparent: true, opacity: .3, roughness: .1 }), 0, .05, -.13, head);
  if (style === 'marksman') bx(.04, .04, .13, dark, .1, .2, -.05, head);

  // simple rifle
  const gun = new THREE.Group();
  gun.position.set(.05, 1.15, -.28); gun.rotation.set(.02, -.18, 0); root.add(gun);
  bx(.055, .09, .42, dark, 0, 0, 0, gun);
  bx(.045, .02, .3, metal, 0, .06, -.05, gun);
  const b = mesh(new THREE.CylinderGeometry(.014, .014, .34, 8), metal, 0, .01, -.38, gun); b.rotation.x = Math.PI / 2;
  bx(.05, .14, .075, dark, 0, -.1, -.06, gun).rotation.x = .15;
  bx(.04, .1, .12, dark, 0, -.03, .25, gun);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .01, -.55); gun.add(muzzle);

  armL.rotation.set(-.85, 0, .28);
  armR.rotation.set(-1.0, -.18, -.22);
  armL.position.set(-.23, 1.36, -.08);
  armR.position.set(.23, 1.34, -.03);

  root.userData.parts = parts;
  root.userData.muzzle = muzzle;
  root.userData.style = style;
  root.userData.height = 1.8;
  return root;
}
