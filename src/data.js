export const WEAPONS = {
  m4a1: {
    id: 'm4a1', name: 'M4A1', codename: 'VANGUARD', cls: 'ASSAULT RIFLE', fire: 'AUTO',
    note: 'Reliable 5.56 platform. Balanced damage and control at mid range.',
    base: { damage: 32, rpm: 760, mag: 30, reserve: 180, range: 58, ads: 0.25, reload: 2.05, mobility: 88, control: 64, accuracy: 72, recoil: 1.0, spread: 1.0, zoom: 1.35 },
    model: { len: 0.34, barrel: 0.30, stock: 'tactical', mag: 'stanag', color: '#3a3f38' }
  },
  ak12: {
    id: 'ak12', name: 'AK-12', codename: 'BRUTE', cls: 'ASSAULT RIFLE', fire: 'AUTO',
    note: 'Heavy-hitting 7.62 platform. Harder recoil, exceptional stopping power.',
    base: { damage: 41, rpm: 610, mag: 30, reserve: 150, range: 62, ads: 0.29, reload: 2.35, mobility: 81, control: 49, accuracy: 63, recoil: 1.35, spread: 1.15, zoom: 1.3 },
    model: { len: 0.36, barrel: 0.32, stock: 'fixed', mag: 'banana', color: '#463b2f' }
  },
  mp5: {
    id: 'mp5', name: 'MP5', codename: 'WASP', cls: 'SUBMACHINE GUN', fire: 'AUTO',
    note: 'High cyclic rate CQB platform. Fast handling and tight hipfire.',
    base: { damage: 24, rpm: 920, mag: 30, reserve: 210, range: 30, ads: 0.18, reload: 1.85, mobility: 100, control: 71, accuracy: 66, recoil: 0.72, spread: 0.9, zoom: 1.25 },
    model: { len: 0.28, barrel: 0.18, stock: 'skeleton', mag: 'banana', color: '#31342f' }
  },
  hdr: {
    id: 'hdr', name: 'HDR', codename: 'LONGSHOT', cls: 'SNIPER RIFLE', fire: 'BOLT',
    note: 'Bolt-action .338 magnum. One-shot upper torso at any range.',
    base: { damage: 128, rpm: 48, mag: 5, reserve: 35, range: 140, ads: 0.52, reload: 3.1, mobility: 58, control: 42, accuracy: 90, recoil: 2.4, spread: 1.6, zoom: 4.6 },
    model: { len: 0.42, barrel: 0.52, stock: 'sniper', mag: 'box', color: '#34392f', bolt: true }
  }
};

export const WEAPON_ORDER = ['m4a1', 'ak12', 'mp5', 'hdr'];

export const CATEGORIES = [
  { id: 'optic', name: 'OPTIC', short: 'OPT', icon: '◎' },
  { id: 'muzzle', name: 'MUZZLE', short: 'MZL', icon: '◄' },
  { id: 'barrel', name: 'BARREL', short: 'BRL', icon: '═' },
  { id: 'underbarrel', name: 'UNDERBARREL', short: 'UND', icon: '⌐' },
  { id: 'magazine', name: 'MAGAZINE', short: 'MAG', icon: '▮' },
  { id: 'stock', name: 'STOCK', short: 'STK', icon: '▬' },
  { id: 'grip', name: 'REAR GRIP', short: 'GRP', icon: '◤' },
  { id: 'laser', name: 'LASER', short: 'LSR', icon: '✳' },
  { id: 'camo', name: 'CAMO', short: 'CAM', icon: '▩' }
];

const A = (id, cat, name, desc, stats, extra = {}) => ({ id, cat, name, desc, stats, ...extra });

