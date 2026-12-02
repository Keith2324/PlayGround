// IRON VEIL — procedural soldier and weapon models. Zero external assets.
import { colorHex, clamp, lerp, cameraBasis } from './math.js';

const C = (hex, f = 1) => {
  const c = colorHex(hex);
  return [clamp(c[0] * f, 0, 1), clamp(c[1] * f, 0, 1), clamp(c[2] * f, 0, 1)];
};
const lerpC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function addPart(batch, right, up, fwd, origin, x, y, z, sx, sy, sz, color, em = 0) {
  const c = [
    origin[0] + right[0] * x + up[0] * y + fwd[0] * z,
    origin[1] + right[1] * x + up[1] * y + fwd[1] * z,
    origin[2] + right[2] * x + up[2] * y + fwd[2] * z,
  ];
  batch.addOrientedBox(c, [sx / 2, sy / 2, sz / 2], right, up, fwd, color, em);
  return c;
}

function hashUnit(u, n) {
  const s = (u.id || 'x').split('').reduce((a, c) => a + c.charCodeAt(0) * (n + 17), 3);
  return (Math.sin(s * 12.9898) * 43758.5453) % 1;
}

export function drawUnitModel(batch, u, time, opts = {}) {
  const yaw = u.aimYaw ?? u.yaw ?? 0;
  const right = [Math.cos(yaw), 0, Math.sin(yaw)];
  const up = [0, 1, 0];
  const fwd = [Math.sin(yaw), 0, -Math.cos(yaw)];
  const stance = u.stance || 0;
  const crouch = u.crouchT ?? (stance === 1 ? .52 : stance === 2 ? .82 : 0);
  const speed = Math.min(1, (u.moveSpeed || 0) / 5.2);
  const phase = u.walkPhase || time * 8 * speed;
  const moving = speed > .06;
  const swing = moving ? Math.sin(phase) : 0;
  const swing2 = moving ? Math.cos(phase * 2) : 0;
  const origin = [u.pos.x, u.pos.y + (moving ? Math.abs(Math.sin(phase * 2)) * .025 : 0), u.pos.z];

  const isAlpha = u.team === 'alpha';
  const camo = u.camoColor || (isAlpha ? '#3d5042' : '#5e4a3b');
  const gear = u.gearColor || (isAlpha ? '#35443a' : '#4a3d31');
  const dark = '#1c211f';
  const boot = '#1d211e';
  const skin = '#a9896b';
  const teamCol = isAlpha ? '#4bc2ff' : '#ff5b4e';

  const torsoY = 1.24 - crouch;
  const headY = 1.68 - crouch;
  const hipY = .92 - crouch;

  // Legs: two articulated blocks swinging on the run cycle.
  for (let side = -1; side <= 1; side += 2) {
    const legSwing = swing * side * .16;
    const lift = moving ? Math.max(0, swing * -side) * .1 : 0;
    const lx = side * .13;
    const legColor = C(camo, side > 0 ? .72 : .64);
    addPart(batch, right, up, fwd, origin, lx, .45 - crouch * .22 + lift, legSwing * .2, .19, .78 - crouch * .3, .22, legColor);
    addPart(batch, right, up, fwd, origin, lx, .09 + lift, legSwing * .42, .21, .18, .31, C(boot));
    // knee pad
    addPart(batch, right, up, fwd, origin, lx, .48 - crouch * .22, legSwing * .28 + .09, .16, .14, .05, C(gear, .8));
  }

  // Hips / belt.
  addPart(batch, right, up, fwd, origin, 0, hipY, 0, .48, .22, .28, C(gear, .85));
  addPart(batch, right, up, fwd, origin, 0, hipY + .01, -0.01, .52, .055, .3, C('#181d1a'));
  // dump pouch
  addPart(batch, right, up, fwd, origin, -.18, hipY - .06, -.17, .14, .16, .11, C(gear, .72));

  // Torso body + plate carrier.
  addPart(batch, right, up, fwd, origin, 0, torsoY, 0, .53, .54, .3, C(camo, .9));
  addPart(batch, right, up, fwd, origin, 0, torsoY + .035, .005, .42, .4, .35, C(gear));
  addPart(batch, right, up, fwd, origin, 0, torsoY + .03, .19, .34, .28, .05, C(gear, .65));
  // magazine pouches
  for (let i = -1; i <= 1; i++) addPart(batch, right, up, fwd, origin, i * .13, torsoY - .11, .205, .1, .15, .055, C(gear, .48));
  // shoulders
  for (let side = -1; side <= 1; side += 2) {
    addPart(batch, right, up, fwd, origin, side * .29, torsoY + .17, 0, .15, .22, .24, C(camo, .85));
    addPart(batch, right, up, fwd, origin, side * .315, torsoY + .18, 0, .035, .1, .15, C(teamCol), .12);
  }
  // backpack
  addPart(batch, right, up, fwd, origin, 0, torsoY + .02, -.21, .32, .42, .16, C(gear, .58));
  addPart(batch, right, up, fwd, origin, 0, torsoY + .08, -.3, .22, .19, .035, C('#242a26'));

  // Arms — forward toward rifle, left support hand offset.
  const armSwing = moving ? swing * .11 : 0;
  addPart(batch, right, up, fwd, origin, -.3, torsoY + .08, .09 + armSwing, .15, .38, .17, C(camo, .8));
  addPart(batch, right, up, fwd, origin, .3, torsoY + .03, .14 - armSwing, .15, .34, .17, C(camo, .72));
  addPart(batch, right, up, fwd, origin, -.25, torsoY - .10, .22, .13, .16, .15, C('#262a25'));
  addPart(batch, right, up, fwd, origin, .27, torsoY - .07, .27, .13, .15, .15, C('#262a25'));

  // Head, helmet/gear.
  addPart(batch, right, up, fwd, origin, 0, headY, .01, .21, .22, .23, C(skin, .9));
  addPart(batch, right, up, fwd, origin, 0, headY + .02, -.055, .2, .17, .11, C('#2c2c27'));
  if (u.gearId === 'boonie') {
    batch.addCylinder(origin[0], origin[1] + headY + .105, origin[2], .27, .06, 9, C(camo, .8));
    batch.addCylinder(origin[0], origin[1] + headY + .16, origin[2], .17, .12, 8, C(camo, .72));
  } else if (u.gearId === 'ghillie') {
    addPart(batch, right, up, fwd, origin, 0, headY + .15, -.02, .27, .12, .28, C('#3d4a33'));
    for (let i = 0; i < 8; i++) {
      const a = hashUnit(u, i) * Math.PI * 2;
      addPart(batch, right, up, fwd, origin, Math.cos(a) * .22, headY + .14 - i * .02, Math.sin(a) * .12, .04, .28 + (i % 3) * .08, .04, C(i % 2 ? '#4e5b3d' : '#35412f'));
    }
  } else {
    // Ops-Core helmet
    addPart(batch, right, up, fwd, origin, 0, headY + .14, -.01, .27, .15, .3, C(gear, .76));
    addPart(batch, right, up, fwd, origin, 0, headY + .16, .055, .22, .075, .13, C(gear, .65));
    addPart(batch, right, up, fwd, origin, 0, headY + .08, -.13, .22, .1, .05, C('#252925'));
    // side rails
    addPart(batch, right, up, fwd, origin, -.15, headY + .12, .02, .025, .07, .19, C('#252a26'));
    addPart(batch, right, up, fwd, origin, .15, headY + .12, .02, .025, .07, .19, C('#252a26'));
  }
  if (u.gearId === 'nvg') {
    addPart(batch, right, up, fwd, origin, 0, headY + .045, .14, .2, .11, .12, C('#232a24'));
    addPart(batch, right, up, fwd, origin, -.055, headY + .055, .2, .055, .055, .035, C('#76ff82'), .75);
    addPart(batch, right, up, fwd, origin, .055, headY + .055, .2, .055, .055, .035, C('#76ff82'), .75);
    addPart(batch, right, up, fwd, origin, 0, headY + .19, -.01, .05, .06, .05, C('#242b25'));
  }
  // Headset earpiece
  addPart(batch, right, up, fwd, origin, .16, headY - .02, -.02, .07, .1, .09, C('#262a25'));

  // Ghillie mantle fringe around the back.
  if (u.gearId === 'ghillie') {
    for (let i = 0; i < 12; i++) {
      const a = hashUnit(u, i + 23) * Math.PI;
      const xx = Math.cos(a) * .26;
      const zz = -Math.abs(Math.sin(a)) * .21;
      addPart(batch, right, up, fwd, origin, xx, torsoY + .2 - (i % 4) * .08, zz, .045, .24 + (i % 3) * .09, .045, C(i % 2 ? '#475638' : '#3c4930'));
    }
  }

  // Rifle in hands.
  drawRifle(batch, u, origin, right, up, fwd, torsoTilt(u), u.weapon);
  return { right, up, fwd, origin };
}

