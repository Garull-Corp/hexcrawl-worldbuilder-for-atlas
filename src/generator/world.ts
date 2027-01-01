// Invents the land beyond the exported map, one sheet of 22 x 26 hexes at a time.
// growSheet(sx, sy, W) reads what is already known next to the new sheet, so terrain, rivers and roads carry on across the join.
// It runs in the page or in a worker, so it touches no DOM. Same seed and same order of sheets, same world.
import { latticeOf, offshore, fold, HW, OX, OY, COLS, ROWS, key, sheetOf, rng, hash, clamp, mix, step, noiseField, LIMIT, FRAME, onContinent, curve } from './hex';
import { layCanyons } from './canyons';
import DRESS from '../data/styles.json';
import type { Lattice } from './hex';
import type { Hex, MapSheet, Plan, Realm, Region, RoadEnd, Spot, Stream, Terrain, Town, World } from './types';


/* ---------- kinds of country ---------- */
/* Each takes its colours from the Watabou style of the same name, and shapes the wild land where it lies.
   at: how far south it belongs, 0 to 1. s: what it adds to each kind of terrain. leaf, light: share of leafy and of light woods.
   high: height of its mountains. snow: how low the snow lies. mesa, crater, vein, shard, palm: features of its own. */
export const REALMS: Record<string, Realm> = {
  winter: { title: 'Snowlands', at: .06, s: { plains: .4, 'forest-dark': .2, desert: -4, swamp: -1 }, leaf: 0, light: .3, snow: 1, words: 'Frost,Ice,White,Winter,Snow' },
  silver: { title: 'Icebound peaks', at: 0, s: { mountain: .65, plains: .2, water: .1, desert: -4, swamp: -1 }, leaf: 0, light: .5, snow: 1, high: 1.3, shard: '#cfe0ee', words: 'Silver,Ice,Pale,Glass,Frost' },
  shiver: { title: 'Shivering pinewoods', at: .16, s: { 'forest-dark': .7, desert: -4 }, leaf: 0, light: .1, snow: .7, tall: 1.2, words: 'Cold,Shiver,Wolf,Grim,Blue' },
  cloud: { title: 'Misty moors', at: .3, s: { plains: .4, swamp: .4, desert: -3 }, leaf: .5, light: .6, words: 'Mist,Cloud,Grey,Dim,Veil' },
  stormy: { title: 'Storm crags', at: .28, s: { mountain: .4, plains: .3, water: .16, desert: -3 }, leaf: .2, light: .4, high: 1.15, shard: '#77756c', words: 'Storm,Thunder,Gale,Crag,Wind' },
  haze: { title: 'Haunted haze', at: .4, rare: .6, s: { 'forest-dead': 1.1, plains: .3, desert: -3 }, leaf: 0, light: .5, words: 'Bone,Hollow,Ghost,Pale,Wraith' },
  deep: { title: 'Deepwood', at: .42, s: { 'forest-dark': .85, desert: -2 }, leaf: .15, light: 0, tall: 1.35, words: 'Deep,Dark,Elder,Raven,Thorn' },
  october: { title: 'Autumn woods', at: .46, s: { 'forest-dark': .8, plains: .2, desert: -3 }, leaf: 1, light: .4, words: 'Amber,Russet,Copper,Harvest,Red' },
  medieval: { title: 'Old farmland', at: .5, s: { plains: .6, 'forest-dark': .2, desert: -2 }, leaf: .7, light: .8, folk: 1.6, words: 'Mill,King,Abbey,Barley,Bell' },
  cartoon: { title: 'Green hills', at: .55, s: { plains: .5, mountain: .2, desert: -1 }, leaf: .5, light: .5, high: .8, folk: 1.2, words: 'Green,Merry,Hill,Fox,Clover' },
  bright: { title: 'Bright meadows', at: .6, s: { plains: .7, 'forest-dark': .15, desert: -2 }, leaf: 1, light: .9, folk: 1.3, words: 'Bright,Sun,Gold,Honey,Lark' },
  haan: { title: 'Orchard country', at: .64, s: { plains: .5, 'forest-dark': .45, desert: -1.5 }, leaf: 1, light: 1, folk: 1.3, words: 'Apple,Plum,Vine,Olive,Pear' },
  murky: { title: 'Murky fens', at: .6, s: { swamp: 2, 'forest-dead': .3, desert: -2 }, leaf: .4, light: .3, words: 'Murk,Mire,Leech,Rot,Reed' },
  jade: { title: 'Jade jungle', at: .78, s: { 'forest-dark': .9, water: .2, swamp: .2, desert: -2 }, leaf: 1, light: .2, tall: 1.3, palm: .25, vivid: 1.7, words: 'Jade,Serpent,Tiger,Orchid,Rain' },
  azure: { title: 'Azure coast', at: .84, s: { plains: .5, water: .2, 'forest-dark': .1, desert: -.4 }, leaf: 1, light: .8, palm: .6, words: 'Azure,Coral,Pearl,Gull,Sun' },
  pulp: { title: 'Golden canyons', at: .86, s: { desert: .5, mountain: .55, water: -.3, 'forest-dark': -.3 }, leaf: .3, light: .6, mesa: 1, words: 'Gold,Red,Canyon,Vulture,Sun' },
  glow: { title: 'Amber dunes', at: .94, s: { desert: 1, water: -.35, 'forest-dark': -.6, 'forest-dead': .1 }, leaf: 0, light: .5, palm: .15, words: 'Amber,Dust,Scorpion,Mirage,Salt' },
  lava: { title: 'Burning lands', at: .7, rare: .75, s: { mountain: .65, 'forest-dead': .7, plains: .2, desert: -4, swamp: -2 }, leaf: 0, light: 0, crater: 1, vein: '#f24e18', shard: '#2b2523', words: 'Ash,Ember,Cinder,Scorch,Black' },
};
/** The terrain of a hex as the rules and the tables of encounters have it. */
export const kindOf = (h: Hex) => h.molten ? 'lava' : h.t === 'plains' && REALMS[h.land]?.snow === 1 ? 'arctic' : h.t;

