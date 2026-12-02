// IRON VEIL — player movement, ballistics, damage, grenades and camera.
import {
  clamp, lerp, rand, expDamp, dist, segmentAABB, cameraBasis, TAU, DEG,
} from './math.js';

const RAY_LEN = 260;

/* -------------------------------------------------------------------------- */
/* Shared helpers                                                              */
/* -------------------------------------------------------------------------- */
function ensurePlayer(p) {
  if (p.pitch === undefined) p.pitch = 0;
  if (!p.recoilPitch) p.recoilPitch = 0;
  if (!p.recoilYaw) p.recoilYaw = 0;
  if (!p.adsAmount) p.adsAmount = 0;
  if (!p.leanAmount) p.leanAmount = 0;
  if (!p.crouchT) p.crouchT = 0;
  if (!p.stamina && p.stamina !== 0) p.stamina = 100;
  if (!p.spread) p.spread = 0;
  if (!p.grenades && p.grenades !== 0) p.grenades = 2;
}

function syncAmmo(g, p) {
  const slot = g.ammoState && g.ammoState[p.slot];
  if (slot) {
    slot.ammo = p.ammo;
    slot.reserve = p.reserve;
    slot.fireMode = p.fireMode;
  }
}

function eyeLevel(u) {
  const stance = u.stance || 0;
  return stance === 2 ? 0.55 : stance === 1 ? 1.06 : 1.62;
}

function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const fx = ox - cx, fy = oy - cy, fz = oz - cz;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = fx * fx + fy * fy + fz * fz - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc);
  const t1 = (-b - s) / 2;
  if (t1 > 0.01) return t1;
  const t2 = (-b + s) / 2;
  return t2 > 0.01 ? t2 : -1;
}

