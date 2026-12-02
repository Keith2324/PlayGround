// IRON VEIL — finite-state tactical AI: patrol, cover, suppress, flank, capture, retreat.
import { clamp, rand, angleDiff, dist, expDamp, dist2 } from './math.js';

const EYE_STAND = 1.62, EYE_CROUCH = 1.08;

function eyeHeight(u) {
  return u.stance === 1 ? EYE_CROUCH : u.stance === 2 ? .55 : EYE_STAND;
}

function setState(g, u, state, reason = '') {
  if (u.state === state && u.stateTime < .5) return;
  u.state = state;
  u.stateTime = 0;
  u.stateReason = reason;
  u.pathTimer = 0;
}

function nearestEnemy(g, u) {
  let best = null, bestD = 1e9;
  for (const v of g.units) {
    if (!v.alive || v.team === u.team) continue;
    const d = dist(u.pos.x, u.pos.z, v.pos.x, v.pos.z);
    let range = v.isPlayer ? 76 * (1 - (v.stealth || 0) * .32) : 82;
    if (v.isPlayer && v.stance === 2) range *= .82;
    if (d > range) continue;
    if (d > bestD) continue;
    const ay = u.pos.y + eyeHeight(u);
    const by = v.pos.y + eyeHeight(v) * .92;
    if (!g.world.hasLOS(u.pos.x, ay, u.pos.z, v.pos.x, by, v.pos.z)) continue;
    const bearing = Math.atan2(v.pos.x - u.pos.x, -(v.pos.z - u.pos.z));
    const ad = Math.abs(angleDiff(u.aimYaw ?? u.yaw, bearing));
    if (ad > 1.65 && d > 7 && u.alert < .4) continue;
    best = v; bestD = d;
  }
  return best;
}

function chooseObjective(g, u) {
  let best = null, score = -1e9;
  for (const o of g.world.objectives) {
    const d = dist(u.pos.x, u.pos.z, o.x, o.z);
    let s = -d;
    if (o.owner !== u.team) s += 30;
    if (o.contested > 0) s += 20;
    if (o.owner === u.team) s += 6;
    if (s > score) { score = s; best = o; }
  }
  return best;
}

