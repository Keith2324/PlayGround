// IRON VEIL — data-driven armory, progression-free by design.
import { clamp } from './math.js';

export const DEFAULT_SETTINGS = {
  // Controls & gameplay
  hipSens: 1.00,
  adsSens: 0.72,
  aimAccel: true,
  invertY: false,
  aimAssist: 'standard',
  autoSprint: true,
  autoFire: false,
  stanceMode: 'tap',
  gyro: false,
  hudOpacity: 0.82,
  hudScale: 1.00,
  // Audio & interface
  masterVol: 0.80,
  sfxVol: 0.85,
  footVol: 0.55,
  hitSound: true,
  hitFlash: true,
  damageNumbers: true,
  dynamicCrosshair: true,
  crosshairColor: '#c9ff3f',
  crosshairSize: 1.0,
  fov: 82,
  perfOverlay: false,
  // Graphics
  preset: 'medium',
  renderScale: 0.82,
  fpsCap: 60,
  shadows: 'medium',
  aa: 'fxaa',
  post: 'off',
  drawDistance: 85,
  detail: 0.82,
  autoOptimize: true,
};

export const GRAPHICS_PRESETS = {
  potato: { renderScale: 0.50, fpsCap: 30, shadows: 'off', aa: 'off', post: 'off', drawDistance: 48, detail: 0.38 },
  low: { renderScale: 0.68, fpsCap: 45, shadows: 'low', aa: 'off', post: 'off', drawDistance: 62, detail: 0.60 },
  medium: { renderScale: 0.82, fpsCap: 60, shadows: 'medium', aa: 'fxaa', post: 'off', drawDistance: 85, detail: 0.82 },
  high: { renderScale: 1.00, fpsCap: 60, shadows: 'high', aa: 'fxaa', post: 'full', drawDistance: 115, detail: 1.00 },
  ultra: { renderScale: 1.25, fpsCap: 120, shadows: 'high', aa: 'fxaa', post: 'full', drawDistance: 160, detail: 1.30 },
};

export const CROSSHAIR_COLORS = [
  { id: '#c9ff3f', name: 'ACID' },
  { id: '#ffffff', name: 'WHITE' },
  { id: '#ffb23e', name: 'AMBER' },
  { id: '#ff5c5c', name: 'RED' },
];

export const PRIMARY_WEAPONS = [
  {
    id: 'm4a1', name: 'M4A1 CARBINE', type: 'ASSAULT RIFLE', code: 'AR', country: 'US',
    damage: 32, rpm: 780, mag: 30, reserve: 180, reload: 2.15, adsTime: 0.24, bulletSpeed: 880,
    recoilV: 0.82, recoilH: 0.42, spreadHip: 2.4, spreadAds: 0.22, range: 80, mobility: 0.74,
    fireModes: ['AUTO', 'SEMI'], sound: 'rifle', auto: true, tracer: '#ffd77a',
    desc: 'Balanced 5.56 platform. The reference point for every engagement.',
  },
  {
    id: 'ak74', name: 'AK-74M', type: 'ASSAULT RIFLE', code: 'AR', country: 'RU',
    damage: 38, rpm: 620, mag: 30, reserve: 150, reload: 2.45, adsTime: 0.29, bulletSpeed: 820,
    recoilV: 1.22, recoilH: 0.62, spreadHip: 3.1, spreadAds: 0.31, range: 72, mobility: 0.69,
    fireModes: ['AUTO', 'SEMI'], sound: 'ak', auto: true, tracer: '#ffbf64',
    desc: 'Heavy-hitting 5.45. High vertical kick rewards controlled bursts.',
  },
  {
    id: 'mk18', name: 'MK18 CQB', type: 'COMPACT CARBINE', code: 'CQ', country: 'US',
    damage: 29, rpm: 850, mag: 25, reserve: 175, reload: 2.0, adsTime: 0.19, bulletSpeed: 840,
    recoilV: 0.9, recoilH: 0.5, spreadHip: 2.0, spreadAds: 0.28, range: 52, mobility: 0.86,
    fireModes: ['AUTO', 'SEMI'], sound: 'cqb', auto: true, tracer: '#ffdf93',
    desc: 'Short barrel, fast hands. Built to clear rooms and break contact.',
  },
  {
    id: 'scarh', name: 'SCAR-H', type: 'BATTLE RIFLE', code: 'BR', country: 'BE',
    damage: 45, rpm: 520, mag: 20, reserve: 120, reload: 2.7, adsTime: 0.31, bulletSpeed: 910,
    recoilV: 1.55, recoilH: 0.7, spreadHip: 3.4, spreadAds: 0.2, range: 105, mobility: 0.58,
    fireModes: ['AUTO', 'SEMI'], sound: 'battle', auto: true, tracer: '#ffcf60',
    desc: '7.62 NATO power. Two shots center mass change the fight.',
  },
  {
    id: 'mp5', name: 'MP5 TACTICAL', type: 'SUBMACHINE GUN', code: 'SMG', country: 'DE',
    damage: 26, rpm: 800, mag: 30, reserve: 180, reload: 1.9, adsTime: 0.17, bulletSpeed: 720,
    recoilV: 0.55, recoilH: 0.28, spreadHip: 1.6, spreadAds: 0.3, range: 38, mobility: 0.95,
    fireModes: ['AUTO', 'SEMI'], sound: 'smg', auto: true, tracer: '#ffe59d',
    desc: 'Light recoil, high mobility. Dominant inside 30 metres.',
  },
  {
    id: 'm24', name: 'M24 SNIPER', type: 'BOLT-ACTION', code: 'SR', country: 'US',
    damage: 98, rpm: 48, mag: 5, reserve: 40, reload: 3.1, adsTime: 0.42, bulletSpeed: 960,
    recoilV: 2.4, recoilH: 0.35, spreadHip: 6.8, spreadAds: 0.02, range: 180, mobility: 0.48,
    fireModes: ['BOLT'], sound: 'sniper', auto: false, tracer: '#fff2bd', scope: 4.5,
    desc: 'One shot, one decision. Slow cycle, punishing precision.',
  },
];

