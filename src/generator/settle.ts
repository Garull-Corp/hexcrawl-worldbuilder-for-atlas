// Reads a village, town or city as Watabou's generators export it, the .json and the .svg together, into what opens in 3D. The same as tools/village.py and
// tools/city.py do, and test/settle.test.ts holds them to each other. No DOM, so that it runs in a worker, and it says in plain words what is wrong with a file.
import { all, mean, rounded, simplify, tags } from './extract';
import type { P, Tag } from './extract';
import type { City, Village, VillageHouse } from './types';

/** Which generator draws a settlement. */
export type Maker = 'village' | 'city';
/** The one its link goes to, if it goes to either. */
export const makerOf = (link = ''): Maker | null => (/^https:\/\/watabou\.github\.io\/(village|city)-generator\/\?/.exec(link)?.[1] as Maker) ?? null;
export type Settled = { maker: 'village'; place: Village } | { maker: 'city'; place: City };

interface Line { width?: number; coordinates: P[] }
interface Ring { name?: string; coordinates: P[][] }
interface Feature { id: string; generator?: string; coordinates?: unknown; geometries?: unknown[] }
type Features = Record<string, Feature>;

const TITLE: Record<Maker, string> = { village: 'Village Generator', city: 'City Generator' }, OTHERS = 'The .json and the .svg file are of two different places.';
const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]), r1 = (v: number) => rounded(v, 1), flat = (p: number[][]) => p.flatMap(v => [r1(v[0]), r1(v[1])]);
const flip = (p: P[]) => p.map(([x, y]): P => [x, -y]); // the JSON's y points north, the drawing's and ours south
const rgb = (c: string) => [1, 3, 5].reduce((s, i) => s + parseInt(c.slice(i, i + 2), 16), 0);
const inside = ([x, y]: number[], p: P[]) => { let hit = false; for (let i = 0; i < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p.at(i - 1); if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit; } return hit; };
/** The one with the least of something, and the first of several. */
const least = <T>(list: T[], of: (v: T) => number): T | undefined => { let best: T | undefined, low = Infinity; for (const v of list) { const n = of(v); if (n < low) { low = n; best = v; } } return best; };

const geo = <T>(F: Features, k: string) => (F[k]?.coordinates ?? []) as T[], parts = <T>(F: Features, k: string) => (F[k]?.geometries ?? []) as T[];
/** Every number in it is one, and every width too. Anybody may have written the file. */
const sound = (v: unknown, k = ''): boolean => Array.isArray(v) ? v.every(w => typeof w === 'number' ? Number.isFinite(w) : typeof w === 'object' && sound(w)) : !v || typeof v !== 'object' ? k !== 'width' || v === undefined || Number.isFinite(v) : Object.entries(v).every(([k, w]) => k === 'coordinates' ? Array.isArray(w) && sound(w) : sound(w, k));

function featuresOf(json: string, maker: Maker): Features {
  let D: { features?: Feature[] }; try { D = JSON.parse(json) as typeof D; } catch { throw Error('The .json file cannot be read. Export it again.'); }
  const F: Features = Object.create(null) as Features; if (Array.isArray(D?.features)) for (const f of D.features) if (f?.id) F[f.id] = f; const by = F.values?.generator;
  if (by !== { village: 'vg', city: 'mfcg' }[maker]) throw Error(by === 'vg' || by === 'mfcg' ? `The .json file is from the ${TITLE[by === 'vg' ? 'village' : 'city']}, and this place is drawn by the ${TITLE[maker]}.` : `The .json file is not from the ${TITLE[maker]}.`);
  if (!sound(D.features)) throw Error('The .json file is damaged. Export it again.'); if (!geo(F, 'buildings').length) throw Error('There are no houses in the .json file.'); return F;
}