function pickPatrol(g, u) {
  if (g.match.mode === 'domination') {
    const o = chooseObjective(g, u);
    if (o) return [o.x + rand(-2.4, 2.4), o.z + rand(-2.4, 2.4)];
  }
  // Team deathmatch: sweep toward the opposing spawn / centre.
  const dir = u.team === 'alpha' ? -1 : 1;
  if (Math.random() < .45) return [rand(-10, 10), dir * rand(6, 20)];
  const angle = rand(0, Math.PI * 2), radius = rand(4, 26);
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

function computePath(g, u, x, z) {
  const w = g.world;
  let path = w.findPath(u.pos.x, u.pos.z, x, z);
  if (!path || !path.length) path = [[x, z]];
  u.path = path;
  u.pathIndex = 0;
  u.pathGoal = [x, z];
}

function followPath(g, u, dt, speed) {
  const w = g.world;
  if (!u.path || !u.path.length) return false;
  let target = u.path[u.pathIndex];
  if (!target) return false;
  let d = dist(u.pos.x, u.pos.z, target[0], target[1]);
  while (d < 1.15 && u.pathIndex < u.path.length - 1) {
    u.pathIndex++;
    target = u.path[u.pathIndex];
    d = dist(u.pos.x, u.pos.z, target[0], target[1]);
  }
  if (!target) return false;
  let dx = target[0] - u.pos.x, dz = target[1] - u.pos.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  // Separation from other soldiers keeps paths from collapsing into a conga line.
  for (const v of g.units) {
    if (v === u || !v.alive) continue;
    const ox = u.pos.x - v.pos.x, oz = u.pos.z - v.pos.z;
    const o2 = ox * ox + oz * oz;
    if (o2 > 0.001 && o2 < 1.8) {
      dx += ox / Math.sqrt(o2) * (1.8 - o2) * .7;
      dz += oz / Math.sqrt(o2) * (1.8 - o2) * .7;
    }
  }
  const l2 = Math.hypot(dx, dz) || 1;
  dx /= l2; dz /= l2;
  const step = speed * dt;
  const [nx, nz] = w.resolveMovement(u.pos.x + dx * step, u.pos.z + dz * step, u.pos.x, u.pos.z, .34);
  const moved = Math.hypot(nx - u.pos.x, nz - u.pos.z);
  u.pos.x = nx; u.pos.z = nz;
  u.moveSpeed = moved / Math.max(dt, .001);
  if (moved < .008 && u.state !== 'coverHold') {
    u.stuck = (u.stuck || 0) + dt;
    if (u.stuck > 1.1) {
      u.pathTimer = 0;
      u.stuck = 0;
      u.path = null;
    }
  } else u.stuck = 0;
  if (moved > .002) {
    const desired = Math.atan2(dx, -dz);
    u.aimYaw = u.aimYaw + clamp(angleDiff(u.aimYaw, desired), -5.5 * dt, 5.5 * dt);
    u.aimPitch = expDamp(u.aimPitch || 0, 0, 6, dt);
  }
  return d > 1.3;
}

function aimAt(g, u, target, dt) {
  const dx = target.pos.x - u.pos.x;
  const dz = target.pos.z - u.pos.z;
  const dy = (target.pos.y + eyeHeight(target) * .8) - (u.pos.y + eyeHeight(u));
  const desiredYaw = Math.atan2(dx, -dz);
  const desiredPitch = Math.atan2(dy, Math.hypot(dx, dz));
  const turn = 6.5 + (u.alert || 0) * 6;
  u.aimYaw = u.aimYaw + clamp(angleDiff(u.aimYaw, desiredYaw), -turn * dt, turn * dt);
  u.aimPitch = expDamp(u.aimPitch || 0, desiredPitch, 7, dt);
}

function startReload(g, u) {
  if (u.reloading > 0) return;
  u.reloading = u.weapon.reload * (u.weapon.reload < 1.7 ? 1 : .9);
  u.reloadTime = u.reloading;
  u.roundsReloaded = false;
}

function updateReload(g, u, dt) {
  if (u.reloading <= 0) return;
  u.reloading -= dt;
  if (!u.roundsReloaded && u.reloading < u.reloadTime * .55) {
    u.roundsReloaded = true;
    if (dist(u.pos.x, u.pos.z, g.player.pos.x, g.player.pos.z) < 20 && u.alive) {
      g.audio.reload(2);
    }
  }
  if (u.reloading <= 0) {
    u.ammo = u.weapon.mag;
    u.reloading = 0;
  }
}

function updateFootsteps(g, u, dt) {
  if (!u.alive) return;
  const speed = u.moveSpeed || 0;
  if (speed < .45) return;
  u.stepTimer = (u.stepTimer || 0) - dt * (speed / 3.3);
  if (u.stepTimer <= 0) {
    u.stepTimer = .42;
    const d = dist(u.pos.x, u.pos.z, g.player.pos.x, g.player.pos.z);
    if (d < 19) g.audio.footstep(clamp(1 - d / 20, .08, .6), g.world.info.surface);
  }
}

function shoot(g, u, target) {
  if (u.fireCd > 0 || u.reloading > 0 || u.ammo <= 0 || !u.alive) return;
  if (!target.alive) return;
  const dx = target.pos.x - u.pos.x, dz = target.pos.z - u.pos.z;
  const distance = Math.hypot(dx, dz);
  if (distance > 88) return;
  const dx0 = Math.abs(angleDiff(u.aimYaw, Math.atan2(dx, -dz)));
  if (dx0 > .19) return;
  // Don't fire through a teammate.
  for (const v of g.units) {
    if (!v.alive || v === u || v === target || v.team !== u.team) continue;
    const t = g.world.hasLOS(u.pos.x, u.pos.y + eyeHeight(u), u.pos.z, v.pos.x, v.pos.y + eyeHeight(v), v.pos.z);
    if (t) {
      const dv = dist(u.pos.x, u.pos.z, v.pos.x, v.pos.z);
      if (dv < distance * .75) {
        const ang = Math.abs(angleDiff(u.aimYaw, Math.atan2(v.pos.x - u.pos.x, -(v.pos.z - u.pos.z))));
        if (ang < .11) return;
      }
    }
  }
  u.ammo--;
  const burst = u.weapon.auto ? 3 + Math.floor(Math.random() * 3) : 1;
  u.burstLeft = burst;
  u.fireCd = 60 / u.weapon.rpm;
  g.botFire(u, target);
  if (u.ammo <= 0) startReload(g, u);
}

export function updateAI(g, u, dt) {
  if (!u.alive) return;
  updateReload(g, u, dt);
  updateFootsteps(g, u, dt);
  u.think -= dt;
  u.stateTime += dt;
  u.fireCd = Math.max(0, u.fireCd - dt);
  u.alert = Math.max(0, (u.alert || 0) - dt * .35);
  u.stanceTarget = u.stance;
  u.moveSpeed = 0;

  // Acquire / retain target at a soldier-like reaction cadence.
  if (u.think <= 0) {
    u.think = .26 + Math.random() * .24;
    const found = nearestEnemy(g, u);
    if (found) {
      const wasTarget = u.target;
      u.target = found;
      u.lastSeen = found.pos;
      u.lastSeenTime = 0;
      u.visible = true;
      if (wasTarget !== found) u.acquired = 0;
    } else if (u.target && u.target.alive) {
      u.visible = false;
      u.lastSeenTime = (u.lastSeenTime || 0) + .3;
      if (u.lastSeenTime > 4.5) u.target = null;
    } else {
      u.target = null; u.visible = false;
    }

    if (u.alert > .2 && !u.target) {
      // Investigate the direction of incoming fire.
      if (u.lastSeen && u.state !== 'retreat') setState(g, u, 'search', 'alert');
    }

    if (u.target && u.visible) {
      u.acquired = (u.acquired || 0) + .4;
      const d = dist(u.pos.x, u.pos.z, u.target.pos.x, u.target.pos.z);
      if (u.health < 34 && u.state !== 'retreat' && u.stateTime > 1.0) {
        setState(g, u, 'retreat', 'critical');
        const cover = g.world.bestCover(u.pos.x, u.pos.z, u.target.pos.x, u.target.pos.z, 26);
        if (cover) computePath(g, u, cover.x, cover.z);
        else computePath(g, u, u.pos.x + (u.pos.x - u.target.pos.x), u.pos.z + (u.pos.z - u.target.pos.z));
      } else if (u.state === 'takeCover' && u.stateTime < 4.2) {
        // hold cover and return fire
      } else if (u.health < 66 && u.state !== 'retreat' && Math.random() < .45 && u.stateTime > 1.2) {
        const cover = g.world.bestCover(u.pos.x, u.pos.z, u.target.pos.x, u.target.pos.z, 19);
        if (cover) {
          setState(g, u, 'takeCover', 'suppressed');
          u.cover = cover;
          computePath(g, u, cover.x, cover.z);
        }
      } else if (d > 27) {
        if (u.state !== 'flank' || u.stateTime > 4.5) {
          setState(g, u, 'flank', 'advance');
          const ang = Math.atan2(u.pos.x - u.target.pos.x, u.pos.z - u.target.pos.z) + (Math.random() > .5 ? 1 : -1) * .75;
          const r = Math.max(8, d - 13);
          computePath(g, u, u.target.pos.x + Math.sin(ang) * r, u.target.pos.z + Math.cos(ang) * r);
        }
      } else {
        setState(g, u, 'attack', 'engage');
      }
    } else if (!u.target) {
      if (u.state !== 'patrol' && u.state !== 'capture' && u.state !== 'defend') {
        setState(g, u, 'patrol', 'sweep');
      }
      if (u.state === 'patrol') {
        if (!u.path || u.stateTime > 3.5) {
          const p = pickPatrol(g, u);
          computePath(g, u, p[0], p[1]);
          u.stateTime = 0;
        }
      } else if (u.state === 'search' && (!u.path || u.stateTime > 4.5)) {
        setState(g, u, 'patrol', 'sweep');
      }
    }
  }

  // Aim and fire.
  if (u.target && u.target.alive && u.visible) {
    aimAt(g, u, u.target, dt);
    const d = dist(u.pos.x, u.pos.z, u.target.pos.x, u.target.pos.z);
    const aligned = Math.abs(angleDiff(u.aimYaw, Math.atan2(u.target.pos.x - u.pos.x, -(u.target.pos.z - u.pos.z))));
    if (aligned < .16 && u.acquired > .4 && d < 86) shoot(g, u, u.target);
  } else if (u.lastSeen && u.state === 'search') {
    const desiredYaw = Math.atan2(u.lastSeen.x - u.pos.x, -(u.lastSeen.z - u.pos.z));
    u.aimYaw = u.aimYaw + clamp(angleDiff(u.aimYaw, desiredYaw), -3 * dt, 3 * dt);
  }

  // Behavior-specific locomotion.
  let speed = u.sprinting ? 5.6 : 3.75;
  let moving = false;
  switch (u.state) {
    case 'patrol': {
      if (u.path && u.stateTime < 4) {
        moving = followPath(g, u, dt, speed);
      }
      u.stanceTarget = 0;
      break;
    }
    case 'search': {
      if (u.lastSeen) {
        if (!u.path || u.pathTimer <= 0) {
          computePath(g, u, u.lastSeen.x + rand(-2,2), u.lastSeen.z + rand(-2,2));
          u.pathTimer = 2.5;
        }
        moving = followPath(g, u, dt, speed * .95);
      }
      u.pathTimer = (u.pathTimer || 0) - dt;
      u.stanceTarget = 0;
      break;
    }
    case 'flank': {
      if (!u.path) {
        if (u.target) computePath(g, u, u.target.pos.x + rand(-10,10), u.target.pos.z + rand(-10,10));
      }
      moving = followPath(g, u, dt, speed * 1.02);
      u.stanceTarget = 0;
      if (!u.path || (u.path && u.pathIndex >= u.path.length - 1 && u.stateTime > 1.5)) setState(g, u, 'attack', 'engage');
      break;
    }
    case 'takeCover': {
      if (u.cover) {
        const d = dist(u.pos.x, u.pos.z, u.cover.x, u.cover.z);
        if (d > 1.1 && u.stateTime < 3.6) {
          if (!u.path) computePath(g, u, u.cover.x, u.cover.z);
          moving = followPath(g, u, dt, speed * 1.12);
          u.stanceTarget = 0;
        } else {
          u.stanceTarget = 1;
          u.stance = 1;
          u.moveSpeed = 0;
          // Peek and suppress while crouched behind cover.
          if (u.target && u.target.alive && u.visible && u.fireCd <= 0 && u.acquired > .6) {
            aimAt(g, u, u.target, dt);
            shoot(g, u, u.target);
          }
          if (u.stateTime > 4.4) {
            setState(g, u, 'attack', 'press');
            u.stance = 0;
          }
        }
      } else {
        setState(g, u, 'attack', 'press');
      }
      break;
    }
    case 'retreat': {
      if (!u.path && u.target) {
        const cover = g.world.bestCover(u.pos.x, u.pos.z, u.target.pos.x, u.target.pos.z, 32);
        if (cover) computePath(g, u, cover.x, cover.z);
        else computePath(g, u, u.pos.x + (u.pos.x - u.target.pos.x) * .5, u.pos.z + (u.pos.z - u.target.pos.z) * .5);
      }
      moving = followPath(g, u, dt, speed * 1.15);
      u.stanceTarget = 0;
      if (u.stateTime > 2.2 && !u.visible && u.health < u.maxHealth) {
        u.health = Math.min(u.maxHealth, u.health + 8 * dt);
      }
      if (u.health > 57 || u.stateTime > 7.5) setState(g, u, 'attack', 'recovered');
      break;
    }
    case 'attack': {
      if (!u.target) { setState(g, u, 'patrol', 'sweep'); break; }
      const d = dist(u.pos.x, u.pos.z, u.target.pos.x, u.target.pos.z);
      if (d > 24) {
        if (!u.path || u.pathTimer <= 0) {
          computePath(g, u, u.target.pos.x + rand(-5,5), u.target.pos.z + rand(-5,5));
          u.pathTimer = 2.2;
        }
        moving = followPath(g, u, dt, speed);
      } else if (d < 5.5 && u.pathIndex >= (u.path?.length || 0) - 1) {
        // back away from breathing distance while keeping the gun up
        const dx = u.pos.x - u.target.pos.x, dz = u.pos.z - u.target.pos.z;
        const len = Math.hypot(dx, dz) || 1;
        const [nx, nz] = g.world.resolveMovement(u.pos.x + dx/len*2.4*dt, u.pos.z + dz/len*2.4*dt, u.pos.x, u.pos.z, .34);
        u.pos.x = nx; u.pos.z = nz; u.moveSpeed = 2.4;
      } else {
        // Strafe at engagement range.
        u.strafeTimer = (u.strafeTimer || 0) - dt;
        if (u.strafeTimer <= 0) {
          u.strafeTimer = .9 + Math.random() * 1.2;
          u.strafeDir = Math.random() > .5 ? 1 : -1;
        }
        const ang = Math.atan2(u.target.pos.x - u.pos.x, -(u.target.pos.z - u.pos.z)) + Math.PI / 2 * (u.strafeDir || 1);
        const [nx, nz] = g.world.resolveMovement(u.pos.x + Math.sin(ang) * 2.0 * dt, u.pos.z - Math.cos(ang) * 2.0 * dt, u.pos.x, u.pos.z, .34);
        const moved = dist(nx, nz, u.pos.x, u.pos.z);
        u.pos.x = nx; u.pos.z = nz; u.moveSpeed = moved / Math.max(dt,.001);
        moving = moved > .0005;
        if (moved < .0005) u.strafeDir *= -1;
      }
      u.stanceTarget = 0;
      u.pathTimer = (u.pathTimer || 0) - dt;
      break;
    }
    case 'capture':
    case 'defend': {
      if (!u.path) {
        const o = chooseObjective(g, u);
        if (o) computePath(g, u, o.x, o.z);
      }
      moving = followPath(g, u, dt, speed * .9);
      u.stanceTarget = u.visible ? 0 : 1;
      if (u.stateTime > 8) setState(g, u, 'patrol', 'sweep');
      break;
    }
    default:
      setState(g, u, 'patrol', 'sweep');
  }
  if (!u.visible) u.stance = u.stanceTarget;
  if (u.state !== 'takeCover' && u.state !== 'capture') {
    // Smoothly reset crouch state when moving.
    if (u.stanceTarget === 0) u.stance = 0;
  }
  u.walkPhase = (u.walkPhase || 0) + dt * (moving ? 9 * Math.min(1.4, u.moveSpeed / 3.5 + .45) : 0);
  u.yaw = u.aimYaw;
  if (u.ammo <= 0 && u.reloading <= 0) startReload(g, u);
}

export function alertBot(g, u, source, strength = 1) {
  if (!u.alive) return;
  u.alert = Math.min(1.6, (u.alert || 0) + strength);
  if (source) {
    u.lastSeen = { x: source.pos.x, y: source.pos.y, z: source.pos.z };
    if (!u.target) u.target = source;
    if (!u.visible && u.state === 'patrol') {
      u.aimYaw = Math.atan2(source.pos.x - u.pos.x, -(source.pos.z - u.pos.z));
    }
  }
}