/* Which country lies where. The wild is cut into patches some 14 hexes across with ragged borders; cold kinds lie to the north
   and hot ones to the south. Around the drawn maps it fades into their own country, "home". Returns [name, share] pairs. */
/** One patch of the wild: its middle, and its kind of country. */
interface Patch { x: number; z: number; n: string }
function countries(seed: number, drawn: number[][]) {
  const F = noiseField(seed ^ 0x51ab3c7), SIZE = 1250, TOP = FRAME.y0 * ROWS * 75 - 975, DEEP = (FRAME.y1 - FRAME.y0 + 1) * ROWS * 75, cells = new Map<number, Patch>(), names = Object.keys(REALMS);
  const cell = (i: number, j: number) => {
    const k = i * 1000 + j; let c = cells.get(k); if (c) return c; const R = rng(seed ^ Math.imul(i + 500, 73856093) ^ Math.imul(j + 500, 19349663)); R();
    const x = (i + .5 + (R() - .5) * .8) * SIZE, z = (j + .5 + (R() - .5) * .8) * SIZE, south = clamp((z - TOP) / DEEP) + (R() - .5) * .24, w = names.map(n => (REALMS[n].rare || 1) * Math.exp(-(((south - REALMS[n].at) / .15) ** 2)) + 1e-6);
    let p = R() * w.reduce((a, b) => a + b), n = 0; while ((p -= w[n]) > 0 && n < names.length - 1) n++; cells.set(k, c = { x, z, n: names[n] }); return c;
  };
  return (x: number, z: number): [string, number][] => {
    let wild = 1; for (const [ox, oz] of drawn) { const d = Math.hypot(Math.max(0, Math.abs(x - ox) - COLS * HW / 2), Math.max(0, Math.abs(z - oz) - ROWS * 37.5)); wild = Math.min(wild, step(90, 520, d + 150 * F.n(x / 260, z / 260 + 80))); }
    if (wild <= 0) return [['home', 1]];
    const X = x + 560 * F.fbm(x / 700, z / 700, 4), Z = z + 560 * F.fbm(x / 700 + 40, z / 700, 4), I = Math.floor(X / SIZE), J = Math.floor(Z / SIZE); let a: Patch, b: Patch, da = 1e9, db = 1e9;
    for (let j = J - 1; j < J + 2; j++) for (let i = I - 1; i < I + 2; i++) { const c = cell(i, j), d = Math.hypot(c.x - X, c.z - Z); if (d < da) { if (a?.n !== c.n) { b = a; db = da; } a = c; da = d; } else if (d < db && c.n !== a.n) { b = c; db = d; } }
    const s = b ? .5 * step(170, 0, db - da) : 0, out: [string, number][] = [[a.n, wild * (1 - s)]]; if (s > .01) out.push([b.n, wild * s]); if (wild < 1) out.push(['home', 1 - wild]); return out;
  };
}

/** The colours a kind of country is painted in, by its name. regular: how evenly its trees stand. */
export interface Style { ground: string[]; light: string[]; dark: string[]; rock: string; shallow: string; water: string; roof: string; wall: string; flag: string; regular: number }
export const STYLES: Record<string, Style> = DRESS;

/* ---------- names, in the voice of the exported map ---------- */
export const WORD = {
  a: 'Ash,Black,Bright,Cold,Copper,Crow,Dagger,Dawn,Dusk,Ember,Ever,Fallow,Frost,Gold,Grim,Hollow,Hot,Iron,Last,Lone,Low,Mist,Moon,Oak,Pale,Raven,Red,Salt,Silver,Stone,Storm,Thorn,Timber,West,White,Wind,Winter,Wolf'.split(','),
  b: 'breeze,bridge,brook,bury,by,cross,dale,fall,field,ford,gate,haven,hearth,hold,march,mere,mill,moor,mouth,reach,rest,stead,ton,wall,watch,well,wick'.split(','),
  odd: 'Anur,Bel,Dorn,Eshkar,Garuda,Ilmar,Kesh,Lorn,Morrow,Nadir,Oshan,Quell,Rhun,Sarn,Tamak,Ulm,Va,Vesh,Yarrow,Zor'.split(','),
};
export const REGION: Record<string, string[]> = { swamp: ['{a}mere Fens', '{o} Marsh', 'The {a} Mire', '{a} Bog', '{o} Fen', '{a}water Marshes'], desert: ['{a}wind Sands', '{o}amar Desert', '{a}fell Barrens', '{a} Dunes', 'The {a} Waste', '{o} Desert'], mountain: ['Ridge Of {o}', '{a} Range', 'Peaks Of {o}', '{a}spine Mountains', 'The {a} Teeth'], 'forest-dark': ['{a} Forest', '{o} Wood', '{a}shade Forest', 'The {a}wood'], 'forest-dead': ['{a}bone Wood', 'The Withered {a}wood', '{o} Deadwood'], plains: ['{a} Downs', '{o} Plain', 'The {a} Meadows', '{a}grass Fields'] };
export const DUNGEON = [['Tomb', 'Pyramid', 'Den', 'Temple', 'Vault'], ['Archive', 'Library', 'Shrine', 'Hall'], ['Castle', 'Keep', 'Tower', 'Fortress', 'Lair']];
export const OF = 'The Ashen King,The Blind Oracle,The Bone Queen,The Drowned God,The Gilded Serpent,The Hollow Knight,Whispers,The Last Heretic,The Lich,The Red Prophet,Mystery,The Sleeping Giant,The Spider Queen,Thorns,The Two Moons,Sorrow'.split(',');
export const ADJ = 'Broken,Cursed,Forgotten,Forsaken,Haunted,Ruined,Shattered,Silent,Sunken,Unholy'.split(',');
export const GOOD = 'beauty,culture,happiness,leadership,nature,people,religion,safety,trade,wealth'.split(',');