export const SECONDARY_WEAPONS = [
  {
    id: 'm9', name: 'M9 PISTOL', type: 'SIDEARM', code: 'PST', country: 'US',
    damage: 28, rpm: 320, mag: 15, reserve: 75, reload: 1.6, adsTime: 0.16, bulletSpeed: 640,
    recoilV: 0.65, recoilH: 0.3, spreadHip: 1.5, spreadAds: 0.45, range: 42, mobility: 1.15,
    fireModes: ['SEMI'], sound: 'pistol', auto: false, tracer: '#ffe6a6',
    desc: 'Reliable 9mm sidearm. Fast draw, surgical single shots.',
  },
  {
    id: 'g18', name: 'GLOCK-18 AUTO', type: 'MACHINE PISTOL', code: 'AP', country: 'AT',
    damage: 22, rpm: 1100, mag: 19, reserve: 95, reload: 1.7, adsTime: 0.15, bulletSpeed: 610,
    recoilV: 1.1, recoilH: 0.8, spreadHip: 2.8, spreadAds: 0.85, range: 32, mobility: 1.2,
    fireModes: ['AUTO', 'SEMI'], sound: 'machinepistol', auto: true, tracer: '#ffe6a6',
    desc: 'Full-auto sidearm. A last-ditch suppression tool.',
  },
  {
    id: 'knife', name: 'COMBAT KNIFE', type: 'MELEE', code: 'KNF', country: '—',
    damage: 68, rpm: 130, mag: 1, reserve: 0, reload: 0, adsTime: 0.1, bulletSpeed: 0,
    recoilV: 0, recoilH: 0, spreadHip: 0, spreadAds: 0, range: 2.1, mobility: 1.35,
    fireModes: ['MELEE'], sound: 'knife', auto: false, tracer: '#ffffff', melee: true,
    desc: 'Silent and lethal within arm’s reach. No ammo, no noise.',
  },
];

export const MUZZLES = [
  { id: 'suppressor', name: 'SUPPRESSOR', desc: 'Sound signature −62%. Muzzle flash nearly eliminated. Slight velocity loss.', stats: { sound: .38, flash: .08, range: .94, recoilV: 1.02, mobility: -.01 }, tag: 'STEALTH' },
  { id: 'compensator', name: 'COMPENSATOR', desc: 'Vertical recoil −20%. Horizontal −8%. Louder report.', stats: { recoilV: .8, recoilH: .92, sound: 1.14, flash: 1.05 }, tag: 'CONTROL' },
  { id: 'flashhider', name: 'FLASH HIDER', desc: 'Muzzle flash −78%. Recoil pattern marginally stabilized.', stats: { flash: .22, recoilV: .96, sound: 1.03 }, tag: 'CONCEAL' },
];