/** night: the same village in the night style, which alone tells where lights burn. The plugin does not ask for it. */
export function readVillage(json: string, svg: string, name: string, link?: string, night = ''): Village {
  const F = featuresOf(json, 'village'), earth = geo<P[]>(F, 'earth')[0], half = earth ? earth.reduce((m, p) => Math.max(m, Math.abs(p[0]), Math.abs(p[1])), 0) : 200;
  const shift = /id="shading" transform="translate\(-([\d.]+)/.exec(svg); if (!shift) throw Error('The .svg file is not from the Village Generator, or its shading was turned off.');
  const K = half / +shift[1]; // the drawing is larger than the JSON by this much
  const grads = (s: string) => [...s.matchAll(/<radialGradient [^>]*cx="([-\d.]+)" cy="([-\d.]+)" r="([-\d.]+)">(.*?)<\/radialGradient>/g)].map(([, x, y, r, stops]) => ({ x: +x * K, y: +y * K, r: +r * K, c: [...stops.matchAll(/stop-color="(#\w+)"/g)].map(m => m[1]) }));
  const body = svg.slice(Math.max(0, svg.indexOf('</defs>'))), a = body.indexOf('<g id="shading"'), b = body.indexOf('mix-blend-mode: multiply">');
  const drawn = [...(0 < a && a < b ? body.slice(0, a) + body.slice(b) : body).matchAll(/<path ([^>]*)\/>/g)].flatMap(([, t]) => {
    const d = /d="([^"]*)"/.exec(t)?.[1]; if (d === undefined) return []; const at: Record<string, string> = {}; for (const [, k, v] of t.matchAll(/([\w-]+)="([^"]*)"/g)) at[k] = v;
    return [{ p: (d.match(/-?[\d.]+,-?[\d.]+/g) ?? []).map(q => q.split(',').map(v => +v * K) as P), at, d }];
  });

  // Roofs: each house has a lit and a shaded slope, and the lit one is taken. Only a few paths have four corners, so those are looked through for every house.
  const slopes = drawn.filter(({ p, at }) => p.length === 5 && /^#[\da-f]{6}$/i.test(at.fill ?? '')).map(({ p, at }) => { const q = p.slice(0, 4); return { q, c: mean(q), fill: at.fill, area: Math.abs(q.reduce((s, v, i) => { const w = q.at(i - 1); return s + (v[0] * w[1] - w[0] * v[1]); }, 0)) / 2 }; }).filter(s => s.area > 8);
  const houses = geo<P[][]>(F, 'buildings').map(h => { const p = flip(h[0]); return { p, c: mean(p), size: far(p[0], p[2]), roof: '', lit: 0, door: null as number[] | null }; });
  for (const h of houses) for (const { q, c, fill } of slopes) if (far(c, h.c) <= h.size * .6 && q.every(v => inside([v[0] + (h.c[0] - v[0]) * .1, v[1] + (h.c[1] - v[1]) * .1], h.p)) && (!h.roof || rgb(fill) > rgb(h.roof))) h.roof = fill;
  if (houses.filter(h => h.roof).length < houses.length / 2) throw Error(OTHERS);

  const lamps = grads(night).filter(g => g.c[0] === '#FFFFFF' && g.r > 6 && g.r < 40).map(g => [g.x, g.y, g.r]); for (const l of lamps) least(houses, h => far(h.c, l)).lit = 1;
  // Trees: the drawing gives a size to those it shows, and the deep wood gets an ordinary tree. A drawn one leans away from its trunk.
  const sizes = grads(svg).filter(g => g.c.length === 2 && g.r < 16), trees = flip(geo<P>(F, 'trees')).flatMap(([x, y]) => { const g = least(sizes, s => (s.x - x) ** 2 + (s.y - y) ** 2); return [r1(x), r1(y), g && Math.hypot(g.x - x, g.y - y) < 5 ? r1(g.r) : 0]; });

  // Plough lines: one long broken stroke for each field. A longer hop means that the plough turned round.
  const fields = geo<P[][]>(F, 'fields').map(f => ({ p: flip(f[0]), rows: [] as number[][] }));
  for (const { p, at, d } of drawn) {
    if ('fill' in at || p.length < 60 || at['stroke-width'] !== '0.5' || d.split('M').length < 6) continue;
    const some = p.filter((_, i) => i % 9 === 0), hits = fields.map(f => some.filter(q => inside(q, f.p)).length), most = Math.max(...hits); if (!fields.length || most < some.length * .7) continue;
    const { rows } = fields[hits.indexOf(most)]; let line = [p[0]];
    for (const q of [...p.slice(1), [1e9, 1e9] as P]) {
      if (far(q, line[line.length - 1]) > 5) { const keep = [line[0], ...line.slice(1, -1).filter((_, n) => n % 4 === 3), line[line.length - 1]]; if (far(keep[0], keep[keep.length - 1]) > 3) rows.push(flat(keep)); line = []; }
      line.push(q);
    }
  }

  // Doors: a small wedge of path widens from each front door to the road.
  const doors: number[][] = drawn.filter(({ p, at }) => 'fill' in at && p.length === 6 && at['stroke-width'] === '2' && at.fill === at.stroke).map(o => o.p[1]); doors.push(...lamps.map(l => l.slice(0, 2)));
  for (const h of houses) { const side = (q: number[]) => Math.min(...h.p.map((u, i) => { const v = h.p[(i + 1) % h.p.length]; return far(q, [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]); })), near = least(doors, side); if (near && side(near) < 2.5) h.door = flat([near]); }

  const pop = />Pop\. ?(\d+)</.exec(svg), lines = (k: string, w?: number) => parts<Line>(F, k).map(g => ({ w: g.width ?? w, p: flat(flip(g.coordinates)) })), rings = (k: string) => geo<P[][]>(F, k).map(g => flat(flip(g[0])));
  return {
    name, ...(link && { link }), pop: pop ? +pop[1] : null, half, houses: houses.map((h): VillageHouse => ({ p: flat(h.p), roof: h.roof || '#BD9D87', ...(h.lit && { lit: 1 }), ...(h.door && { door: h.door }) })), wells: rings('prisms'),
    squares: rings('squares'), roads: lines('roads', 1.4), fields: fields.map(f => ({ p: flat(f.p), rows: f.rows })), trees, lamps: lamps.map(l => l.map(r1)), water: rings('water'), planks: lines('planks', 1.4),
  };
}