export const ATTACHMENTS = [
  // OPTICS (6)
  A('optic-reflex', 'optic', 'REFLEX SIGHT', 'Open red-dot housing with a crisp 1.5× picture. Fast target acquisition.', { accuracy: 5, ads: 0.04, zoom: 1.5 }, { visual: 'reflex', tags: ['+ACCURACY', '1.5×'] }),
  A('optic-holo', 'optic', 'HOLO COMBAT', 'Square holographic reticle. Clean sight picture with a wider window.', { accuracy: 7, ads: 0.07, zoom: 1.75 }, { visual: 'holo', tags: ['+ACCURACY', '1.75×'] }),
  A('optic-acog', 'optic', 'ACOG 4×', 'Prism optic with illuminated chevron. Dominates mid-to-long sightlines.', { accuracy: 12, range: 0.12, ads: 0.16, zoom: 4 }, { visual: 'acog', tags: ['+RANGE', '4×', '-ADS'] }),
  A('optic-thermal', 'optic', 'THERMAL 2.5×', 'Thermal imaging optic. Cuts through dust, smoke and low light.', { accuracy: 9, ads: 0.2, zoom: 2.5 }, { visual: 'thermal', tags: ['+ACCURACY', '2.5×', '-ADS'] }),
  A('optic-sniper', 'optic', 'VALKYRIE 8×', 'Long-range precision glass with a mill-dot reticle.', { accuracy: 16, range: 0.22, ads: 0.3, zoom: 8 }, { visual: 'sniper', tags: ['+RANGE', '8×', '--ADS'] }),
  A('optic-canted', 'optic', 'CANTED MICRO', 'Angled micro red dot for rapid transitions at close range.', { accuracy: 4, ads: -0.04, mobility: 2, zoom: 1.35 }, { visual: 'canted', tags: ['+MOBILITY', '+ADS'] }),

  // MUZZLES (6)
  A('muzzle-suppressor', 'muzzle', 'SUPPRESSOR', 'Sound-suppressed barrel device. Hides your muzzle flash from the minimap.', { range: 0.08, control: 7, accuracy: 3, ads: 0.05, suppressed: true }, { visual: 'suppressor', tags: ['+CONTROL', 'SUPPRESSED'] }),
  A('muzzle-monolithic', 'muzzle', 'MONOLITHIC SUPP', 'Oversized integrated suppressor. Maximum signature reduction.', { range: 0.16, control: 10, accuracy: 5, ads: 0.12, mobility: -4, suppressed: true }, { visual: 'suppressor-long', tags: ['+RANGE', 'SUPPRESSED'] }),
  A('muzzle-compensator', 'muzzle', 'COMPENSATOR', 'Redirects gas to flatten vertical climb during automatic fire.', { control: 13, accuracy: 4, ads: 0.03 }, { visual: 'compensator', tags: ['+CONTROL'] }),
  A('muzzle-brake', 'muzzle', 'MUZZLE BRAKE', 'Aggressive side-vented brake. Tames heavy recoil at a signature cost.', { control: 16, accuracy: 2, ads: 0.02 }, { visual: 'brake', tags: ['++CONTROL'] }),
  A('muzzle-flash', 'muzzle', 'FLASH HIDER', 'Four-prong flash hider. Keeps the sight picture clear in low light.', { control: 6, accuracy: 5 }, { visual: 'flashhider', tags: ['+ACCURACY'] }),
  A('muzzle-breacher', 'muzzle', 'BREACHER DEVICE', 'Stand-off muzzle cap tuned for door work. Stiffens the barrel.', { damage: 0.04, control: 8, mobility: -2 }, { visual: 'breacher', tags: ['+DAMAGE', '+CONTROL'] }),

  // BARRELS (5)
  A('barrel-ranger', 'barrel', 'RANGER 16"', 'Extended cold-hammer forged barrel. Velocity and reach at a handling cost.', { range: 0.22, damage: 0.05, control: 4, mobility: -5, ads: 0.05 }, { visual: 'long', tags: ['+RANGE', '+DAMAGE', '-MOBILITY'] }),
  A('barrel-commando', 'barrel', 'COMMANDO 14.5"', 'Mid-length barrel. The balanced workhorse configuration.', { range: 0.08, control: 2, mobility: 1 }, { visual: 'mid', tags: ['BALANCED'] }),
  A('barrel-short', 'barrel', 'CQB 10.5"', 'Short barrel for aggressive room clearing. Loses velocity, gains speed.', { range: -0.22, mobility: 9, ads: -0.1, control: -4, spread: 0.12 }, { visual: 'short', tags: ['+MOBILITY', '-RANGE'] }),
  A('barrel-heavy', 'barrel', 'HEAVY 18"', 'Bull profile barrel. Barely moves between shots.', { range: 0.18, control: 12, accuracy: 5, mobility: -8, ads: 0.1 }, { visual: 'heavy', tags: ['+CONTROL', '--MOBILITY'] }),
  A('barrel-sniper', 'barrel', 'PRECISION 20"', 'Match-grade fluted barrel with an extended handguard.', { range: 0.32, damage: 0.08, accuracy: 8, control: 6, mobility: -10, ads: 0.15 }, { visual: 'precision', tags: ['++RANGE', '-MOBILITY'] }),

  // UNDERBARREL (5)
  A('under-vertical', 'underbarrel', 'VERTICAL GRIP', 'Standard vertical foregrip. Pulls the muzzle down out of recoil.', { control: 12, accuracy: 4, mobility: -2 }, { visual: 'vertical', tags: ['+CONTROL'] }),
  A('under-angled', 'underbarrel', 'ANGLED GRIP', 'Angled foregrip for a natural wrist angle and faster transitions.', { control: 7, accuracy: 6, mobility: 2 }, { visual: 'angled', tags: ['+ACCURACY'] }),
  A('under-bipod', 'underbarrel', 'BIPOD', 'Deployable bipod. Prone or rested shots become laser-stable.', { control: 18, accuracy: 10, mobility: -8, ads: 0.1 }, { visual: 'bipod', tags: ['++CONTROL', '-MOBILITY'] }),
  A('under-rubber', 'underbarrel', 'RUBBER GRIP', 'Tacky rubber sleeve. Improves grip in wet or dusty conditions.', { control: 9, accuracy: 3, mobility: 1 }, { visual: 'rubber', tags: ['+CONTROL'] }),
  A('under-grenade', 'underbarrel', '40MM LAUNCHER', 'Single-shot smoke launcher tube. Adds heft and utility.', { control: 4, mobility: -9, ads: 0.08 }, { visual: 'launcher', tags: ['UTILITY', '-MOBILITY'] }),

  // MAGAZINES (5)
  A('mag-extended', 'magazine', 'EXTENDED 45', 'Extended 45-round magazine. More uptime between reloads.', { mag: 15, mobility: -3, reload: 0.1 }, { visual: 'extended', tags: ['+CAPACITY', '-MOBILITY'] }),
  A('mag-fast', 'magazine', 'FAST MAG', 'Optimized spring and flared well for rapid reloads.', { reload: -0.2, mobility: 2 }, { visual: 'fast', tags: ['++RELOAD'] }),
  A('mag-drum', 'magazine', 'DRUM 60', 'Sixty-round drum. Heavy, but it keeps the trigger down.', { mag: 30, mobility: -9, reload: 0.28, control: -3 }, { visual: 'drum', tags: ['++CAPACITY', '--MOBILITY'] }),
  A('mag-light', 'magazine', 'LIGHT 25', 'Lightweight 25-round magazine for speed and control.', { mag: -5, mobility: 6, reload: -0.08 }, { visual: 'light', tags: ['+MOBILITY'] }),
  A('mag-incendiary', 'magazine', 'AP 30', 'Armor-piercing 30-round load. Extra damage against heavy targets.', { damage: 0.07, mobility: -1, control: -2 }, { visual: 'stanag', tags: ['+DAMAGE'] }),

  // STOCKS (5)
  A('stock-tactical', 'stock', 'TACTICAL STOCK', 'Adjustable carbine stock. Stable and controllable.', { control: 8, accuracy: 3, ads: -0.03 }, { visual: 'tactical', tags: ['+CONTROL'] }),
  A('stock-skeleton', 'stock', 'SKELETON STOCK', 'Lightweight wire stock. Trades stability for snap ADS.', { mobility: 6, ads: -0.12, control: -5 }, { visual: 'skeleton', tags: ['++ADS', '-CONTROL'] }),
  A('stock-none', 'stock', 'NO STOCK', 'Bare buffer tube. Maximum mobility, punishing recoil.', { mobility: 11, ads: -0.18, control: -13, spread: 0.15 }, { visual: 'none', tags: ['++MOBILITY', '--CONTROL'] }),
  A('stock-grenadier', 'stock', 'GRENADIER STOCK', 'Heavy padded stock with a cheek riser. Rock-solid.', { control: 14, accuracy: 6, mobility: -5, ads: 0.06 }, { visual: 'grenadier', tags: ['++CONTROL', '-MOBILITY'] }),
  A('stock-sniper', 'stock', 'PRECISION STOCK', 'Tool-less adjustable sniper stock with a monopod.', { control: 16, accuracy: 9, mobility: -7, ads: 0.1 }, { visual: 'sniper', tags: ['++CONTROL', '--MOBILITY'] }),

  // REAR GRIPS (4)
  A('grip-stippled', 'grip', 'STIPPLED GRIP', 'Textured pistol grip. Better control under sustained fire.', { control: 7, accuracy: 3 }, { visual: 'stippled', tags: ['+CONTROL'] }),
  A('grip-granulated', 'grip', 'GRANULATED GRIP', 'Aggressive granulate tape. Improves recoil recovery.', { control: 5, accuracy: 5 }, { visual: 'granulated', tags: ['+ACCURACY'] }),
  A('grip-rubberized', 'grip', 'RUBBERIZED GRIP', 'Soft polymer grip that keeps the weapon planted.', { control: 4, mobility: 2 }, { visual: 'rubberized', tags: ['+CONTROL', '+MOBILITY'] }),
  A('grip-heavy', 'grip', 'HEAVY GRIP', 'Weighted grip core. Reduces muzzle rise at the cost of speed.', { control: 10, mobility: -3 }, { visual: 'heavy', tags: ['++CONTROL', '-MOBILITY'] }),

  // LASERS (4)
  A('laser-tactical', 'laser', 'TACTICAL LASER', 'Visible aiming laser. Tightens hipfire significantly.', { accuracy: 6, spread: -0.15, mobility: 1 }, { visual: 'laser', tags: ['+HIPFIRE'] }),
  A('laser-ir', 'laser', 'IR LASER', 'Infrared designator visible only through night optics.', { accuracy: 9, spread: -0.2, ads: 0.02 }, { visual: 'laser-ir', tags: ['+ACCURACY'] }),
  A('laser-light', 'laser', 'FLASHLIGHT', 'High-output weapon light. Blinds close-range attackers.', { accuracy: 2, mobility: 1 }, { visual: 'light', tags: ['UTILITY'] }),
  A('laser-combo', 'laser', 'LASER / LIGHT COMBO', 'Combined visible laser and 800-lumen light module.', { accuracy: 5, spread: -0.1, mobility: -1 }, { visual: 'combo', tags: ['+HIPFIRE', 'UTILITY'] }),

  // CAMO (8) — cosmetic
  A('camo-desert', 'camo', 'DESERT DPM', 'Disruptive desert pattern. Standard issue for arid theaters.', {}, { camo: 'desert', tags: ['COSMETIC'] }),
  A('camo-urban', 'camo', 'URBAN HEX', 'Digital grey hex pattern tuned for concrete and shadow.', {}, { camo: 'urban', tags: ['COSMETIC'] }),
  A('camo-woodland', 'camo', 'WOODLAND', 'Classic four-color woodland breakup.', {}, { camo: 'woodland', tags: ['COSMETIC'] }),
  A('camo-black', 'camo', 'NIGHT OPS', 'Matte black finish with zero reflective surfaces.', {}, { camo: 'black', tags: ['COSMETIC'] }),
  A('camo-arctic', 'camo', 'ARCTIC', 'High-albedo snow camouflage with grey disruption.', {}, { camo: 'arctic', tags: ['COSMETIC'] }),
  A('camo-blood', 'camo', 'BLOODLINE', 'Field-worn red and charcoal finish. Limited run.', {}, { camo: 'blood', tags: ['COSMETIC'] }),
  A('camo-gold', 'camo', 'GILDED', 'Polished gold plating. Loud on purpose.', {}, { camo: 'gold', tags: ['COSMETIC'] }),
  A('camo-digital', 'camo', 'DIGITAL GHOST', 'Fine-grained grey pixel camouflage.', {}, { camo: 'digital', tags: ['COSMETIC'] })
];