export const OPTICS = [
  { id: 'iron', name: 'IRON SIGHTS', desc: 'No magnification. Fastest ADS and widest peripheral vision.', zoom: 1.0, adsMul: 1.0, tag: 'SPEED' },
  { id: 'reddot', name: 'RED DOT REFLEX', desc: '1.2× clean dot. Fast target acquisition with open sight picture.', zoom: 1.2, adsMul: 1.04, tag: 'CQB' },
  { id: 'holo', name: '2× HOLOGRAPHIC', desc: '2× holo reticle. Balanced field of view for mid-range work.', zoom: 2.0, adsMul: 1.12, tag: 'MID' },
  { id: 'acog', name: '4× ACOG SCOPE', desc: '4× magnified optic with BDC reticle. Slow ADS, long-range dominance.', zoom: 4.0, adsMul: 1.32, tag: 'RANGE' },
];

export const UNDERBARRELS = [
  { id: 'vertgrip', name: 'VERTICAL FOREGRIP', desc: 'Vertical recoil −14%. Horizontal −6%. ADS −6%.', stats: { recoilV: .86, recoilH: .94, ads: 1.06, mobility: -.01 }, tag: 'CONTROL' },
  { id: 'angled', name: 'ANGLED GRIP', desc: 'ADS speed +9%. Vertical recoil −6%.', stats: { recoilV: .94, ads: .91, mobility: .01 }, tag: 'AGILITY' },
  { id: 'extmag', name: 'EXTENDED 45-RND MAG', desc: 'Magazine +15 rounds. Reload +18%. Mobility −4%.', stats: { mag: 15, reload: 1.18, mobility: -.04 }, tag: 'VOLUME' },
  { id: 'fastmag', name: 'FAST-MAG QUICK RELOAD', desc: 'Reload time −27%. Magazine −3 rounds.', stats: { reload: .73, mag: -3 }, tag: 'TEMPO' },
];

export const CAMOS = [
  { id: 'matte', name: 'MATTE BLACK', desc: 'Low-reflection carbon finish.', weapon: '#252a27', gear: '#202522', tag: 'STEALTH' },
  { id: 'desert', name: 'DESERT TAN', desc: 'Arid-environment concealment.', weapon: '#8b7752', gear: '#877453', tag: 'ARID' },
  { id: 'woodland', name: 'WOODLAND DIGITAL', desc: 'Digitized forest breakup pattern.', weapon: '#46533b', gear: '#3c4934', tag: 'FOREST' },
  { id: 'arctic', name: 'ARCTIC WHITE', desc: 'High-albedo snow camouflage.', weapon: '#b8c0b7', gear: '#aab3aa', tag: 'COLD' },
];

export const GEAR = [
  { id: 'helmet', name: 'OPS-CORE HELMET', desc: 'Ballistic head protection. −8% headshot damage taken.', stats: { armor: .08, mobility: -.01 }, tag: 'ARMOR' },
  { id: 'boonie', name: 'BOONIE HAT', desc: 'Light cover. +4% mobility. No ballistic protection.', stats: { mobility: .04 }, tag: 'LIGHT' },
  { id: 'plate', name: 'HEAVY PLATE CARRIER', desc: '+25 max health, −7% movement speed. Front plates stop rifle rounds.', stats: { health: 25, mobility: -.07 }, tag: 'HEAVY' },
  { id: 'recon', name: 'LIGHT RECON RIG', desc: '−15% reload time, +8% mobility. Minimal armor.', stats: { reload: .85, mobility: .08 }, tag: 'RECON' },
  { id: 'ghillie', name: 'GHILLIE MANTLE', desc: 'AI detection range −28%. Movement noise reduced.', stats: { stealth: .28, mobility: -.03 }, tag: 'STEALTH' },
  { id: 'nvg', name: 'NIGHT-VISION GOGGLES', desc: 'Green phosphor night vision. Digital zoom in low light.', stats: { nv: 1, mobility: -.02 }, tag: 'NIGHT' },
];