function perturb(dir, right, up, angle) {
  if (angle <= 0.00001) return dir;
  const a = Math.random() * TAU;
  const r = Math.sqrt(Math.random()) * angle;
  const s = Math.sin(r), c = Math.cos(r);
  const x = dir[0] * c + right[0] * Math.cos(a) * s + up[0] * Math.sin(a) * s;
  const y = dir[1] * c + right[1] * Math.cos(a) * s + up[1] * Math.sin(a) * s;
  const z = dir[2] * c + right[2] * Math.cos(a) * s + up[2] * Math.sin(a) * s;
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

function hitZones(u) {
  const crouch = u.stance === 2 ? 0.82 : u.stance === 1 ? 0.52 : 0;
  return [
    { zone: 'head', y: u.pos.y + 1.63 - crouch, r: 0.19 },
    { zone: 'body', y: u.pos.y + 1.16 - crouch * 0.62, r: 0.34 },
    { zone: 'legs', y: u.pos.y + 0.54 - crouch * 0.22, r: 0.24 },
  ];
}

/**
 * Hitscan trace against world geometry and every living soldier.
 * Returns the nearest blocking surface, zone and impact point.
 */
export function traceShot(g, origin, dir, shooter, maxDist = RAY_LEN) {
  let best = { dist: maxDist, unit: null, zone: null, point: null, collider: null };
  const ex = origin[0] + dir[0] * maxDist;
  const ey = origin[1] + dir[1] * maxDist;
  const ez = origin[2] + dir[2] * maxDist;

  if (g.world) {
    for (const b of g.world.colliders) {
      if (b.maxY < 0.12) continue;
      const t = segmentAABB(origin[0], origin[1], origin[2], ex, ey, ez, b);
      if (t >= 0) {
        const d = t * maxDist;
        if (d < best.dist) {
          best.dist = d;
          best.unit = null;
          best.zone = null;
          best.collider = b;
        }
      }
    }
  }
  // Ground plane.
  if (dir[1] < -0.0001 && origin[1] > 0) {
    const t = -origin[1] / dir[1];
    if (t > 0 && t < best.dist) {
      best.dist = t;
      best.unit = null;
      best.zone = null;
      best.collider = 'ground';
    }
  }

  for (const u of g.units) {
    if (!u.alive || u === shooter) continue;
    for (const h of hitZones(u)) {
      const t = raySphere(origin[0], origin[1], origin[2], dir[0], dir[1], dir[2], u.pos.x, h.y, u.pos.z, h.r);
      if (t > 0 && t < best.dist) {
        best.dist = t;
        best.unit = u;
        best.zone = h.zone;
        best.collider = null;
      }
    }
  }
  best.point = [
    origin[0] + dir[0] * best.dist,
    origin[1] + dir[1] * best.dist,
    origin[2] + dir[2] * best.dist,
  ];
  return best;
}

function surfaceFor(g) {
  return g.world?.info?.surface || 'concrete';
}

/* -------------------------------------------------------------------------- */
/* Damage and kills                                                            */
/* -------------------------------------------------------------------------- */
export function damageUnit(g, target, amount, source, opts = {}) {
  if (!target || !target.alive || amount <= 0) return false;
  if (source && source.team === target.team && !g.match?.friendlyFire && !opts.ignoreFriendly) return false;

  let dmg = amount;
  if (opts.zone === 'head' && target.gearId === 'helmet') dmg *= 0.9;
  if (target.isPlayer && g.computed?.primary?.armor) dmg *= 1 - g.computed.primary.armor;
  target.health -= dmg;
  target.lastDamageTime = g.matchElapsed || 0;
  target.suppressed = Math.min(1.3, (target.suppressed || 0) + 0.18);

  if (target.isPlayer) {
    g.audio?.hurt();
    g.shake = Math.max(g.shake || 0, 0.16 + Math.min(0.5, dmg * 0.006));
    if (g.settings?.hitFlash !== false) {
      g.damageOverlay = Math.min(1, (g.damageOverlay || 0) + 0.34 + dmg * 0.003);
    }
    if (source && g.ui) {
      const dx = source.pos.x - target.pos.x, dz = source.pos.z - target.pos.z;
      const angle = Math.atan2(dx, -dz) - (target.yaw || 0);
      g.ui.addHitDirection?.(angle);
    }
  }

  if (source && source.isPlayer) {
    const killing = target.health <= 0;
    g.ui?.showHitmarker?.(killing, opts.zone === 'head');
    g.ui?.addDamageNumber?.(target.pos.x, target.pos.y + (target.stance === 2 ? 1.0 : 1.55), target.pos.z, dmg, opts.zone === 'head', killing);
    g.audio?.hit(killing, opts.zone === 'head');
  }

  if (!target.isPlayer && source) {
    // Incoming fire makes bots break contact and re-evaluate cover.
    target.alert = Math.min(1.6, (target.alert || 0) + 0.5);
    target.lastSeen = { x: source.pos.x, y: source.pos.y, z: source.pos.z };
    target.lastSeenTime = 0;
  }

  if (target.health <= 0) killUnit(g, target, source, opts);
  return true;
}

function killUnit(g, target, source, opts = {}) {
  if (!target.alive) return;
  target.alive = false;
  target.health = 0;
  target.deaths = (target.deaths || 0) + 1;
  target.triggerHeld = false;
  target.reloading = 0;
  const sameTeam = source && source !== target && source.team === target.team;
  if (source && source !== target && !sameTeam) {
    source.kills = (source.kills || 0) + 1;
    source.score = (source.score || 0) + 100 + (opts.zone === 'head' ? 25 : 0);
    g.addScore?.(source.team, 1);
  }
  if (sameTeam) {
    source.score = Math.max(0, (source.score || 0) - 50);
    g.score[source.team] = Math.max(0, g.score[source.team] - 1);
  }

  const weaponName = source?.weapon?.name || source?.computed?.primary?.name || 'BALLISTIC';
  g.ui?.addKill?.(source?.name || target.name, target, weaponName, source?.team || target.team);

  if (source?.isPlayer && source !== target) {
    g.ui?.toast?.(`ELIMINATED ${target.name}${opts.zone === 'head' ? ' // HEADSHOT' : ''}`);
    g.audio?.hit?.(true, opts.zone === 'head');
  } else if (target.isPlayer) {
    g.ui?.banner?.('OPERATOR DOWN // AWAITING RESPAWN', 2100, 'KIA');
    g.ui?.toast?.(`KILLED BY ${source?.name || 'UNKNOWN'}`);
    target.ads = false;
    target.adsHeld = false;
    if (g.input) g.input.releaseAll();
  }
}

/* -------------------------------------------------------------------------- */
/* Player firing                                                               */
/* -------------------------------------------------------------------------- */
export function tryPlayerFire(g, initial = false) {
  if (!g.matchActive || g.uiPaused || g.ended) return;
  const p = g.player;
  if (!p || !p.alive) return;
  ensurePlayer(p);
  const w = g.activeWeapon;
  if (!w) return;
  if (p.reloading > 0) return;
  if (p.fireCooldown > 0) return;

  const fireMode = p.fireMode || w.fireModes?.[0] || 'AUTO';
  const canAuto = fireMode === 'AUTO';
  if (initial) p.semiLatch = false;
  else if (!canAuto && p.semiLatch) return;

  if (w.melee) {
    meleeAttack(g, p, w);
    p.fireCooldown = 60 / Math.max(30, w.rpm || 120);
    p.semiLatch = true;
    return;
  }
  if (p.ammo <= 0) {
    if (initial) {
      g.audio?.ui?.('error');
      if (p.reserve > 0) startReload(g, p);
    }
    return;
  }

  p.ammo--;
  p.fireCooldown = 60 / Math.max(30, w.rpm || 600);
  p.semiLatch = true;
  syncAmmo(g, p);

  const basis = cameraBasis(p.yaw + (p.recoilYaw || 0), clamp(p.pitch + (p.recoilPitch || 0), -1.35, 1.3));
  const ads = clamp(p.adsAmount || 0, 0, 1);
  const movePenalty = 1 + Math.min(1.5, (p.moveSpeed || 0) / 3.2);
  const stanceMul = p.stance === 2 ? 0.55 : p.stance === 1 ? 0.78 : 1;
  const baseDeg = lerp(w.spreadHip || 2, w.spreadAds || 0.2, ads);
  const spreadAngle = baseDeg * DEG * 0.5 * movePenalty * stanceMul;
  const dir = perturb(basis.forward, basis.right, basis.up, spreadAngle);

  const eye = p.pos.y + eyeLevel(p);
  const leanOff = (p.leanAmount || 0) * 0.27;
  const origin = [
    p.pos.x + basis.right[0] * leanOff,
    eye,
    p.pos.z + basis.right[2] * leanOff,
  ];

  const hit = traceShot(g, origin, dir, p, Math.max(w.range * 2.4, 95));
  const end = hit.point;

  g.effects.tracer(origin, end, w.tracer || '#ffd77a', 0.075, w.code === 'SR' ? 0.018 : 0.011);
  if (hit.unit) {
    const falloff = clamp(1 - hit.dist / Math.max(18, w.range) * 0.42, 0.48, 1);
    const zoneMul = hit.zone === 'head' ? 2.15 : hit.zone === 'legs' ? 0.72 : 1;
    let dmg = (w.damage || 20) * falloff * zoneMul;
    if (hit.unit.isPlayer) dmg *= 0.92;
    damageUnit(g, hit.unit, dmg, p, { zone: hit.zone, distance: hit.dist });
    g.effects.hit(end, hit.zone === 'head');
  } else {
    g.effects.impact(end, [-dir[0], -dir[1], -dir[2]], surfaceFor(g));
  }

  const suppressed = g.loadout?.muzzle === 'suppressor';
  const muzzle = [
    origin[0] + dir[0] * 0.55 + basis.right[0] * 0.13 - basis.up[0] * 0.1,
    origin[1] + dir[1] * 0.55 + basis.right[1] * 0.13 - basis.up[1] * 0.1,
    origin[2] + dir[2] * 0.55 + basis.right[2] * 0.13 - basis.up[2] * 0.1,
  ];
  g.playerMuzzle = muzzle;
  g.playerMuzzleWeapon = w;
  g.effects.muzzle(muzzle, dir, suppressed ? '#d8d0a6' : '#ffd986', suppressed);
  g.muzzleFlash = 0.055;
  g.audio.shot(w.sound || 'rifle', suppressed, false);

  const recoilMul = p.ads ? 0.76 : 1;
  p.recoilPitch = Math.min(1.0, (p.recoilPitch || 0) + (w.recoilV || 0.8) * 0.0105 * recoilMul);
  p.recoilYaw = clamp((p.recoilYaw || 0) + rand(-1, 1) * (w.recoilH || 0.4) * 0.008 * recoilMul, -0.5, 0.5);
  g.shake = Math.max(g.shake || 0, w.code === 'SR' ? 0.55 : 0.13);
  g.viewKick = 1;

  const soundRadius = (w.soundRadius || 1) * (suppressed ? 22 : 62);
  g.alertEnemies?.([origin[0], origin[1], origin[2]], soundRadius, p);

  if (p.ammo <= 0 && p.reserve > 0) startReload(g, p);
}

function meleeAttack(g, p, w) {
  const basis = cameraBasis(p.yaw, p.pitch || 0);
  const origin = [p.pos.x, p.pos.y + eyeLevel(p), p.pos.z];
  const hit = traceShot(g, origin, basis.forward, p, 2.6);
  if (hit.unit && hit.dist <= 2.6) {
    damageUnit(g, hit.unit, (w.damage || 60) * (hit.zone === 'head' ? 1.6 : 1), p, { zone: hit.zone });
  } else if (hit.point) {
    g.effects.impact(hit.point, [-basis.forward[0], -basis.forward[1], -basis.forward[2]], surfaceFor(g));
  }
  g.audio.shot('knife', true, false);
  p.recoilPitch = (p.recoilPitch || 0) + 0.02;
  g.shake = Math.max(g.shake || 0, 0.1);
}

/* -------------------------------------------------------------------------- */
/* Bot firing                                                                  */
/* -------------------------------------------------------------------------- */
export function botFire(g, u, target) {
  if (!u || !u.alive || !target || !target.alive) return;
  const w = u.weapon;
  if (!w) return;
  const origin = [u.pos.x, u.pos.y + eyeLevel(u), u.pos.z];
  const crouch = target.stance === 2 ? 0.82 : target.stance === 1 ? 0.52 : 0;
  const aimPoint = [
    target.pos.x,
    target.pos.y + 1.08 - crouch * 0.5,
    target.pos.z,
  ];
  let dx = aimPoint[0] - origin[0];
  let dy = aimPoint[1] - origin[1];
  let dz = aimPoint[2] - origin[2];
  const distance = Math.hypot(dx, dy, dz) || 1;
  dx /= distance; dy /= distance; dz /= distance;

  const moving = Math.min(1, (target.moveSpeed || 0) / 5);
  const spreadDeg = (1.0 + distance * 0.042) * (u.state === 'attack' ? 0.9 : 1.15) * (1 + moving * 0.55);
  const basis = cameraBasis(u.aimYaw ?? u.yaw, u.aimPitch || 0);
  const dir = perturb([dx, dy, dz], basis.right, basis.up, spreadDeg * DEG * 0.5);

  const hit = traceShot(g, origin, dir, u, Math.max(w.range * 2.2, 100));
  const end = hit.point;
  g.effects.tracer(origin, end, w.tracer || '#ffbf64', 0.065, 0.01);

  const toPlayer = g.player ? dist(u.pos.x, u.pos.z, g.player.pos.x, g.player.pos.z) : 999;
  const suppressed = u.loadoutMuzzle === 'suppressor';
  if (toPlayer < 62) {
    const muzzle = [origin[0] + dir[0] * 0.55, origin[1] + dir[1] * 0.55, origin[2] + dir[2] * 0.55];
    g.effects.muzzle(muzzle, dir, suppressed ? '#d8d0a6' : '#ffbe74', suppressed);
  }
  g.audio.shot(w.sound || 'rifle', suppressed, toPlayer > 28);

  if (hit.unit) {
    const falloff = clamp(1 - hit.dist / Math.max(18, w.range) * 0.38, 0.5, 1);
    const zoneMul = hit.zone === 'head' ? 1.7 : hit.zone === 'legs' ? 0.7 : 1;
    const dmg = (w.damage || 22) * falloff * zoneMul * 0.64;
    damageUnit(g, hit.unit, dmg, u, { zone: hit.zone, distance: hit.dist });
    g.effects.hit(end, hit.zone === 'head');
  } else {
    g.effects.impact(end, [-dir[0], -dir[1], -dir[2]], surfaceFor(g));
    if (g.player && toPlayer < 18) g.audio.whizz(toPlayer);
  }
  if (g.player && toPlayer < 26) {
    g.player.suppressed = Math.min(1.2, (g.player.suppressed || 0) + 0.07);
  }
}
export { botFire as botShoot };

/* -------------------------------------------------------------------------- */
/* Reloading / weapon swap                                                     */
/* -------------------------------------------------------------------------- */
export function startReload(g, u = g.player) {
  if (!u || !u.alive || u.reloading > 0) return;
  const w = u.isPlayer ? g.activeWeapon : u.weapon;
  if (!w || w.melee || w.mag <= 1) return;
  if (u.ammo >= w.mag || (u.reserve || 0) <= 0) return;
  u.reloading = Math.max(0.25, w.reload || 2);
  u.reloadTime = u.reloading;
  u._reloadStage = false;
  if (u.isPlayer) g.audio?.reload?.(1);
}

function finishReload(g, p) {
  const w = g.activeWeapon;
  if (!w) return;
  const need = Math.max(0, w.mag - p.ammo);
  const take = Math.min(need, p.reserve || 0);
  p.ammo += take;
  p.reserve -= take;
  p.reloading = 0;
  p.reloadTime = 1;
  syncAmmo(g, p);
  g.audio?.reload?.(2);
}

export function swapWeapon(g) {
  const p = g.player;
  if (!p || !p.alive || !g.computed) return;
  if (p.reloading > 0) return;
  if (g.ammoState && g.ammoState[p.slot]) {
    g.ammoState[p.slot].ammo = p.ammo;
    g.ammoState[p.slot].reserve = p.reserve;
    g.ammoState[p.slot].fireMode = p.fireMode;
  }
  p.slot = p.slot === 0 ? 1 : 0;
  const state = g.ammoState?.[p.slot];
  const w = g.activeWeapon;
  p.ammo = state ? state.ammo : w.mag;
  p.reserve = state ? state.reserve : w.reserve;
  p.fireMode = state && w.fireModes.includes(state.fireMode) ? state.fireMode : w.fireModes[0];
  p.fireCooldown = Math.max(p.fireCooldown || 0, 0.28);
  p.reloading = 0;
  p.ads = false;
  p.adsHeld = false;
  p.adsAmount = 0;
  p.semiLatch = false;
  g.audio?.ui?.();
  g.ui?.toast?.(`WEAPON // ${w.name}`);
  syncAmmo(g, p);
}

/* -------------------------------------------------------------------------- */
/* Grenades                                                                    */
/* -------------------------------------------------------------------------- */
export function throwPlayerGrenade(g) {
  const p = g.player;
  if (!p || !p.alive || (p.grenadeCd || 0) > 0) return;
  if ((p.grenades || 0) <= 0) {
    g.audio?.ui?.('error');
    g.ui?.toast?.('NO FRAG GRENADES');
    return;
  }
  p.grenades--;
  p.grenadeCd = 0.9;
  const basis = cameraBasis(p.yaw, clamp(p.pitch || 0, -1.2, 1.1));
  const origin = [
    p.pos.x + basis.forward[0] * 0.45,
    p.pos.y + eyeLevel(p) - 0.05,
    p.pos.z + basis.forward[2] * 0.45,
  ];
  const power = 17.5;
  g.grenades.push({
    pos: origin,
    vel: [
      basis.forward[0] * power + basis.up[0] * 4.4,
      basis.forward[1] * power + 4.4,
      basis.forward[2] * power + basis.up[2] * 4.4,
    ],
    fuse: 2.65,
    owner: p,
    team: p.team,
  });
  g.audio?.ui?.();
  g.ui?.toast?.(`FRAG OUT // ${p.grenades} LEFT`);
}

function explodeGrenade(g, gr) {
  const [x, y, z] = gr.pos;
  g.effects.explosion([x, y + 0.15, z]);
  g.effects.dustPuff([x, y + 0.2, z], g.world?.info?.surface === 'sand' ? '#c6ad7c' : '#9b9788', 10);
  g.audio?.explosion();
  g.shake = Math.max(g.shake || 0, 1.25);
  g.flash = 0.25;
  for (const u of g.units) {
    if (!u.alive) continue;
    const d = dist(x, z, u.pos.x, u.pos.z);
    if (d > 7.2) continue;
    if (g.world && !g.world.hasLOS(x, y + 0.35, z, u.pos.x, u.pos.y + 1.0, u.pos.z)) continue;
    const falloff = Math.pow(clamp(1 - d / 7.2, 0, 1), 1.35);
    damageUnit(g, u, 118 * falloff, gr.owner, { zone: 'body', explosive: true });
    if (u.isPlayer) g.shake = Math.max(g.shake, 0.8);
  }
}

export function updateGrenadeList(g, dt) {
  for (let i = g.grenades.length - 1; i >= 0; i--) {
    const gr = g.grenades[i];
    gr.fuse -= dt;
    gr.vel[1] -= 19.5 * dt;
    const oldX = gr.pos[0], oldZ = gr.pos[2];
    let nx = gr.pos[0] + gr.vel[0] * dt;
    let ny = gr.pos[1] + gr.vel[1] * dt;
    let nz = gr.pos[2] + gr.vel[2] * dt;

    if (g.world) {
      const resolved = g.world.resolveMovement(nx, nz, oldX, oldZ, 0.12);
      if (Math.abs(resolved[0] - nx) > 0.0002) gr.vel[0] *= -0.42;
      if (Math.abs(resolved[1] - nz) > 0.0002) gr.vel[2] *= -0.42;
      nx = resolved[0];
      nz = resolved[1];
    }
    if (ny < 0.14) {
      ny = 0.14;
      gr.vel[1] *= -0.34;
      gr.vel[0] *= 0.68;
      gr.vel[2] *= 0.68;
    }
    gr.pos[0] = nx; gr.pos[1] = ny; gr.pos[2] = nz;

    if (gr.fuse <= 0) {
      explodeGrenade(g, gr);
      g.grenades.splice(i, 1);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Projectile stepping (reserved for future launchers)                         */
/* -------------------------------------------------------------------------- */
export function updateProjectiles(g, dt) {
  for (let i = g.projectiles.length - 1; i >= 0; i--) {
    const b = g.projectiles[i];
    const px = b.pos[0], py = b.pos[1], pz = b.pos[2];
    b.pos[0] += b.vel[0] * dt;
    b.pos[1] += b.vel[1] * dt - 1.8 * dt * dt;
    b.pos[2] += b.vel[2] * dt;
    b.life -= dt;

    let hit = null;
    for (const u of g.units) {
      if (!u.alive || u === b.owner) continue;
      const d = Math.hypot(b.pos[0] - u.pos.x, b.pos[2] - u.pos.z);
      if (d < 0.42 && b.pos[1] > u.pos.y && b.pos[1] < u.pos.y + 1.85) { hit = u; break; }
    }
    if (hit) {
      damageUnit(g, hit, b.damage, b.owner, { zone: 'body' });
      g.effects.hit(b.pos, false);
    }
    if (hit || b.life <= 0 || b.pos[1] <= 0.05) {
      if (!hit) g.effects.impact(b.pos, [0, 1, 0], surfaceFor(g));
      g.projectiles.splice(i, 1);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Player simulation                                                           */
/* -------------------------------------------------------------------------- */
export function updatePlayer(g, dt) {
  const p = g.player;
  if (!p || !g.world) return;
  ensurePlayer(p);

  // Timers tick even while dead so the HUD / respawn loop stays consistent.
  p.fireCooldown = Math.max(0, (p.fireCooldown || 0) - dt);
  p.grenadeCd = Math.max(0, (p.grenadeCd || 0) - dt);
  p.meleeCd = Math.max(0, (p.meleeCd || 0) - dt);
  p.suppressed = Math.max(0, (p.suppressed || 0) - dt * 0.55);
  g.shake = Math.max(0, (g.shake || 0) - dt * 3.2);
  g.damageOverlay = Math.max(0, (g.damageOverlay || 0) - dt * 1.7);
  g.muzzleFlash = Math.max(0, (g.muzzleFlash || 0) - dt);
  g.viewKick = Math.max(0, (g.viewKick || 0) - dt * 8);

  const flashEl = g._damageFlashEl || (g._damageFlashEl = document.getElementById('damage-flash'));
  if (flashEl) flashEl.classList.toggle('hit', (g.damageOverlay || 0) > 0.24 && g.settings?.hitFlash !== false);

  if (!p.alive) {
    p.triggerHeld = false;
    p.moveSpeed = 0;
    p.sprinting = false;
    updatePlayerCamera(g, dt);
    return;
  }

  const settings = g.settings || {};
  const input = g.input;
  const w = g.activeWeapon;

  // Reload cycle.
  if (p.reloading > 0) {
    p.reloading -= dt;
    if (!p._reloadStage && p.reloading < p.reloadTime * 0.54) {
      p._reloadStage = true;
      g.audio?.reload?.(2);
    }
    if (p.reloading <= 0) finishReload(g, p);
  }

  // Locomotion input.
  const move = input?.move || { x: 0, y: 0, mag: 0 };
  const mag = Math.min(1, Math.hypot(move.x, move.y));
  const forward = [Math.sin(p.yaw), 0, -Math.cos(p.yaw)];
  const right = [Math.cos(p.yaw), 0, Math.sin(p.yaw)];
  let dx = forward[0] * move.y + right[0] * move.x;
  let dz = forward[2] * move.y + right[2] * move.x;
  const dl = Math.hypot(dx, dz);
  if (dl > 1) { dx /= dl; dz /= dl; }

  if (p.stamina <= 4) p.exhausted = true;
  if (p.stamina > 30) p.exhausted = false;
  let wantSprint = (settings.autoSprint ? (input?.sprint || mag > 0.84) : !!input?.sprint)
    && move.y > 0.35 && p.stance === 0 && !p.ads && !p.exhausted && p.reloading <= 0;
  if (wantSprint) {
    if (p.ads) {
      p.ads = false;
      p.adsHeld = false;
      if (g.input) { g.input.adsToggled = false; g.input.syncAdsButton?.(); }
    }
    p.stamina = Math.max(0, p.stamina - dt * 24);
  } else {
    p.stamina = Math.min(100, p.stamina + dt * (p.sprinting ? 8 : 15));
  }
  p.sprinting = wantSprint;

  let speed = p.sprinting ? 6.1 : p.stance === 2 ? 0.82 : p.stance === 1 ? 2.15 : p.ads ? 2.35 : 3.7;
  speed *= g.computed?.primary?.moveMul || 1;
  if (p.reloading > 0) speed *= 0.88;
  if (p.health < 35) speed *= 0.94;

  const oldX = p.pos.x, oldZ = p.pos.z;
  const nx = p.pos.x + dx * mag * speed * dt;
  const nz = p.pos.z + dz * mag * speed * dt;
  const resolved = g.world.resolveMovement(nx, nz, oldX, oldZ, 0.36);
  const lim = g.world.half - 1.15;
  p.pos.x = clamp(resolved[0], -lim, lim);
  p.pos.z = clamp(resolved[1], -lim, lim);

  const moved = Math.hypot(p.pos.x - oldX, p.pos.z - oldZ);
  p.moveSpeed = moved / Math.max(dt, 0.001);
  if (moved > 0.0004) p.walkPhase = (p.walkPhase || 0) + dt * (6 + p.moveSpeed * 1.7);
  else p.moveSpeed = 0;

  // Footsteps follow distance travelled, not a wall clock.
  if (p.grounded && p.moveSpeed > 0.6) {
    p.stepTimer = (p.stepTimer || 0) - dt;
    if (p.stepTimer <= 0) {
      p.stepTimer = p.sprinting ? 0.3 : 0.44;
      g.audio?.footstep?.(clamp(p.moveSpeed / 6.4, 0.18, 0.72), g.world.info?.surface || 'concrete');
    }
  } else {
    p.stepTimer = 0;
  }

  // Jump / gravity.
  if (!p.grounded || p.pos.y > 0) {
    p.vy = (p.vy || 0) - 15.5 * dt;
    p.pos.y += p.vy * dt;
    if (p.pos.y <= 0) {
      p.pos.y = 0;
      p.vy = 0;
      p.grounded = true;
      p.stance = 0;
    }
  }

  // Stance, lean and ADS smoothing.
  const crouchTarget = p.stance === 2 ? 0.82 : p.stance === 1 ? 0.52 : 0;
  p.crouchT = expDamp(p.crouchT || 0, crouchTarget, 12, dt);
  p.leanAmount = expDamp(p.leanAmount || 0, p.lean || 0, 9, dt);
  const adsTime = Math.max(0.08, w?.adsTime || 0.24);
  p.adsAmount = expDamp(p.adsAmount || 0, p.ads ? 1 : 0, 2.1 / adsTime, dt);
  if (!p.ads) p.adsHeld = false;

  // Recoil recovery and crosshair bloom.
  p.recoilPitch = expDamp(p.recoilPitch || 0, 0, 6.2, dt);
  p.recoilYaw = expDamp(p.recoilYaw || 0, 0, 5.4, dt);
  const bloom = Math.abs(p.recoilPitch || 0) * 5.2 + Math.abs(p.recoilYaw || 0) * 6.5
    + p.moveSpeed * 0.045 + (p.sprinting ? 0.45 : 0) + (p.ads ? -0.2 : 0);
  g.crosshairSpread = settings.dynamicCrosshair === false ? 0 : clamp(0.35 + bloom, 0, 3);

  // Automatic fire while the trigger is held.
  if (p.triggerHeld) {
    if (w && w.auto) tryPlayerFire(g, false);
    else tryPlayerFire(g, false);
  }

  // Optional crosshair auto-fire.
  if (settings.autoFire && !p.triggerHeld) {
    g._autoFireTimer = (g._autoFireTimer || 0) - dt;
    if (g._autoFireTimer <= 0) {
      g._autoFireTimer = 0.13;
      const b = cameraBasis(p.yaw + (p.recoilYaw || 0), clamp(p.pitch + (p.recoilPitch || 0), -1.3, 1.25));
      const origin = [p.pos.x, p.pos.y + eyeLevel(p), p.pos.z];
      const hit = traceShot(g, origin, b.forward, p, 55);
      if (hit.unit && hit.unit.team !== p.team && hit.dist < 55) tryPlayerFire(g, true);
    }
  }

  // Out-of-ammo handling while holding the trigger.
  if (p.ammo <= 0 && p.reserve > 0 && p.reloading <= 0 && p.triggerHeld && p.fireCooldown <= 0) {
    startReload(g, p);
  }

  p.aimYaw = p.yaw;
  p.aimPitch = p.pitch || 0;
  updatePlayerCamera(g, dt);
}

/* -------------------------------------------------------------------------- */
/* Camera                                                                      */
/* -------------------------------------------------------------------------- */
export function updatePlayerCamera(g, dt) {
  const p = g.player;
  if (!p) return;
  const settings = g.settings || {};
  const baseFov = settings.fov || 82;
  const t = g.matchElapsed || 0;

  if (!p.alive) {
    const sink = Math.max(0, 0.55 - (g.respawnTimer || 0) * 0.03);
    g.camera.pos = [p.pos.x, Math.max(0.32, p.pos.y + sink), p.pos.z];
    g.camera.pitch = clamp(-0.08 + Math.sin(t * 0.7) * 0.02, -1.2, 1.2);
    g.camera.roll = clamp(0.28 + Math.sin(t * 1.4) * 0.03, -1, 1);
    g.camera.fov = expDamp(g.camera.fov || baseFov, baseFov, 4, dt || 0.016);
    return;
  }

  const w = g.activeWeapon;
  const ads = clamp(p.adsAmount || 0, 0, 1);
  const zoom = Math.max(1, p.ads ? (w?.zoom || 1) : 1);
  const targetFov = baseFov / (1 + (zoom - 1) * 0.78 * ads) * (g.thirdPerson ? 1.04 : 1);
  g.camera.fov = expDamp(g.camera.fov || baseFov, targetFov, 12, dt || 0.016);

  const desiredEye = eyeLevel(p);
  p._eyeSmooth = expDamp(p._eyeSmooth == null ? desiredEye : p._eyeSmooth, desiredEye, 13, dt || 0.016);
  const speed = Math.min(1, (p.moveSpeed || 0) / 6);
  const bob = Math.sin((p.walkPhase || 0) * 2) * 0.018 * speed * (1 - ads * 0.85);
  const bobSide = Math.cos((p.walkPhase || 0)) * 0.012 * speed * (1 - ads * 0.8);

  const shake = g.shake || 0;
  const shakeX = Math.sin(t * 51.7) * shake * 0.012;
  const shakeY = Math.cos(t * 43.1) * shake * 0.012;

  const yaw = p.yaw + (p.recoilYaw || 0) + shakeY;
  const pitch = clamp((p.pitch || 0) + (p.recoilPitch || 0) + shakeX, -1.36, 1.3);
  const right = [Math.cos(yaw), 0, Math.sin(yaw)];
  const leanOff = (p.leanAmount || 0) * 0.27;

  if (g.thirdPerson) {
    const basis = cameraBasis(yaw, pitch);
    const back = 3.25 - ads * 0.9;
    const anchor = [p.pos.x, p.pos.y + p._eyeSmooth + 0.24, p.pos.z];
    g.camera.pos = [
      anchor[0] - basis.forward[0] * back + right[0] * leanOff,
      Math.max(0.45, anchor[1] - basis.forward[1] * back),
      anchor[2] - basis.forward[2] * back + right[2] * leanOff,
    ];
  } else {
    g.camera.pos = [
      p.pos.x + right[0] * (leanOff + bobSide),
      p.pos.y + p._eyeSmooth + bob,
      p.pos.z + right[2] * (leanOff + bobSide),
    ];
  }
  g.camera.yaw = yaw;
  g.camera.pitch = pitch;
  g.camera.roll = -(p.leanAmount || 0) * 0.09 + (p.recoilYaw || 0) * 0.07;
}

export function updateParticlesAndCamera(g, dt) {
  g.shake = Math.max(0, (g.shake || 0) - dt * 3.2);
  g.damageOverlay = Math.max(0, (g.damageOverlay || 0) - dt * 1.7);
  updatePlayerCamera(g, dt);
}