// Where the sea lies from a hex, as the City Generator wants it: 0 is east, .5 north, 1 west and -.5 south. Null without water beside it.
export const seaward = ({ hexCentre, neighbours, toMap }: Lattice, q: number, r: number, wet: (n: Spot) => boolean): number | null => {
  const [x, z] = hexCentre(q, r), to = neighbours(q, r).filter(wet).map(n => hexCentre(...n)).map(([a, b]) => toMap(a - x, b - z)); if (!to.length) return null;
  const sum = to.reduce((s, d) => [s[0] + d[0], s[1] + d[1]], [0, 0]), [a, b] = Math.hypot(...sum) > 1 ? sum : to[0]; // water on opposite sides: either will do
  return Math.round(Math.atan2(-b, a) / Math.PI * 1000) / 1000 + 0; // + 0: no -0
};

// Where Watabou's generators draw a settlement. sea: the side the water lies on, or null without any beside it.
export const drawnAt = (type: Town['type'], name: string, { seed, size, river, sea, coast, citadel = type === 'city', shanty, temple = true }: { seed: number; size: number; river: boolean; coast: boolean; sea: number | null; shanty: boolean; citadel?: boolean; temple?: boolean }) => {
  const enc = encodeURIComponent(name), on = (v: boolean) => v ? 1 : 0;
  return type === 'village' ? `https://watabou.github.io/village-generator/?seed=${seed}&name=${enc}&tags=${coast ? 'coast' : river ? 'river' : 'nowater'}&from=perilous` : `https://watabou.github.io/city-generator/?size=${size}&seed=${seed}&name=${enc}&citadel=${on(citadel)}&urban_castle=0&walls=1&shantytown=${on(shanty)}&gates=${type === 'city' ? 2 : 1}&plaza=1&temple=${on(temple)}&river=${on(river)}&coast=${coast ? `1&sea=${sea}` : 0}&from=perilous`;
};
/** What a settlement lives on, by the ground it stands on. */
export const LIVING: Record<string, string> = { desert: 'desert', mountain: 'mountain', plains: 'farming', 'forest-dark': 'logging', 'forest-dead': 'remote', swamp: 'marsh' };
export const dungeonAt = (name: string, seed: number) => `https://watabou.github.io/one-page-dungeon/?seed=${seed}&name=${encodeURIComponent(name)}&from=perilous`;

// Where each mountain and dune stands. range: how many of a hex's neighbours are mountains too.
export function relief({ hexCentre, fromMap }: Lattice, all: Hex[], range: (h: Hex) => number): Pick<Plan, 'peaks' | 'dunes'> {
  const peaks: number[][] = [], dunes: number[] = [], south = fromMap(0, 1);
  for (const h of all) {
    const [x, z] = hexCentre(h.q, h.r), a = (c: number): number => hash(h.q, h.r, c);
    if (h.t === 'mountain') { const n = range(h); for (let i = 0; i < 3; i++) { const g = 2.1 * i + a(30) * 6.28, d = i ? 24 : 9 * a(31), K = REALMS[h.land], ht = (34 + n * 15 + a(32 + i) * 38) * (i ? .72 : 1) * (K?.high || 1); peaks.push([x + Math.cos(g) * d + south[0] * Math.min(26, ht * .18), z + Math.sin(g) * d + south[1] * Math.min(26, ht * .18), ht * (1.25 + a(36 + i) * .4) * (K?.crater && !i ? 1.25 : 1), ht, K?.crater && !i ? 1 : 0]); } }
    if (h.t === 'desert' && a(40) < .95) { dunes.push(x + (a(41) - .5) * 70, z + (a(42) - .5) * 60, 40 + a(43) * 38); if (a(44) < .35) dunes.push(x + (a(45) - .5) * 80, z + (a(46) - .5) * 70, 34 + a(47) * 26); }
  }
  return { peaks, dunes };
}