export const CATEGORY_COUNT = CATEGORIES.length;
export const ATTACHMENT_COUNT = ATTACHMENTS.length;

export const DEFAULT_ATTACHMENTS = {
  m4a1: { optic: 'optic-reflex', muzzle: 'muzzle-compensator', underbarrel: 'under-vertical', stock: 'stock-tactical', camo: 'camo-desert' },
  ak12: { muzzle: 'muzzle-brake', grip: 'grip-stippled', magazine: 'mag-incendiary' },
  mp5: { optic: 'optic-canted', muzzle: 'muzzle-suppressor', stock: 'stock-skeleton' },
  hdr: { optic: 'optic-sniper', muzzle: 'muzzle-monolithic', underbarrel: 'under-bipod', magazine: 'mag-light' }
};

export function computeStats(weaponId, equipped) {
  const w = WEAPONS[weaponId];
  const b = w.base;
  const out = { damage: b.damage, rpm: b.rpm, mag: b.mag, range: b.range, ads: b.ads, reload: b.reload, mobility: b.mobility, control: b.control, accuracy: b.accuracy, recoil: b.recoil, spread: b.spread, zoom: b.zoom, suppressed: false, camo: null, attachments: [] };
  for (const [cat, id] of Object.entries(equipped || {})) {
    const a = ATTACHMENTS.find(x => x.id === id);
    if (!a) continue;
    out.attachments.push(a);
    if (a.camo) out.camo = a.camo;
    const s = a.stats;
    if (s.damage) out.damage *= (1 + s.damage);
    if (s.rpm) out.rpm *= (1 + s.rpm);
    if (s.mag) out.mag += s.mag;
    if (s.range) out.range *= (1 + s.range);
    if (s.ads) out.ads *= (1 + s.ads);
    if (s.reload) out.reload *= (1 + s.reload);
    if (s.mobility) out.mobility += s.mobility;
    if (s.control) out.control += s.control;
    if (s.accuracy) out.accuracy += s.accuracy;
    if (s.recoil) out.recoil *= (1 + s.recoil);
    if (s.spread) out.spread *= (1 + s.spread);
    if (s.zoom) out.zoom = Math.max(out.zoom, s.zoom);
    if (s.suppressed) out.suppressed = true;
  }
  out.mag = Math.max(1, Math.round(out.mag));
  out.ads = Math.max(0.1, out.ads);
  out.reload = Math.max(1.1, out.reload);
  out.mobility = Math.max(30, Math.min(120, out.mobility));
  out.control = Math.max(10, Math.min(100, out.control));
  out.accuracy = Math.max(10, Math.min(100, out.accuracy));
  out.recoil = Math.max(0.3, out.recoil);
  out.spread = Math.max(0.4, out.spread);
  out.range = Math.max(10, out.range);
  return out;
}