export const MAPS = [
  {
    id: 'urban', name: 'URBAN COMPOUND', subtitle: 'TIGHT CQB // 3 LANES',
    desc: 'Three-story tenements, choke-point alleys and a central courtyard. Frags and footstep discipline win.',
    size: '72 × 72 M', lanes: 'CQB', palette: ['#3b403c', '#7d765f'], time: 'DAY',
  },
  {
    id: 'desert', name: 'DESERT OUTPOST', subtitle: 'MID-RANGE // OPEN SIGHTLINES',
    desc: 'A fortified logistics hub in the dunes. Long approaches, low walls and one lethal central tower.',
    size: '88 × 88 M', lanes: 'MID', palette: ['#b8a173', '#7d623f'], time: 'DUSK',
  },
  {
    id: 'pine', name: 'PINE FOREST', subtitle: 'FLANKING // DENSE COVER',
    desc: 'Cold woodland with a logging cabin and broken ridgeline. Sound is your biggest liability.',
    size: '84 × 84 M', lanes: 'FLANK', palette: ['#34402f', '#6c7254'], time: 'DAWN',
  },
  {
    id: 'shipyard', name: 'CARGO SHIPYARD', subtitle: 'VERTICALITY // CONTAINER MAZE',
    desc: 'Stacked containers, gantries and warehouse interiors. Sightlines change every ten metres.',
    size: '80 × 80 M', lanes: 'VERTICAL', palette: ['#3f4a50', '#7d6248'], time: 'NIGHT',
  },
];

export const LIGHTING = [
  { id: 'day', name: 'DAY', desc: 'CLEAR VISIBILITY', a: '#83a5b8', b: '#e5d7b0' },
  { id: 'dusk', name: 'DUSK', desc: 'LOW SUN / LONG SHADOWS', a: '#c07a47', b: '#353b53' },
  { id: 'night', name: 'NIGHT', desc: 'LOW LIGHT / NV OPTIONAL', a: '#101d2b', b: '#4f5b72' },
  { id: 'fog', name: 'HEAVY FOG', desc: 'SHORT VISIBILITY', a: '#a8b1ad', b: '#626c68' },
];

export const DEFAULT_LOADOUT = {
  primary: 'm4a1',
  secondary: 'm9',
  muzzle: 'suppressor',
  optic: 'reddot',
  mag: 'angled',
  camo: 'matte',
  gear: 'helmet',
  map: 'urban',
  lighting: 'day',
};

export const DEFAULT_MATCH = {
  mode: 'domination',
  friendlyFire: false,
  scoreLimit: 50,
  roundTime: 360,
  singlePlayer: true,
};

export function getItem(list, id) { return list.find(v => v.id === id) || list[0]; }

export function computeLoadout(loadout) {
  const base = { ...getItem(PRIMARY_WEAPONS, loadout.primary) };
  const muzzle = getItem(MUZZLES, loadout.muzzle);
  const optic = getItem(OPTICS, loadout.optic);
  const mag = getItem(UNDERBARRELS, loadout.mag);
  const gear = getItem(GEAR, loadout.gear);
  const camo = getItem(CAMOS, loadout.camo);
  const secondary = { ...getItem(SECONDARY_WEAPONS, loadout.secondary) };

  const ms = muzzle.stats || {}, gs = gear.stats || {}, mags = mag.stats || {};
  const w = { ...base };
  w.recoilV *= (ms.recoilV || 1) * (mags.recoilV || 1);
  w.recoilH *= (ms.recoilH || 1) * (mags.recoilH || 1);
  w.spreadHip *= 1 / (1 + (optic.zoom - 1) * .08);
  w.adsTime *= optic.adsMul * (mags.ads || 1);
  w.range *= (ms.range || 1);
  w.mobility += (mags.mobility || 0);
  w.mag = Math.max(1, base.mag + (mags.mag || 0));
  w.reserve = Math.round(base.reserve * (w.mag / base.mag));
  w.reload *= (mags.reload || 1) * (gs.reload || 1);
  w.soundRadius = ms.sound || 1;
  w.flash = ms.flash || 1;
  w.zoom = optic.zoom;
  w.opticName = optic.name;
  w.muzzleName = muzzle.name;
  w.magName = mag.name;
  w.camoColor = camo.weapon;
  w.gearColor = camo.gear;
  w.maxHealth = 100 + (gs.health || 0);
  w.moveMul = 1 + (gs.mobility || 0) + (w.mobility - base.mobility);
  w.stealth = gs.stealth || 0;
  w.armor = gs.armor || 0;
  w.nv = !!gs.nv;
  w.gearId = gear.id;
  w.gearName = gear.name;
  w.camoId = camo.id;

  const s = { ...secondary };
  s.maxHealth = w.maxHealth;
  s.moveMul = w.moveMul;
  s.stealth = w.stealth;
  s.armor = w.armor;
  s.camoColor = camo.weapon;
  s.gearColor = camo.gear;

  const stat = {
    mobility: clamp(36 + w.mobility * 54, 8, 98),
    control: clamp(105 - (w.recoilV * 32 + w.recoilH * 22), 12, 98),
    range: clamp(w.range * .74, 10, 98),
    power: clamp(w.damage * 2.05 + (w.rpm / 80), 16, 99),
  };
  return { primary: w, secondary: s, gear, optic, muzzle, mag, camo, stats: stat };
}