function torsoTilt(u) {
  return u.aimPitch ?? 0;
}

function drawRifle(batch, u, origin, right, up, fwd, pitch, weapon) {
  const type = weapon?.code || 'AR';
  const len = type === 'SR' ? 1.45 : type === 'SMG' ? .72 : type === 'PST' || type === 'KNF' ? .34 : 1.02;
  const gunColor = C(u.camoColor || '#2a2f2b', .82);
  const metal = C('#202522');
  if (type === 'KNF') {
    addPart(batch, right, up, fwd, origin, .28, 1.18, .34, .24, .04, .08, C('#b9c3bd'));
    addPart(batch, right, up, fwd, origin, .27, 1.16, .45, .05, .16, .05, C('#3b2d22'));
    return;
  }
  if (type === 'PST') {
    addPart(batch, right, up, fwd, origin, .19, 1.24, .39, .09, .16, .34, gunColor);
    addPart(batch, right, up, fwd, origin, .19, 1.18, .46, .08, .12, .14, C('#2d2c26'));
    return;
  }
  // rotate gun axes with aim pitch
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const gUp = [up[0]*cp - fwd[0]*sp, up[1]*cp - fwd[1]*sp, up[2]*cp - fwd[2]*sp];
  const gFwd = [fwd[0]*cp + up[0]*sp, fwd[1]*cp + up[1]*sp, fwd[2]*cp + up[2]*sp];
  const gx = .2, gy = 1.25, gz = .31;
  const center = [
    origin[0] + right[0]*gx + up[0]*gy + fwd[0]*gz,
    origin[1] + right[1]*gx + up[1]*gy + fwd[1]*gz,
    origin[2] + right[2]*gx + up[2]*gy + fwd[2]*gz,
  ];
  const add = (x,y,z,sx,sy,sz,col,em=0) => {
    const c = [center[0]+right[0]*x+gUp[0]*y+gFwd[0]*z, center[1]+right[1]*x+gUp[1]*y+gFwd[1]*z, center[2]+right[2]*x+gUp[2]*y+gFwd[2]*z];
    batch.addOrientedBox(c, [sx/2, sy/2, sz/2], right, gUp, gFwd, col, em);
  };
  if (type === 'SR') {
    add(0, 0, .15, .11, .14, 1.05, gunColor);
    add(0, .015, .95, .06, .06, 1.25, metal);
    add(0, .13, .2, .13, .14, .55, C('#1b211e'));
    add(0, .05, .38, .15, .16, .5, metal);
    add(0, -.13, .12, .1, .25, .14, metal);
    add(0, .11, .06, .12, .1, .28, C('#2b312b'));
  } else if (type === 'SMG') {
    add(0, 0, .1, .1, .15, .62, gunColor);
    add(0, .01, .57, .055, .055, .38, metal);
    add(0, -.13, .2, .08, .24, .12, metal);
    add(0, .11, .12, .09, .06, .24, metal);
    add(0, .16, .2, .1, .08, .06, C(teamCamo(u), .8));
  } else {
    add(0, 0, .15, .11, .15, .56, gunColor);
    add(0, .015, .56, .06, .06, .55, metal);
    add(0, .02, .86, .05, .05, .25, metal);
    add(0, -.14, .16, .09, .26, .13, metal);
    add(0, -.05, -.19, .1, .12, .24, gunColor);
    add(0, .11, .19, .1, .06, .3, metal);
    // optic
    add(0, .18, .22, .08, .08, .15, C('#1d2320'));
    add(0, .19, .3, .055, .055, .02, C(teamCamo(u), .95), .2);
    if (u.loadoutMuzzle === 'suppressor') add(0, .02, 1.04, .08, .08, .32, C('#262c28'));
    else if (u.loadoutMuzzle === 'compensator') add(0, .02, 1.0, .09, .09, .14, C('#2b302b'));
    else add(0, .02, .99, .055, .055, .12, metal);
    add(0, .17, .51, .035, .035, .3, C('#272c28'));
  }
  // arms to weapon
  addPart(batch, right, up, fwd, origin, -.18, 1.2, .36, .11, .24, .13, C('#30352e'));
  addPart(batch, right, up, fwd, origin, .26, 1.16, .33, .11, .2, .13, C('#30352e'));
}