/* ---------- a new sheet of hexes ---------- */
/** Where three hexes meet, which is where rivers run. to: the corners next to it. high: how many of its hexes are mountains. */
interface Corner { k: string; x: number; z: number; hex: Hex[]; to: Corner[]; wet?: boolean; ok?: boolean; high?: number }
export function growSheet(sx: number, sy: number, W: World): Plan {
  const { hexCentre, hexAt, neighbours, apart } = W.hex;
  const R = rng(W.wild ^ Math.imul(sx + 50, 73856093) ^ Math.imul(sy + 50, 19349663)), pick = <A>(a: ArrayLike<A>): A => a[R() * a.length | 0], F = W.fields ||= noiseField(W.wild ^ 0x2f6e2b1);
  const q0 = sx * COLS, r0 = sy * ROWS, mine = new Map<string, Hex>(), inside = (q: number, r: number, m = 0) => q >= q0 + m && q < q0 + COLS - m && r >= r0 + m && r < r0 + ROWS - m;
  const get = (q: number, r: number) => mine.get(key(q, r)) || W.hexes.get(key(q, r)), typeAt = (q: number, r: number) => get(q, r)?.t;
  const TYPES: Terrain[] = ['water', 'mountain', 'forest-dark', 'desert', 'plains', 'forest-dead', 'swamp'];

  // Known hexes near the sheet pull their own kind across the join; noise takes over further in.
  const known: Hex[] = []; for (let r = r0 - 1; r <= r0 + ROWS; r++) for (let q = q0 - 1; q <= q0 + COLS; q++) { const h = !inside(q, r) && W.hexes.get(key(q, r)); if (h) known.push(h); }
  for (let r = r0; r < r0 + ROWS; r++) for (let q = q0; q < q0 + COLS; q++) {
    const [x, z] = hexCentre(q, r), lands = W.countryAt(x, z), c = F.fbm(x / 1700, z / 1700, 3), dead = F.n(x / 520 + 70, z / 520) > .22;
    const wood = 1.7 * F.fbm(x / 560 + 90, z / 560, 2) + .3 * F.n(x / 150, z / 150 + 33) + .1;
    const score: Record<string, number> = { water: 2.6 * (-c - .13 + W.tide) + .35 * F.n(x / 250 + 5, z / 250), mountain: 1.5 * (.3 - Math.abs(F.fbm(x / 780 + 50, z / 780, 2)) * 2.6) + .45 * F.n(x / 170 + 11, z / 170), 'forest-dark': wood - (dead ? .25 : 0), 'forest-dead': wood - (dead ? .05 : .5), desert: 1.4 * F.fbm(x / 1250 + 20, z / 1250, 2) + .27, plains: .2, swamp: 1.2 * F.fbm(x / 620 + 400, z / 620, 2) - .6 };
    for (const g of W.gulfs) score.water += 1.75 * Math.exp(-((x - g[0]) ** 2 + (z - g[1]) ** 2) / 9e5);
    const home = lands.find(l => l[0] === 'home')?.[1] || 0, C = W.climate(q, r); score.desert += 1.1 * C.desert * home; score['forest-dark'] += .6 * C.wood * home; score['forest-dead'] += (.6 * C.wood + 3 * C.dead) * home; score.swamp += 1.9 * C.swamp * home;
    for (const [n, w] of lands) if (n !== 'home') { const K = REALMS[n]; for (const t in K.s) score[t] += K.s[t] * w * (K.s[t] < 0 ? 1 : t === 'plains' ? .38 : .62); if (K.crater) score.water += w * (2.6 * F.n(x / 210 + 900, z / 210) - .35); }
    const pull: Record<string, number> = {}; for (const k of known) { const d = apart([k.q, k.r], [q, r]); if (d < 9) pull[fold(k.t)] = Math.max(pull[fold(k.t)] || 0, 1.7 * Math.exp(-(d - 1) / (2 + 1.6 * hash(k.q, k.r, 3)))); }
    for (const t in pull) score[t] += pull[t];
    if (W.shore) score.water += W.shore(q, r) ? 2.4 : -.6; // round a world that is planned in whole: sea beside its sea, land beside its land
    const out = offshore(x, z); if (out > 0) { // outside the four by four: a coast 60 to 1130 units out, a few islands, then open sea
      const coast = clamp(480 + 1500 * F.fbm(x / 1000 + 600, z / 1000, 3) + 150 * F.n(x / 230 + 610, z / 230), 60, 1130);
      if (out > 1300) score.water = 99; else if (out > coast + 160 && F.n(x / 170 + 620, z / 170) > .6) score.water = -9; else score.water += 8 * step(coast - 130, coast + 130, out);
    }
    mine.set(key(q, r), { q, r, ...(lands[0][0] !== 'home' && lands[0][1] >= .5 && { land: lands[0][0] }), t: TYPES.reduce((a, b) => score[b] > score[a] ? b : a) });
  }
  for (let n = 0; n < 2; n++) for (const h of mine.values()) {      // no lone hexes
    const t = neighbours(h.q, h.r).map(n => typeAt(...n)).filter(Boolean); if (t.filter(v => v === h.t).length > 0) continue;
    h.t = t.sort((a, b) => t.filter(v => v === b).length - t.filter(v => v === a).length)[0];
  }
  // Whatever runs off an old edge, sea or land, carries on for at least one hex, so no shore has to fall exactly on the join.
  for (const h of mine.values()) {
    const k = neighbours(h.q, h.r).map(n => W.hexes.get(key(...n))).filter(Boolean), dry = k.filter(n => n.t !== 'water');
    if (k.length - dry.length > dry.length) h.t = 'water'; else if (h.t === 'water' && dry.length * 2 > k.length) h.t = fold(dry[0].t);
  }
  // Which woods are light and which are leafy follows the nearest maps, and the trees just across a join.
  for (const h of mine.values()) if (h.t === 'forest-dark') {
    const [x, z] = hexCentre(h.q, h.r), C = REALMS[h.land] || W.climate(h.q, h.r), by = known.filter(k => fold(k.t) === 'forest-dark' && apart([k.q, k.r], [h.q, h.r]) < 4), of = (f: (k: Hex) => unknown): number | null => by.length ? mix(by.filter(f).length / by.length, 0, .1) : null;
    if (.5 + .8 * F.n(x / 430 + 200, z / 430) < (of(k => k.leaf) ?? C.leaf)) h.leaf = 1;
    if (.5 + .8 * F.n(x / 260 + 300, z / 260) < (of(k => k.t === 'forest-light') ?? C.light)) h.t = 'forest-light';
  }
  // In the burning lands a small lake is molten rock; anything larger is the sea.
  { const seen = new Set<Hex>(); for (const h of mine.values()) if (h.t === 'water' && !seen.has(h)) { const lake = [h]; let sea = false; seen.add(h); for (let i = 0; i < lake.length; i++) for (const n of neighbours(lake[i].q, lake[i].r)) { const m = mine.get(key(...n)); if (!m) { sea ||= typeAt(...n) !== undefined ? typeAt(...n) === 'water' : true; continue; } if (m.t === 'water' && !seen.has(m)) { seen.add(m); lake.push(m); } } if (!sea && lake.length < 16 && lake.filter(l => l.land === 'lava').length * 2 > lake.length) for (const l of lake) l.molten = 1; } }
  const all = [...mine.values()], land = (h?: Hex) => h && h.t !== 'water';
  const inflow = W.sheets.flatMap(s => s.outflow || []).filter(p => { const [q, r] = hexAt(p[0], p[1]); return inside(q, r); });
  if ((all.some(h => h.t === 'mountain') || inflow.length) && all.filter(h => h.t === 'water').length < 3) {  // rivers need somewhere to go
    const spots = all.filter(h => inside(h.q, h.r, 5) && (h.t === 'plains' || h.t === 'desert')), s = spots.length ? pick(spots) : all[ROWS / 2 * COLS + COLS / 2];
    s.t = 'water'; for (const n of neighbours(s.q, s.r).slice(0, 2 + R() * 3)) mine.get(key(...n)).t = 'water';
  }

  /* rivers follow hex edges, as they do on the exported map */
  const V = new Map<string, Corner>(), corner = (x: number, z: number) => Math.round((x - OX) / (HW / 2)) + ':' + Math.round((z - OY) / 25);
  const vertex = (x: number, z: number) => { const k = corner(x, z); if (!V.has(k)) V.set(k, { k, x, z, hex: [], to: [] }); return V.get(k); };
  for (const h of all) { const [cx, cz] = hexCentre(h.q, h.r), c = [0, 1, 2, 3, 4, 5].map(i => vertex(cx + 50 * Math.cos((i - .5) * Math.PI / 3), cz + 50 * Math.sin((i - .5) * Math.PI / 3)));
    c.forEach((v, i) => { v.hex.push(h); const w = c[(i + 1) % 6]; if (!v.to.includes(w)) v.to.push(w); if (!w.to.includes(v)) w.to.push(v); }); }
  for (const v of V.values()) { v.wet = v.hex.some(h => h.t === 'water'); v.ok = v.hex.length === 3 && v.hex.every(h => inside(h.q, h.r, 1)); v.high = v.hex.filter(h => h.t === 'mountain').length; }
  const taken = new Map<string, { x: number; z: number }>(), rivers: Stream[] = [], riverHexes = new Set<string>();
  const flow = (from: Corner): Corner[] | undefined => {
    const cost = new Map([[from, 0]]), prev = new Map<Corner, Corner>(), open = [from];
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (cost.get(open[i]) < cost.get(open[m])) m = i;
      const v = open.splice(m, 1)[0]; if (v !== from && (v.wet || taken.has(v.k))) { const p = [v]; while (p[0] !== from) p.unshift(prev.get(p[0])); return p; }
      for (const w of v.to) { if (!w.ok) continue; const c = cost.get(v) + 1 + hash(v.x + w.x, v.z + w.z, 9) * 1.6 + w.high * (W.kinds ? 2.6 : .8); if (c < (cost.get(w) ?? 1e9)) { if (!cost.has(w)) open.push(w); cost.set(w, c); prev.set(w, v); } }
    }
  };
  const lay = (path: Corner[], start?: number[]) => {
    const j = (v: { x: number; z: number; }, c: number) => (hash(v.x, v.z, c) - .5) * 15, P = start ? [[start[0], start[1]]] : [], last = path[path.length - 1], join = taken.get(last.k);
    path.forEach((v, i) => { const here = v === last && join ? [join.x, join.z] : [v.x + j(v, 1), v.z + j(v, 2)]; if (P.length) { const a = P[P.length - 1], dx = here[0] - a[0], dz = here[1] - a[1], l = Math.hypot(dx, dz) || 1, b = (hash(v.x, v.z, 4) - .5) * 22; P.push([(a[0] + here[0]) / 2 - dz / l * b, (a[1] + here[1]) / 2 + dx / l * b]); } P.push(here); if (!taken.has(v.k)) taken.set(v.k, { x: here[0], z: here[1] }); });
    if (last.wet && !join) { const w = hexCentre(...((h: Hex): Spot => [h.q, h.r])(last.hex.find(h => h.t === 'water'))); for (const t of [.35, .7]) P.push([mix(last.x, w[0], t), mix(last.z, w[1], t)]); }
    const pts = curve(P, 5), big = start ? start[2] : 1.2, end = Math.min(6.5, big + path.length * .32);
    rivers.push({ pts: pts.map((p, i) => [p[0], p[1], mix(big, end, i / (pts.length - 1))]), start: start?.[3], join: !!join, clip: true });
    path.forEach((v, i) => { if (i) for (const h of v.hex) if (path[i - 1].hex.includes(h)) riverHexes.add(key(h.q, h.r)); });
  };
  for (const p of inflow) { const v = [...V.values()].filter(v => v.ok && !v.wet).sort((a, b) => Math.hypot(a.x - p[0], a.z - p[1]) - Math.hypot(b.x - p[0], b.z - p[1]))[0], path = v && flow(v); if (path) lay(path, p); }
  const springs = [...V.values()].filter(v => v.ok && v.high >= 2 && !v.wet).map((v): [number, Corner] => [hash(v.x, v.z, 21), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]), used: Corner[] = [];
  for (const v of springs) { if (rivers.length >= 5) break; if (taken.has(v.k) || used.some(u => Math.hypot(u.x - v.x, u.z - v.z) < 420)) continue; const path = flow(v); if (path && path.length > 5 && path.length < 34) { used.push(v); lay(path); } }

  /* settlements and dungeons */
  const names = W.names, fresh = (make: () => string): string => { for (let i = 0; i < 60; i++) { const n = make(); if (!names.has(n)) { names.add(n); return n; } } return make(); };
  const sites: Spot[] = []; for (const h of W.hexes.values()) if (h.town || h.danger) sites.push([h.q, h.r]);
  const near = (h: Hex, t: string) => neighbours(h.q, h.r).filter(n => typeAt(...n) === t).length;
  const settle = (n: number, gap: number, rate: (h: Hex) => number, make: (h: Hex) => void) => { const c = all.filter(h => land(h) && inside(h.q, h.r, 2) && !h.town && !h.danger).map((h): [number, Hex] => [rate(h) + R() * 2.2, h]).sort((a, b) => b[0] - a[0]); for (const [, h] of c) { if (n <= 0) break; if (sites.some(s => apart(s, [h.q, h.r]) < gap)) continue; make(h); sites.push([h.q, h.r]); n--; } };
  const seedNo = () => 1 + (R() * 2147483000 | 0);
  const town = (type: Town['type']) => (h: Hex) => {
    const coast = near(h, 'water') > 0, river = riverHexes.has(key(h.q, h.r)), walled = type !== 'village', seed = seedNo(), good = pick(GOOD), bad = pick(GOOD.filter(g => g !== good));
    const name = fresh(() => { const a = h.land && R() < .5 ? pick(REALMS[h.land].words.split(',')) : pick(WORD.a), b = pick(WORD.b); return R() < .13 ? `${a} ${b[0].toUpperCase() + b.slice(1)}` : a + (a.endsWith(b[0]) ? b.slice(1) : b); });
    const kind = coast ? (type === 'village' ? 'fishing' : 'port') : river && walled ? 'riverside' : LIVING[fold(h.t)], size = type === 'city' ? 40 + (R() * 15 | 0) : 15 + (R() * 16 | 0);
    h.town = { name, type, walled, info: `A ${walled ? 'walled ' : ''}${kind} ${type} of abundant ${good} ${R() < .5 ? 'but' : 'and'} scarce ${bad}.`, link: drawnAt(type, name, { seed, size, river, coast, sea: seaward(W.hex, h.q, h.r, n => typeAt(...n) === 'water'), shanty: type !== 'village' && R() < .5 }) };
  };
  const water = (h: Hex) => near(h, 'water') ? 1.6 : 0, live = (h: Hex) => ({ plains: 1.5, desert: .9, 'forest-dark': .9, 'forest-dead': .2, swamp: .4, mountain: -1.2 } as Record<string, number>)[fold(h.t)] + (riverHexes.has(key(h.q, h.r)) ? 1.3 : 0) + 2 * ((REALMS[h.land]?.folk || 1) - 1);
  const size = all.filter(land).length / all.length;
  if (size > .3 && R() < .6) settle(1, 9, h => live(h) + water(h) * 1.6, town('city'));
  settle(Math.round(size * (1 + R() * 1.6)), 6, h => live(h) + water(h), town('town'));
  settle(Math.round(size * (3.4 + R() * 2)), 4, h => live(h) + water(h) * .7, town('village'));
  settle(Math.round(size * (2.6 + R() * 2)), 4, h => ({ mountain: 1.4, 'forest-dead': 1.7, swamp: 1.3, desert: .9, 'forest-dark': .8, plains: 0 } as Record<string, number>)[fold(h.t)], h => {
    const name = fresh(() => { const k = pick(pick(DUNGEON)); return R() < .5 ? `${pick(ADJ)} ${k}` : `${k} Of ${pick(OF)}`; }), seed = seedNo();
    h.danger = { name, link: dungeonAt(name, seed) };
  });

  /* roads: every settlement joins the network, and roads that ran off the old edge are carried on */
  const roadPaths: Spot[][] = [], pairs = W.roadPairs, onRoad = W.roadHexes, FEE: Record<string, number> = { plains: 1, desert: 1.1, 'forest-dark': 1.7, 'forest-dead': 1.5, swamp: 2.2, mountain: 4.2 };
  const connect = (from: Spot, goal: (k: string) => unknown, most: number) => {
    const f = key(...from), cost = new Map([[f, 0]]), prev = new Map<string, Spot>(), open: Spot[] = [from];
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (cost.get(key(...open[i])) < cost.get(key(...open[m]))) m = i;
      const h = open.splice(m, 1)[0], k = key(...h); if (cost.get(k) > most) return false;
      if (k !== f && goal(k)) { const p = [h]; while (key(...p[0]) !== f) p.unshift(prev.get(key(...p[0]))); let run = [p[0]]; for (let i = 1; i < p.length; i++) { const e = key(...p[i - 1]) + '|' + key(...p[i]); if (pairs.has(e)) { if (run.length > 1) roadPaths.push(run); run = [p[i]]; continue; } run.push(p[i]); pairs.add(e); pairs.add(key(...p[i]) + '|' + key(...p[i - 1])); } if (run.length > 1) roadPaths.push(run); p.forEach(n => onRoad.add(key(...n))); return true; }
      for (const n of neighbours(...h)) { const g = get(...n), j = key(...n); if (!land(g)) continue; const c = cost.get(k) + (pairs.has(k + '|' + j) ? .3 : FEE[fold(g.t)] * (.8 + .4 * hash(n[0], n[1], 5))); if (c < (cost.get(j) ?? 1e9)) { if (!cost.has(j)) open.push(n); cost.set(j, c); prev.set(j, h); } }
    }
    return false;
  };
  const towns = all.filter(h => h.town).sort((a, b) => 'ctv'.indexOf(a.town.type[0]) - 'ctv'.indexOf(b.town.type[0])), done = new Set<string>(), townKeys = new Set(towns.map(h => key(h.q, h.r)));
  for (const g of W.roadEnds) if (neighbours(g[0], g[1]).some(n => inside(...n))) { if (connect(g, k => townKeys.has(k), 60)) g.used = true; }
  W.roadEnds = W.roadEnds.filter(g => !g.used);
  for (const h of towns) { const k = key(h.q, h.r); if (!onRoad.has(k)) connect([h.q, h.r], j => onRoad.has(j) || done.has(j) || (W.hexes.get(j)?.town), h.town.type === 'village' ? 22 : 45); done.add(k); }

  /* named regions; a patch that carries on from an old region keeps its name */
  const regions: Region[] = [], seen = new Set<Hex>();
  for (const h of all) {
    if (!land(h) || seen.has(h)) continue; const patch = [h], near = new Map<string, number>(); seen.add(h);
    for (let i = 0; i < patch.length; i++) for (const n of neighbours(patch[i].q, patch[i].r)) { const m = mine.get(key(...n)), o = W.hexes.get(key(...n)); if (m && fold(m.t) === fold(h.t) && !seen.has(m)) { seen.add(m); patch.push(m); } if (o && fold(o.t) === fold(h.t) && W.regionOf.has(key(...n))) near.set(W.regionOf.get(key(...n)), (near.get(W.regionOf.get(key(...n))) || 0) + 1); }
    const old = [...near].sort((a, b) => b[1] - a[1])[0], hexes = patch.map((p): Spot => [p.q, p.r]);
    if (old && patch.length < 45) regions.push({ name: old[0], hexes, more: true });
    else if (patch.length >= 9) regions.push({ name: fresh(() => pick(REGION[fold(h.t)]).replace('{a}', pick(h.land ? REALMS[h.land].words.split(',') : WORD.a)).replace('{o}', pick(WORD.odd))), hexes });
  }

  // Journeys begun before there were kinds of country keep the land they had, without canyons.
  const { canyons, canyonHexes } = W.kinds ? layCanyons(W.hex, all, rivers.map(r => r.pts), roadPaths, (q, r) => inside(q, r, 1)) : { canyons: [], canyonHexes: [] };

  const { peaks, dunes } = relief(W.hex, all, h => near(h, 'mountain'));
  return { sx, sy, hexes: all, regions, rivers, riverHexes: [...riverHexes], canyons, canyonHexes, roadPaths, peaks, dunes, icons: [] };
};