export function displayStats(weaponId, equipped) {
  const s = computeStats(weaponId, equipped);
  return {
    damage: Math.round(Math.min(100, s.damage / 1.3)),
    accuracy: Math.round(s.accuracy),
    range: Math.round(Math.min(100, s.range / 1.45)),
    fire: Math.round(Math.min(100, s.rpm / 10.5)),
    mobility: Math.round(Math.min(100, s.mobility)),
    control: Math.round(Math.min(100, s.control))
  };
}

export function buildRating(weaponId, equipped) {
  const d = displayStats(weaponId, equipped);
  return Math.round((d.damage + d.accuracy + d.range + d.fire + d.mobility + d.control) / 6);
}

export const OPERATOR_CATEGORIES = [
  { id: 'camo', name: 'UNIFORM CAMO', icon: '▩', desc: 'Field uniform pattern' },
  { id: 'helmet', name: 'HEADGEAR', icon: '⌂', desc: 'Helmet or headwear' },
  { id: 'vest', name: 'VEST / RIG', icon: '▣', desc: 'Chest load-bearing gear' },
  { id: 'gloves', name: 'GLOVES', icon: '✋', desc: 'Operator gloves' },
  { id: 'face', name: 'FACEWEAR', icon: '◍', desc: 'Mask or eyewear' },
  { id: 'patch', name: 'UNIT PATCH', icon: '✦', desc: 'Shoulder insignia' }
];