function teamCamo(u) { return u.team === 'alpha' ? '#4bc2ff' : '#ff5b4e'; }

/* -------------------------------------------------------------------------- */
/* First-person weapon                                                        */
/* -------------------------------------------------------------------------- */
export function drawFirstPersonWeapon(batch, camera, weapon, loadout, state) {
  const ads = state.adsAmount || 0;
  const zoom = weapon.zoom || 1;
  if (zoom >= 4 && ads > .72) return null;
  const basis = cameraBasis(camera.yaw, camera.pitch);
  let right = basis.right, up = basis.up, fwd = basis.forward;
  // weapon kick / sway basis rotation around right (muzzle rise)
  const kick = state.kick || 0;
  const pitch = kick * .16;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  let gUp = [up[0]*cp - fwd[0]*sp, up[1]*cp - fwd[1]*sp, up[2]*cp - fwd[2]*sp];
  let gFwd = [fwd[0]*cp + up[0]*sp, fwd[1]*cp + up[1]*sp, fwd[2]*cp + up[2]*sp];
  // Toe the weapon slightly inward so its profile reads on screen instead of
  // pointing straight down the camera axis.
  const toe = .13, ct = Math.cos(toe), st = Math.sin(toe);
  const toeRight = [right[0]*ct + gFwd[0]*st, right[1]*ct + gFwd[1]*st, right[2]*ct + gFwd[2]*st];
  const toeFwd = [gFwd[0]*ct - right[0]*st, gFwd[1]*ct - right[1]*st, gFwd[2]*ct - right[2]*st];
  right = toeRight;
  gFwd = toeFwd;
  const swayX = (state.swayX || 0) * (1 - ads * .65);
  const swayY = (state.swayY || 0) * (1 - ads * .65);
  const bob = state.bob || 0;
  const hip = { x: .24, y: -.30, z: .74 };
  const aim = { x: 0, y: -.15, z: .62 };
  const bx = lerp(hip.x, aim.x, ads) + swayX;
  const by = lerp(hip.y, aim.y, ads) + swayY + bob * (1 - ads * .8);
  const bz = lerp(hip.z, aim.z, ads) - kick * .055;
  const origin = [
    camera.pos[0] + right[0]*bx + up[0]*by + fwd[0]*bz,
    camera.pos[1] + right[1]*bx + up[1]*by + fwd[1]*bz,
    camera.pos[2] + right[2]*bx + up[2]*by + fwd[2]*bz,
  ];
  const camo = C(loadout.camoColor || '#2a2f2b', 1.45);
  const metal = C('#1d2320', 1.45);
  const dark = C('#141917', 1.3);
  const glove = C('#242a25', 1.45);
  const type = weapon.code || 'AR';
  const scale = type === 'SR' ? 1.18 : type === 'SMG' ? .82 : type === 'PST' ? .6 : 1;
  const add = (x,y,z,sx,sy,sz,col,em=0) => {
    const c = [origin[0]+right[0]*x+gUp[0]*y+gFwd[0]*z, origin[1]+right[1]*x+gUp[1]*y+gFwd[1]*z, origin[2]+right[2]*x+gUp[2]*y+gFwd[2]*z];
    // A small self-illumination term keeps the first-person model readable even
    // when the camera faces away from the sun.
    batch.addOrientedBox(c, [sx/2, sy/2, sz/2], right, gUp, gFwd, col, em + .12);
    return c;
  };
  if (type === 'KNF') {
    add(.02, .01, .05, .32, .035, .09, C('#c3cdc7'), .02);
    add(-.05, -.03, -.06, .06, .14, .16, dark);
    add(.03, -.1, -.02, .14, .22, .15, glove);
    return { muzzle: origin };
  }
  if (type === 'PST') {
    add(0, .02, .12, .11, .16, .43, camo);
    add(0, -.015, .35, .07, .08, .28, metal);
    add(0, -.15, .02, .09, .24, .14, dark);
    add(.0, .11, .14, .09, .055, .22, metal);
    add(.09, -.04, .08, .15, .2, .14, glove);
    add(-.08, -.11, .04, .16, .21, .14, glove);
    return { muzzle: add(0, -.015, .52, .05, .05, .05, metal) };
  }
  const L = scale * .9;
  // stock
  add(0, .0, -.10*L, .12, .16, .20*L, camo);
  add(0, .02, -.22*L, .09, .11, .12*L, dark);
  // receiver
  add(0, 0, .07*L, .13, .17, .5*L, camo);
  add(.055, .12, .05*L, .02, .04, .29*L, metal);
  add(-.055, .1, .04*L, .02, .035, .25*L, metal);
  // handguard / barrel
  add(0, .015, .42*L, .105, .12, .32*L, camo);
  add(0, .02, .72*L, .06, .06, .3*L, metal);
  if (loadout.muzzle === 'suppressor') add(0, .02, .99*L, .09, .09, .34*L, metal);
  else if (loadout.muzzle === 'compensator') add(0, .02, .94*L, .105, .105, .16*L, metal);
  else add(0, .02, .94*L, .055, .055, .14*L, metal);
  // magazine
  add(0, -.15, .07*L, .09, .27*L, .15*L, metal);
  // grip
  add(0, -.14, -.08*L, .075, .26*L, .12*L, dark);
  // optic
  const optic = loadout.optic;
  if (optic === 'acog') {
    add(0, .18, .2*L, .1, .09, .3*L, dark);
    add(0, .24, .25*L, .12, .12, .24*L, C('#252d29'));
    add(0, .26, .38*L, .08, .08, .015, C('#b3ffb6'), .3);
  } else if (optic === 'holo') {
    add(0, .17, .18*L, .13, .1, .24*L, dark);
    add(0, .25, .28*L, .12, .11, .015, C('#91ffb9'), .2);
    add(0, .19, .3*L, .035, .035, .04, C('#d7ffda'), .5);
  } else if (optic === 'reddot') {
    add(0, .165, .17*L, .075, .09, .16*L, dark);
    add(0, .23, .24*L, .08, .08, .015, C('#9bffb3'), .2);
    add(0, .19, .245*L, .025, .025, .02, C('#e7ffe9'), .8);
  } else {
    add(0, .15, .54*L, .035, .035, .035, dark);
    add(0, .18, .64*L, .025, .025, .025, dark);
  }
  // hands / arms
  const left = add(-.02, -.11, .5*L, .17, .19, .17, glove);
  const rightHand = add(.08, -.12, -.02*L, .15, .2, .15, glove);
  // forearms cropped near camera
  add(.26, -.36, .12*L, .13, .14, .30, C(loadout.gearColor || '#35443a', 1.15));
  // muzzle flash
  let muzzle = [origin[0]+gFwd[0]*(1.1*L), origin[1]+gFwd[1]*(1.1*L)+gUp[1]*.02, origin[2]+gFwd[2]*(1.1*L)+gUp[2]*.02];
  if (state.flash > 0) {
    const f = C('#ffdf8a');
    const s = state.flash;
    add(0, .02, 1.12*L, .1*s, .1*s, .22*s, f, 1.4);
    add(0, .02, 1.23*L, .05*s, .05*s, .18*s, C('#fff6ca'), 1.6);
    const m = [origin[0]+gFwd[0]*(1.18*L), origin[1]+gFwd[1]*(1.18*L), origin[2]+gFwd[2]*(1.18*L)];
    for (let i = 0; i < 3; i++) {
      batch.addBeam(m, [m[0]+right[0]*(i-1)*.08+gUp[0]*.04, m[1]+gUp[1]*.04, m[2]+right[2]*(i-1)*.08+gUp[2]*.04], .012, C('#ffe8a3'), 1.5);
    }
  }
  return { muzzle, leftHand: left, rightHand };
}

export { C, addPart };