/* ---------- the whole known world, filled in sheet by sheet ---------- */
// The first map sits at the middle. Any others are fixed too, each at its own place, and the land between is grown to join them.
// wild: the seed of everything the drawn maps leave open. Journeys begun before there were kinds of country have none, and keep the land they had.
export const newWorld = (maps: MapSheet[], wild?: number): World => {
  const hex = latticeOf(maps[0]), { hexCentre, hexAt, neighbours } = hex;
  const W = { hex, seed: maps[0].seed, tide: wild ? (hash(wild % 9973, 5, 81) - .5) * .2 : 0, wild: wild || maps[0].seed, kinds: !!wild, countryAt: wild ? countries(wild, maps.map(m => [(m.at?.[0] || 0) * COLS * HW, (m.at?.[1] || 0) * ROWS * 75])) : (home => () => home)([['home', 1]] as [string, number][]), hexes: new Map(), sheets: [], names: new Set(), regionOf: new Map(), roadPairs: new Set(), roadHexes: new Set(), roadEnds: [], gulfs: [] } as World;
  W.learn = (s: Plan) => { for (const h of s.hexes) { W.hexes.set(key(h.q, h.r), h); const n = (h.town || h.danger)?.name; if (n) W.names.add(n); } for (const g of s.regions) { W.names.add(g.name); for (const h of g.hexes) W.regionOf.set(key(...h), g.name); } };
  // Remembers all that a new sheet changes, down to the names it takes and the roads it carries on. What comes back puts the world as it was, once.
  W.mark = () => {
    const { hexes, sheets, names, regionOf, roadPairs, roadHexes, roadEnds } = W, was = { hexes: new Map(hexes), sheets: [...sheets], names: new Set(names), regionOf: new Map(regionOf), roadPairs: new Set(roadPairs), roadHexes: new Set(roadHexes), roadEnds: [...roadEnds] };
    return () => { Object.assign(W, was); for (const g of W.roadEnds) g.used = false; };
  };
  // What share of a map's land is desert, wood and so on: the climate its surroundings lean toward.
  const climateIn = (hexes: Hex[]) => {
    const land = hexes.filter(h => h.t !== 'water'), trees = land.filter(h => h.t.startsWith('forest')), part = (a: Hex[], b: Hex[], f: (h: Hex) => unknown) => a.filter(f).length / (b.length || 1);
    return { desert: part(land, land, h => h.t === 'desert'), wood: trees.length / (land.length || 1), dead: part(trees, trees, h => h.t === 'forest-dead'), leaf: part(trees, trees, h => h.leaf), light: part(trees, trees, h => h.t === 'forest-light'), swamp: part(land, land, h => h.t === 'swamp') };
  };
  const fixed: Plan[] = maps.map(M => {
    if ('plan' in M) { // a sheet of a generated world
      for (const p of M.plan.roadPaths) p.forEach((h, i) => { W.roadHexes.add(key(...h)); if (i) { W.roadPairs.add(key(...p[i - 1]) + '|' + key(...h)); W.roadPairs.add(key(...h) + '|' + key(...p[i - 1])); } });
      W.learn(M.plan); return { ...M.plan, climate: climateIn(M.plan.hexes) };
    }
    const [sx, sy] = M.at || [0, 0], dq = sx * COLS, dr = sy * ROWS, dx = dq * HW, dz = dr * 75;
    const xy = (s: string): Spot => { const [q, r] = s.match(/\d+/g).map(Number); return [q + dq, r + dr]; }, pairs = (a: number[]) => { const o: number[][] = []; for (let i = 0; i < a.length; i += 2) o.push([a[i] + dx, a[i + 1] + dz]); return o; }, move = (a: number[], n: number) => a.map((v, i) => i % n ? i % n === 1 ? v + dz : v : v + dx);
    const hexes = M.hexes.map(h => ({ ...h, q: h.q + dq, r: h.r + dr })), roadPaths = M.roadHexes.map(r => r.map(xy)), homes = new Set(hexes.filter(h => h.town).map(h => key(h.q, h.r))), ends: RoadEnd[] = [];
    for (const road of roadPaths) { road.forEach((h, i) => { W.roadHexes.add(key(...h)); if (i) { W.roadPairs.add(key(...road[i - 1]) + '|' + key(...h)); W.roadPairs.add(key(...h) + '|' + key(...road[i - 1])); } }); for (const e of [road[0], road[road.length - 1]]) if (!ends.some(o => key(o[0], o[1]) === key(...e)) && !homes.has(key(...e))) ends.push(e); }
    W.roadEnds.push(...ends);
    // Where a map's water runs off the paper there must be a sea: put its middle some way out from there.
    const mouth = M.hexes.filter(h => h.t === 'water' && (h.q === 0 || h.r === 0 || h.q === COLS - 1 || h.r === ROWS - 1)).map(h => hexCentre(h.q, h.r));
    if (mouth.length > 3) { const m = [0, 1].map(i => mouth.reduce((s, p) => s + p[i], 0) / mouth.length), l = Math.hypot(...m); W.gulfs.push([m[0] * (1 + 720 / l) + dx, m[1] * (1 + 720 / l) + dz]); }
    const s = { sx, sy, base: true, climate: climateIn(hexes), hexes, roadPaths, regions: M.regions.map(g => ({ name: g.name, hexes: g.hexes.map(xy) })), riverHexes: [...new Set(M.riverEdges.flatMap(e => e.split(':')).map(h => key(...xy(h))))],
      peaks: M.peaks.map(p => [p[0] + dx, p[1] + dz, ...p.slice(2)]), dunes: move(M.dunes, 3), icons: M.icons.map(p => [p[0] + dx, p[1] + dz, ...p.slice(2)]), coast: M.coast.map(c => move(c, 2)), forest: M.forest.map(c => move(c, 2)), leafy: (M.leafy || []).map(c => move(c, 2)), roadDots: M.roads.map(pairs),
      rivers: M.rivers.map(r => { const raw: number[][] = [], p: number[][] = []; for (let i = 0; i < r.length; i += 3) raw.push([r[i] + dx, r[i + 1] + dz, r[i + 2]]); p.push(raw[0]); for (let i = 1; i < raw.length; i++) { const a = raw[i - 1], b = raw[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let j = 1; j <= n; j++) p.push(a.map((v, q) => mix(v, b[q], j / n))); } return { pts: p }; }) };
    // On a further map a river may end in another one: it has to come down to that river's level.
    if (M.at) s.rivers.forEach((f: Plan['rivers'][number], i) => { const e = f.pts[f.pts.length - 1]; f.join = s.rivers.slice(0, i).some(o => o.pts.some(p => Math.hypot(p[0] - e[0], p[1] - e[1]) < 12)); });
    W.learn(s); return s;
  });
  if (W.kinds) for (const s of fixed) { for (const h of s.hexes) { const n = (h.town || h.danger)?.name; if (n) W.names.add(n); } for (const g of s.regions) W.names.add(g.name); } // names on the drawn maps are taken, whichever land is charted first
  if (maps.some(M => 'plan' in M)) {
    // Its hexes say which country they are, and where two kinds meet they mix. Past its edge the last ones go on.
    const N = noiseField(W.seed ^ 0x51ab3c7), x0 = FRAME.x0 * COLS, y0 = FRAME.y0 * ROWS, x1 = (FRAME.x1 + 1) * COLS - 1, y1 = (FRAME.y1 + 1) * ROWS - 1, within = (q: number, r: number) => W.hexes.get(key(clamp(q, x0, x1), clamp(r, y0, y1)));
    const h0 = (m: Map<string, number>) => m.keys().next().value as string;
    W.countryAt = (x, z) => {
      const X = x + 46 * N.fbm(x / 120, z / 120, 3), Z = z + 46 * N.fbm(x / 120 + 40, z / 120, 3), h = hexAt(X, Z), sum = new Map<string, number>(); let all = 0;
      for (const n of [h, ...neighbours(...h)]) { const [a, b] = hexCentre(...n), w = Math.exp(-((a - X) ** 2 + (b - Z) ** 2) / 1500), land = within(...n)?.land || 'home'; sum.set(land, (sum.get(land) || 0) + w); all += w; }
      if (sum.size === 1) return [[h0(sum), 1]];
      const top = [...sum].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).filter(([, w]) => w > .02 * all).slice(0, 2); all = top.reduce((t, l) => t + l[1], 0); return top.map(([n, w]) => [n, w / all]);
    };
    W.shore = (q, r) => { const a = clamp(q, x0, x1), b = clamp(r, y0, y1); let wet = 0, n = 0; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { n++; if (within(a + i, b + j)?.t === 'water') wet++; } return wet * 2 > n; };
  }
  W.plan = (sx, sy) => fixed.find(s => s.sx === sx && s.sy === sy);
  // How the climate at a hex differs from the first map's, which the generator is tuned to: nearer maps count for more.
  W.climate = (q, r) => {
    let sum = 0; const o: Record<string, number> = { desert: 0, wood: 0, dead: 0, leaf: 0, light: 0, swamp: 0 }, out = (v: number, lo: number, n: number) => Math.max(lo - v, v - lo - n + 1, 0);
    for (const s of fixed) { const w = 1 / (Math.hypot(out(q, s.sx * COLS, COLS), out(r, s.sy * ROWS, ROWS) * .866) + 2) ** 3; sum += w; for (const k in o) o[k] += w * (s.climate[k] - fixed[0].climate[k]); }
    for (const k in o) o[k] /= sum; o.leaf += fixed[0].climate.leaf; o.light += fixed[0].climate.light; return o;
  };
  return W;
};