const O = (id, cat, name, desc, colors, model = {}) => ({ id, cat, name, desc, colors, model });

export const OPERATOR_ITEMS = [
  // CAMO 5
  O('camo-desert', 'camo', 'DESERT DPM', 'Washed sand and khaki disruptive pattern. Standard arid issue.', ['#8a7b59', '#6b6047', '#a3926c', '#3b352a'], { camo: 'desert' }),
  O('camo-urban', 'camo', 'URBAN HEX', 'Grey digital hex. Built for concrete, glass and shadow.', ['#565b58', '#3c403e', '#727874', '#242826'], { camo: 'urban' }),
  O('camo-woodland', 'camo', 'WOODLAND', 'Deep green and brown woodland breakup.', ['#3f4a32', '#2b3322', '#5a6445', '#22271b'], { camo: 'woodland' }),
  O('camo-black', 'camo', 'NIGHT OPS', 'Low-signature charcoal. Nothing catches the light.', ['#242625', '#171918', '#333634', '#0e100f'], { camo: 'black' }),
  O('camo-arctic', 'camo', 'ARCTIC', 'Snow and slate pattern for cold-weather operations.', ['#c6ccc9', '#9ba4a1', '#e0e5e2', '#6f7a78'], { camo: 'arctic' }),

  // HELMET 5
  O('head-mich', 'helmet', 'MICH 2000', 'Full-cut ballistic helmet with side rails and NVG mount.', ['#4b4c3e', '#2b2c24'], { style: 'mich' }),
  O('head-fast', 'helmet', 'FAST CUT', 'High-cut lightweight helmet. Better situational awareness.', ['#555242', '#333127'], { style: 'fast' }),
  O('head-boonie', 'helmet', 'BOONIE HAT', 'Wide-brim field hat for long-range patrols.', ['#767455', '#4b4a37'], { style: 'boonie' }),
  O('head-cap', 'helmet', 'FIELD CAP', 'Low-profile cap with a headset and ballistic glasses.', ['#4a493c', '#2c2b23'], { style: 'cap' }),
  O('head-heavy', 'helmet', 'HEAVY VISOR', 'Reinforced helmet with a ballistic face shield.', ['#3d3f38', '#23251f'], { style: 'heavy' }),

  // VEST 5
  O('vest-carrier', 'vest', 'PLATE CARRIER', 'Standard level-IV carrier with triple mag pouches.', ['#5a5844', '#3b3a2c'], { style: 'carrier' }),
  O('vest-recon', 'vest', 'RECON RIG', 'Lightweight chest rig. Maximum mobility.', ['#4a5140', '#2e3328'], { style: 'recon' }),
  O('vest-heavy', 'vest', 'HEAVY GUNNER', 'Armored assault vest with shoulder plates and pouches.', ['#484a3b', '#2c2e23'], { style: 'heavy' }),
  O('vest-assault', 'vest', 'ASSAULT VEST', 'Modular plate carrier with admin pouch and radio.', ['#514d3d', '#353226'], { style: 'assault' }),
  O('vest-chest', 'vest', 'CHEST RIG', 'Minimalist belt kit. Nothing but ammo and a knife.', ['#5e5a45', '#3d3a2c'], { style: 'chest' }),

  // GLOVES 4
  O('glove-tactical', 'gloves', 'TACTICAL GLOVES', 'Padded knuckle tactical gloves in coyote brown.', ['#6d5f45', '#433a29'], { style: 'tactical' }),
  O('glove-fingerless', 'gloves', 'FINGERLESS', 'Cut-down operator gloves for fine trigger feel.', ['#3c3b34', '#24231e'], { style: 'fingerless' }),
  O('glove-nomex', 'gloves', 'NOMEX', 'Flame-resistant flight gloves in sage green.', ['#565b4b', '#34382e'], { style: 'nomex' }),
  O('glove-padded', 'gloves', 'BREACHER PADS', 'Hard-shell breacher gloves with reinforced palms.', ['#2e2f2b', '#1a1b18'], { style: 'padded' }),

  // FACE 4
  O('face-balaclava', 'face', 'BALACLAVA', 'Full-face black balaclava. No skin, no signature.', ['#20211f', '#121311'], { style: 'balaclava' }),
  O('face-goggles', 'face', 'BALLISTIC GOGGLES', 'Sealed anti-frag goggles with amber lenses.', ['#31342f', '#c58d3a'], { style: 'goggles' }),
  O('face-shemagh', 'face', 'SHEMAGH', 'Woven desert scarf. Dust protection and concealment.', ['#9a8763', '#6e5f43'], { style: 'shemagh' }),
  O('face-respirator', 'face', 'RESPIRATOR', 'Filtered half-mask for CBRN-contested environments.', ['#2c2e2a', '#151714'], { style: 'respirator' }),

  // PATCH 4
  O('patch-skull', 'patch', "DEATH'S HEAD", 'Strike Group skull insignia. Worn on the left shoulder.', ['#c9ccc1', '#161814'], { style: 'skull' }),
  O('patch-flag', 'patch', 'IR FLAG', 'Low-visibility IR unit flag. Visible under night vision.', ['#5f6b4c', '#2b3024'], { style: 'flag' }),
  O('patch-medic', 'patch', 'COMBAT MEDIC', 'Medic cross. Lets friendlies know who to find.', ['#b8beb0', '#7d2f27'], { style: 'medic' }),
  O('patch-task', 'patch', 'TASK FORCE 141', 'Task force callsign patch. Classified unit.', ['#8d947f', '#1c1e18'], { style: 'task' })
];

