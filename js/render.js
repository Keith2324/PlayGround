// IRON VEIL — per-frame scene assembly for the custom WebGL2 renderer.
import { Batch } from './gl.js';
import { drawUnitModel, drawFirstPersonWeapon } from './models.js';
import { clamp } from './math.js';

const dynamic = new Batch(true);
const viewmodel = new Batch(true);

const ALPHA = [0.34, 0.78, 1.0];
const BRAVO = [1.0, 0.36, 0.30];
const NEUTRAL = [0.83, 0.77, 0.49];

const STUDIO_ENV = {
  sunDir: [-0.32, 0.86, 0.4],
  sunColor: [0.72, 0.95, 0.58],
  ambient: [0.10, 0.15, 0.12],
  groundAmbient: [0.025, 0.04, 0.032],
  skyTop: [0.006, 0.014, 0.010],
  skyHorizon: [0.035, 0.058, 0.044],
  fogColor: [0.018, 0.032, 0.025],
  fogDensity: 0.014,
  clouds: 0.0,
  fogAmount: 0.12,
  night: 0.75,
  exposure: 1.08,
};

export function renderGame(g) {
  const inMatch = g.mode === 'match' || g.mode === 'score';
  const inLoadout = g.mode === 'loadout';
  const world = inMatch ? g.world : g.previewWorld;

  dynamic.clear();
  viewmodel.clear();

  let worldBatch = null;
  let env = STUDIO_ENV;
  if (inLoadout) {
    worldBatch = g.studioBatch;
  } else if (world) {
    worldBatch = world.batch;
    env = world.env || STUDIO_ENV;
  }

  const time = g.matchElapsed || g.menuTime || 0;

  if (inLoadout) {
    if (g.previewUnit) drawUnitModel(dynamic, g.previewUnit, time, { thirdPerson: true });
  } else if (inMatch) {
    for (const u of g.units) {
      if (!u.alive) continue;
      if (u.isPlayer && !g.thirdPerson) continue;
      drawUnitModel(dynamic, u, time, {});
    }
    // Objective presence rings.
    if (world) {
      for (const o of world.objectives) {
        const col = o.owner === 'alpha' ? ALPHA : o.owner === 'bravo' ? BRAVO : NEUTRAL;
        const pulse = 0.5 + 0.5 * Math.sin(time * 2.1 + o.x * 0.3);
        dynamic.addRing(o.x, 0.12, o.z, 2.72 + pulse * 0.14, 0.055, 30, col, 0.3 + pulse * 0.18);
        if (o.progress > 0.015) {
          const pcol = o.capTeam === 'bravo' ? BRAVO : o.capTeam === 'alpha' ? ALPHA : NEUTRAL;
          dynamic.addRing(o.x, 0.145, o.z, 2.98, 0.035, 30, pcol, 0.18 + o.progress * 0.25);
        }
      }
    }
    // Live grenades.
    for (const gr of g.grenades) {
      dynamic.addSphere(gr.pos[0], gr.pos[1], gr.pos[2], 0.085, [0.16, 0.20, 0.15], 6, 4, 0.05);
    }
    // Tracers and brass.
    g.effects.draw(dynamic);
  } else {
    for (const u of g.previewUnits) drawUnitModel(dynamic, u, time, {});
    g.effects.draw(dynamic);
  }

  // First-person weapon model.
  const p = g.player;
  if (inMatch && g.matchActive && p?.alive && !g.thirdPerson && g.computed) {
    const w = g.activeWeapon;
    const ads = clamp(p.adsAmount || 0, 0, 1);
    const state = {
      adsAmount: ads,
      kick: clamp((p.recoilPitch || 0) * 2.6 + (g.viewKick || 0) * 0.55, -0.2, 1.1),
      swayX: clamp((g.lookVelX || 0) * 0.00022, -0.035, 0.035),
      swayY: clamp((g.lookVelY || 0) * 0.00018, -0.025, 0.025),
      bob: Math.sin((p.walkPhase || 0) * 2) * 0.014 * Math.min(1, (p.moveSpeed || 0) / 6) * (1 - ads * 0.82),
      flash: g.muzzleFlash > 0 ? clamp(g.muzzleFlash * 15, 0, 1.25) : 0,
    };
    const loadout = {
      camoColor: g.computed.camo?.weapon || '#252a27',
      gearColor: g.computed.camo?.gear || '#202522',
      muzzle: g.loadout?.muzzle,
      optic: g.loadout?.optic,
    };
    const res = drawFirstPersonWeapon(viewmodel, g.camera, w, loadout, state);
    if (res?.muzzle) {
      g.playerMuzzle = res.muzzle;
      g.playerMuzzleWeapon = w;
    }
  }

  const particles = g.effects.buildArray(1);
  g.renderer.renderScene({
    world: worldBatch,
    units: dynamic,
    viewmodel,
    particles,
    env,
    camera: g.camera,
    damage: clamp(g.damageOverlay || 0, 0, 1),
    nv: !!g.nvActive,
    castShadows: inLoadout || inMatch ? true : g.settings?.shadows !== 'off',
  });
}