const SCALE = 4, MARGIN = 170; // the JSON is this much larger than the drawing; land kept round the outermost houses
type Matrix = [number, number, number, number, number, number];
/** The matrix m followed by an SVG transform. */
function turned(m: Matrix, text = ''): Matrix {
  for (const [, kind, args] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = args.trim().split(/[ ,]+/).map(Number), cos = Math.cos(v[0] * Math.PI / 180), sin = Math.sin(v[0] * Math.PI / 180);
    const t = { translate: [1, 0, 0, 1, v[0], v[1] ?? 0], scale: [v[0], 0, 0, v[v.length - 1], 0, 0], rotate: [cos, sin, -sin, cos, 0, 0], matrix: v }[kind]; if (!t) throw Error('The .svg file is drawn in a way that is not known here. The City Generator may have changed since.');
    const [a, b, c, d, e, f] = m; m = [a * t[0] + c * t[1], b * t[0] + d * t[1], a * t[2] + c * t[3], b * t[2] + d * t[3], a * t[4] + c * t[5] + e, b * t[4] + d * t[5] + f];
  }
  return m;
}
interface Shape { p: P[]; at: Record<string, string> }
const shapes = (t: Tag, m: Matrix): Shape[] => t.in.flatMap(k => k.name === 'g' ? shapes(k, turned(m, k.at.transform)) : k.name !== 'path' || !k.at.fill && !k.at.stroke ? []
  : [{ p: [...(k.at.d ?? '').matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(([, x, y]): P => [(m[0] * +x + m[2] * +y + m[4]) * SCALE, (m[1] * +x + m[3] * +y + m[5]) * SCALE]), at: k.at }]);
const same = (a: P, b: P) => a[0] === b[0] && a[1] === b[1], open = (p: P[]) => p.length > 1 && same(p[0], p[p.length - 1]) ? p.slice(0, -1) : p;
/** An outline with fewer points, without its first one again at the end. */
const ring = (line: P[], gap: number): P[] => { const p = open(line); let k = 0; p.forEach((v, i) => { if (far(p[0], v) > far(p[0], p[k])) k = i; }); return [...simplify(p.slice(0, k + 1), gap).slice(0, -1), ...simplify([...p.slice(k), p[0]], gap).slice(0, -1)]; };

export function readCity(json: string, svg: string, name: string, link?: string): City {
  const F = featuresOf(json, 'city'), page = tags(svg).in.find(t => t.name === 'svg')?.in.find(t => t.name === 'g'); let drawing: Tag | undefined, size = 0;
  for (const g of page?.in ?? []) { const n = g.at.transform?.includes('scale(') ? all(g).length : 0; if (n > size) { size = n; drawing = g; } } if (!drawing) throw Error('The .svg file is not from the City Generator.');
  const drawn = shapes(drawing, [1, 0, 0, 1, 0, 0]), houses = geo<P[][]>(F, 'buildings').map(b => open(flip(b[0]))), centres = houses.map(h => mean(h) as P), wells = geo<P[][]>(F, 'prisms').map(p => flip(p[0]));
  const corners = new Set(drawn.flatMap(s => s.p.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`))), there = ([[x, y]]: P[]) => [-1, 0, 1].some(i => [-1, 0, 1].some(j => corners.has(`${Math.round(x) + i},${Math.round(y) + j}`)));
  if (houses.filter(there).length < houses.length * .4) throw Error(OTHERS); // of its own drawing it is nearly nine in ten, of another not one
  // The wall is a thick stroke with a thinner one of the wall's colour over it; what is filled with that colour is solid.
  const strokes = drawn.filter(({ p, at }) => p.length === 2 && at.stroke && at['stroke-width'] === '1.6' && !at.fill), ink = strokes[0]?.at.stroke, walls = strokes.filter(s => s.at.stroke === ink).map(s => s.p);
  const dark = ink ?? least(drawn.map(s => s.at.fill).filter(f => f?.startsWith('#')), rgb), towers: number[][] = [], gates: P[][] = [], solid = new Set<number>();
  const cells = new Map<string, number[]>(), cell = (c: P, i = 0, j = 0) => `${Math.floor(c[0] / 60) + i},${Math.floor(c[1] / 60) + j}`; centres.forEach((c, i) => { const k = cell(c), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }); // houses by squares of 60 m, so that each is compared with its neighbours only
  const about = (c: P) => [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => cells.get(cell(c, i, j)) ?? []));
  for (const { p, at } of drawn) {
    if (at.fill !== dark || !p.length) continue; const q = open(p), c = mean(q) as P;
    if (at.d.includes('Q')) { let w = 0; for (const a of q) for (const b of q) w = Math.max(w, far(a, b)); towers.push([...c, w / 2]); continue; } // a round tower; those of the castle are wider
    const house = about(c).sort((a, b) => a - b).find(i => Math.abs(centres[i][0] - c[0]) < .3 && centres[i][1] - c[1] > -.3 && centres[i][1] - c[1] < 5.5 && houses[i].length === q.length); // solid buildings are drawn up to 5 m too far north, to look tall
    if (house !== undefined) solid.add(house); else if (q.length === 4 && walls.length && q.every((v, i) => Math.abs(far(q.at(i - 1), v) - 16) < 1)) gates.push(q); // one of the two square towers of a gate; what is smaller is a monument
  }
  const pairs: [P[], P[]][] = []; while (gates.length > 1) { const a = gates.shift(), b = least(gates, g => far(mean(g), mean(a))); gates.splice(gates.indexOf(b), 1); pairs.push([a, b]); } // the towers of a gate stand closest to each other
  const rings = parts<Ring>(F, 'walls').map(w => flip(w.coordinates[0])), keeps = rings.filter(w => centres.filter(c => inside(c, w)).length < 10), town = rings.find(w => !keeps.includes(w)) ?? []; // the castle has a wall of its own round it alone, also where the city has none
  const kind = (i: number) => !solid.has(i) ? 0 : keeps.some(k => inside(centres[i], k)) ? 2 : 1;

  // The piece of country that is shown: a square round the houses, leaving out farms that lie far off.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; houses.forEach((h, i) => { if (about(centres[i]).some(o => o !== i && far(centres[o], centres[i]) < 60)) for (const [x, y] of h) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  if (x1 < x0) throw Error('There are too few houses in the .json file.');
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, half = Math.ceil(Math.max(x1 - x0, y1 - y0) / 2 + MARGIN), put = (p: number[][]) => p.flatMap(([x, y]) => [r1(x - cx), r1(y - cy)]);
  const shown = (p: P[]) => p.some(([x, y]) => Math.abs(x - cx) < half && Math.abs(y - cy) < half), whole = (p: P[]) => p.every(([x, y]) => Math.abs(x - cx) < half - 5 && Math.abs(y - cy) < half - 5);
  const districts = parts<Ring>(F, 'districts').map(g => ({ name: String(g.name ?? ''), p: flip(g.coordinates[0]) })), lines = (k: string, gap = 0) => parts<Line>(F, k).map(g => ({ w: g.width, p: put(gap ? simplify(flip(g.coordinates), gap) : flip(g.coordinates)) })), areas = (k: string, gap: number) => geo<P[][]>(F, k).map(g => put(ring(flip(g[0]), gap)));
  return {
    name, ...(link && { link }), half, houses: houses.flatMap((h, i) => whole(h) ? [[kind(i), districts.findIndex(d => inside(centres[i], d.p)), ...put(h)]] : []),
    ring: put(town), walls: walls.map(put), towers: towers.map(t => [...put([t]), r1(t[2])]), gates: pairs.map(([a, b]) => [put(a), put(b)]),
    roads: lines('roads', .4), rivers: lines('rivers', .4).map(r => ({ ...r, w: r1(r.w) })), planks: lines('planks'), water: areas('water', .3), squares: areas('squares', .1), greens: areas('greens', .3), wells: wells.map(put), trees: put(flip(geo<P>(F, 'trees'))),
    fields: geo<P[][]>(F, 'fields').filter(f => shown(flip(f[0]))).map(f => put(ring(flip(f[0]), .8))), districts: districts.map(d => ({ name: d.name, p: put(ring(d.p, 1)) })),
  };
}

/** The place of the two files. Throws an Error that tells whoever chose them what to do. */
export function readPlace(maker: Maker, json: string, svg: string, name: string, link: string): Settled {
  try { return maker === 'village' ? { maker, place: readVillage(json, svg, name, link) } : { maker, place: readCity(json, svg, name, link) }; }
  catch (e) { if (e instanceof TypeError || e instanceof RangeError) { console.error(e); throw Error('The files are damaged, or the generator has changed since. Export them again.', { cause: e }); } throw e; }
}