export const DEFAULT_OPERATOR = {
  camo: 'camo-desert', helmet: 'head-mich', vest: 'vest-carrier', gloves: 'glove-tactical', face: 'face-goggles', patch: 'patch-skull'
};

export const CALLSIGNS = ['VIPER-06', 'REAPER-02', 'GHOST-07', 'HOUND-11', 'NOMAD-04', 'ATLAS-09'];

export function operatorItems(cat) { return OPERATOR_ITEMS.filter(i => i.cat === cat); }
export function findOpItem(id) { return OPERATOR_ITEMS.find(i => i.id === id); }

export const MAPS = [
  {
    id: 'al-mazrah', name: 'AL-MAZRAH', region: 'REPUBLIC OF ADAL', time: '17:42', weather: 'DUST HAZE', threat: 'HIGH',
    desc: 'A sun-bleached market town on the edge of the Adal badlands. Insurgent cells have fortified the central souk and cut the northern road. Clear the district block by block.',
    tags: ['ARID', 'CLOSE-MID', '3 OBJECTIVES'],
    thumb: 'linear-gradient(145deg,#3a3020 0%,#6b5836 35%,#9a7f50 62%,#271f13 100%)',
    palette: { sky1: '#d9a367', sky2: '#7f745e', fog: '#c7a273', sun: '#ffd6a0', ground: '#a58a61' },
    menuCam: [[34, 9, 40, 0, 3, 0], [-24, 12, 34, 0, 2, -4], [12, 6, 46, -4, 4, 0]],
    deployCam: [26, 34, 38, 0, 0, 0]
  },
  {
    id: 'harbor', name: 'HARBOR DISTRICT', region: 'PORT OF KARST', time: '22:18', weather: 'RAIN / LOW VIS', threat: 'SEVERE',
    desc: 'A rain-soaked container terminal under blackout. Smugglers are moving weapons through the eastern berths. Fight through the stacks and shut the corridor down.',
    tags: ['NIGHT', 'CLOSE', '2 OBJECTIVES'],
    thumb: 'linear-gradient(145deg,#0c1418 0%,#1b2b31 38%,#3d4c4b 60%,#081013 100%)',
    palette: { sky1: '#1b2a35', sky2: '#0d1419', fog: '#162025', sun: '#8fb6c8', ground: '#2f3638' },
    menuCam: [[30, 8, 42, 0, 3, -2], [-30, 14, 30, 0, 2, 0], [0, 5, 48, 2, 4, 0]],
    deployCam: [30, 36, 36, 0, 0, 0]
  },
  {
    id: 'whiteout', name: 'WHITEOUT', region: 'KOLA PENINSULA', time: '05:06', weather: 'SNOW / -14°C', threat: 'EXTREME',
    desc: 'A decommissioned early-warning station buried in the Kola snowline. A hostile QRF is holding the radar array. Visibility is near zero and the cold will kill you as fast as they will.',
    tags: ['SNOW', 'LONG', '1 OBJECTIVE'],
    thumb: 'linear-gradient(145deg,#a7b3b9 0%,#6d7d84 38%,#c9d3d7 64%,#3a464c 100%)',
    palette: { sky1: '#c2cbd2', sky2: '#7d8a92', fog: '#aab6bd', sun: '#e8f2f7', ground: '#d8dee1' },
    menuCam: [[32, 10, 40, 0, 3, 0], [-28, 16, 30, 0, 2, -4], [6, 7, 48, 0, 5, 0]],
    deployCam: [28, 40, 34, 0, 0, 0]
  }
];

export function getMap(id) { return MAPS.find(m => m.id === id) || MAPS[0]; }

export function bestRank(xp) {
  if (xp > 24000) return 'COMMANDER';
  if (xp > 15000) return 'LIEUTENANT';
  if (xp > 8000) return 'CAPTAIN';
  if (xp > 3500) return 'SERGEANT';
  return 'CORPORAL';
}

export const RANKS = ['CORPORAL', 'SERGEANT', 'CAPTAIN', 'LIEUTENANT', 'COMMANDER'];