export function makeDefaultLoadout() { return { ...DEFAULT_LOADOUT }; }
export function makeDefaultMatch() { return { ...DEFAULT_MATCH }; }

/* Simple vector silhouettes used on cards. Kept inline so the game has zero assets. */
export const ICONS = {
  rifle: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 39h18l8-9h38l12 4h25l4-4h20v8h-16l-9 6H75l-5 8H55l-2-8H37l-7 16H18l8-16H8z"/><path d="M55 30v-8h22v8M78 39l8 15h12l-3-15" opacity=".8"/><path d="M124 34h22M131 29v10" opacity=".45"/></svg>`,
  smg: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M16 38h24l7-7h38l9 3h28v8h-23l-6 6H67l-4 7H48l-1-7H35l-7 15H17l8-15H16z"/><path d="M70 31v-7h19v7M56 38l8 17h10l-3-17" opacity=".8"/></svg>`,
  sniper: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M7 39h24l10-8h42l35 2v8h-26l-8 5H73l-4 8H56l-3-8H36l-8 16H18l9-16H7z"/><path d="M72 30V22h36v8M80 22V15h20v7M63 39l7 17h12l-3-17" opacity=".8"/><path d="M128 29h17M136 29v-7" opacity=".55"/></svg>`,
  pistol: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M46 22h62l10 8v10H84l-6 25H55l6-25H46z"/><path d="M70 40h20M89 16v6h18" opacity=".7"/></svg>`,
  knife: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M24 54L121 14l15 4-81 41-18 8-13-13z"/><path d="M38 49l13 13M24 54l-8 8 10 4 6-7" opacity=".8"/></svg>`,
  suppressor: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="38" y="28" width="72" height="15" rx="7"/><path d="M110 30h18v11h-18M38 31h-14v9h14M53 28v15M67 28v15M81 28v15M95 28v15" opacity=".7"/></svg>`,
  compensator: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M42 31h64v9H42zM106 28h15l6 7-6 8h-15zM42 35H26"/><path d="M112 28v15M120 30v11M76 31v-9M76 40v10" opacity=".7"/></svg>`,
  flashhider: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M42 31h53v9H42zM95 29h17l12-7v27l-12-8H95z" opacity=".9"/><path d="M42 35H25M64 31v-8M78 31v-8" opacity=".6"/></svg>`,
  optic: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="80" cy="35" r="19"/><circle cx="80" cy="35" r="7" opacity=".6"/><path d="M61 35H44M116 35h17M80 16V8M80 54v8M98 17l6-8" opacity=".8"/></svg>`,
  grip: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M33 20h80v10H61l16 30H61L43 41l-6 19H23z"/><path d="M113 25h18M113 31h12" opacity=".55"/></svg>`,
  mag: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M56 12h48v11H87l7 39H62L49 23h7z"/><path d="M61 30h35M64 41h29M67 52h23" opacity=".65"/></svg>`,
  camo: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2"><rect x="36" y="10" width="88" height="50"/><path d="M43 21c15-8 21 8 34 1s17 4 28-2M45 39c12-7 18 7 29 1s18 5 30-1M53 54c10-4 16 2 24-1s14 3 22-1" opacity=".55"/></svg>`,
  helmet: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M40 43c0-24 15-34 40-34s40 10 40 34H40zM48 43v11h12V43M100 43v11h12V43"/><path d="M64 43h32" opacity=".5"/></svg>`,
  vest: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M52 12h56l7 14-10 31H55L45 26z"/><path d="M52 12l14 9h28l14-9M61 31h38v17H61z" opacity=".65"/></svg>`,
  map: `<svg viewBox="0 0 160 70" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M18 16l38-8 48 10 38-8v44l-38 8-48-10-38 8z"/><path d="M56 8v52M104 18v52M18 30h38M104 34h38M56 44h48" opacity=".45"/><circle cx="82" cy="35" r="4" fill="currentColor" stroke="none"/></svg>`,
};
