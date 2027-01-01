// Reads a map as Watabou's Perilous Shores exports it, the .json and the .svg together, into what the generator takes. The same as tools/extract.py does for the
// maps of the web page, and test/extract.test.ts holds the two to each other. No DOM, so that it can be tested, and it says in plain words what is wrong with a file.
import { COLS, ROWS, latticeOf } from './hex';
import type { Tops } from './hex';
import type { DrawnMap, Hex, Terrain, Town } from './types';

export type P = [x: number, y: number];
export interface Tag { name: string; at: Record<string, string>; in: Tag[] }

/** Where such a map is drawn, with either kind of hex: at any other size Perilous Shores lays out another number of them. */
export const DRAW: Record<Tops, string> = { pointy: 'https://watabou.github.io/perilous-shores/?w=1800&h=1800&hexes=1', flat: 'https://watabou.github.io/perilous-shores/?w=1800&h=1800&hexes=2' };
const TERRAIN: Terrain[] = ['water', 'mountain', 'forest-dark', 'forest-light', 'forest-dead', 'desert', 'plains', 'swamp'];

/** The drawing as a tree of tags. The file is written by a machine, so it needs no more than this. */
export function tags(svg: string): Tag {
  const top: Tag = { name: '', at: {}, in: [] }, stack = [top];
  for (const [, end, name, rest, single] of svg.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g)) {
    if (end) { if (stack.length > 1) stack.pop(); continue; }
    const tag: Tag = { name: name.replace(/^.*:/, ''), at: {}, in: [] }; for (const [, k, a, b] of rest.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) tag.at[k] = a ?? b;
    stack[stack.length - 1].in.push(tag); if (!single) stack.push(tag);
  }
  return top;
}
export const all = (t: Tag): Tag[] => [t, ...t.in.flatMap(all)];

const numbers = (s: string) => (s.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) || []).map(Number), far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** To so many places, and a tie to the even one, as Python does it. */
export const rounded = (v: number, places = 0) => { const m = 10 ** places, n = v * m, low = Math.floor(n); return (Number.isInteger(v * 4) && n - low === .5 ? low + (low & 1 ? 1 : 0) : Math.round(Math.abs(+v.toFixed(places)) * m) * Math.sign(v)) / m + 0; };
/** The middle of some points. The sum carries along what rounding loses, as Python's does, or a road would lie a hair elsewhere now and then. */
export const mean = (p: P[]) => [0, 1].map(i => { let s = 0, lost = 0; for (const v of p) { const t = s + v[i]; lost += Math.abs(s) >= Math.abs(v[i]) ? s - t + v[i] : v[i] - t + s; s = t; } return (s + lost) / p.length; });
const flat = (p: number[][]) => p.flatMap(v => v.map(n => rounded(n, 1)));
const area = (p: P[]) => p.reduce((s, b, i) => { const a = p.at(i - 1); return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** Outlines in straight pieces: a curve gives its end only. */
function outlines(d: string): P[][] {
  const out: P[][] = []; for (const [, cmd, args] of d.matchAll(/([MLQCZz])([^MLQCZz]*)/g)) { const n = numbers(args); if (cmd === 'M') out.push([]); if (n.length > 1 && out.length) out[out.length - 1].push([n[n.length - 2], n[n.length - 1]]); }
  return out.filter(s => s.length > 1);
}
export function simplify(p: P[], gap: number): P[] {
  if (p.length < 3) return p; const keep = p.map((_, i) => !i || i === p.length - 1), todo = [[0, p.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(), [ax, ay] = p[a], [bx, by] = p[b], L = Math.hypot(bx - ax, by - ay); let most = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const [x, y] = p[i], d = L > 1e-6 ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L : Math.hypot(x - ax, y - ay); if (d > most) { most = d; at = i; } }
    if (most > gap) { keep[at] = true; todo.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
const ring = (p: P[], gap: number): P[] => { let k = 0; p.forEach((v, i) => { if (far(p[0], v) > far(p[0], p[k])) k = i; }); return [...simplify(p.slice(0, k + 1), gap).slice(0, -1), ...simplify(p.slice(k), gap)]; };
const inside = ([x, y]: number[], rings: P[][]) => { let c = false; for (const s of rings) s.forEach(([ax, ay], i) => { const [bx, by] = s[(i + 1) % s.length]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) c = !c; }); return c; };
/** A river is drawn as an outline tapering from spring to mouth; its middle line is the mean of the two banks. */
function middle(sub: P[][]): number[][] {
  let p = sub.reduce((a, b) => b.length > a.length ? b : a); if (far(p[0], p[p.length - 1]) < .01) p = p.slice(0, -1);
  const n = p.length, h = n >> 1, at = (i: number) => p[(i % n + n) % n]; let least = Infinity, s = 0;
  for (let k = 0; k < n; k++) { let miss = 0; for (let i = 0; i < h; i += Math.max(1, Math.floor(h / 40))) miss += far(at(k + i), at(k - 1 - i)); if (miss < least) { least = miss; s = k; } } // the split that best pairs opposite banks
  const c = Array.from({ length: h }, (_, i) => { const a = at(s + i), b = at(s - 1 - i); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, far(a, b)]; });
  return c[0][2] > c[c.length - 1][2] ? c.reverse() : c;
}

/** What is used of the .json file of Perilous Shores. Anybody may have written it, so none of it is taken on trust. */
interface RawPlace { name: string; type?: string; link?: string; info?: unknown; seed?: unknown }
interface RawHex { q: number; r: number; terrain?: string; town?: RawPlace; danger?: RawPlace }
interface Raw { hexes?: Record<string, RawHex>; bp?: { seed?: unknown }; layout?: string; name?: unknown; origin?: unknown; features?: DrawnMap['regions']; roads?: Record<string, DrawnMap['roadHexes'][number]>; rivers?: Record<string, { channel: DrawnMap['riverEdges'] }> }

/** The map of the two files. Throws an Error that tells whoever chose them what to do. One with flat tops, which has 26 columns of 22, is turned as its land is: see hex.ts. */
export function readMap(json: string, svg: string): DrawnMap {
  let D: Raw; try { D = JSON.parse(json) as Raw; } catch { throw Error('The .json file cannot be read. Save it again.'); }
  if (!D?.hexes || !D.bp || !D.roads || !D.rivers || !D.features) throw Error('The .json file is not a map from Perilous Shores.');
  let list = Object.values(D.hexes); if (!list.length) throw Error('This map has no hexes. Turn the hexes on in Perilous Shores, and save it again.');
  const wide = Math.max(...list.map(h => h.q)) + 1, high = Math.max(...list.map(h => h.r)) + 1;
  const columns = D.layout === 'odd-q', { hexCentre, fromMap } = latticeOf({ tops: columns ? 'flat' : undefined });
  if (D.layout && D.layout !== 'odd-r' && !columns || wide !== (columns ? ROWS : COLS) || high !== (columns ? COLS : ROWS) || list.length !== COLS * ROWS || !list.every(h => Number.isInteger(h.q) && Number.isInteger(h.r))) throw Error(`This map is ${wide} by ${high} hexes, and it has to be ${COLS} by ${ROWS}, or ${ROWS} by ${COLS} with flat tops. Draw it at 1800 by 1800, with a link above.`);
  const own = (s: string) => columns ? String(s).replace(/q(\d+)_r(\d+)/g, (_, q: string, r: string) => `q${+r}_r${ROWS - 1 - +q}`) : s, lines = (d: string) => columns ? outlines(d).map(s => s.map(p => fromMap(...p))) : outlines(d); if (columns) list = list.map(h => ({ ...h, q: h.r, r: ROWS - 1 - h.q }));

  const root = tags(svg).in.find(t => t.name === 'svg'), layers = root?.in.find(g => g.at.transform)?.in; if (!layers || layers.length < 7) throw Error('The .svg file is not a map from Perilous Shores.');
  // The roads and the drawings lie right below the hexes. Counted from the other end they do not: later maps have one layer more.
  const top = layers.findLastIndex(l => l.in.filter(g => g.at.transform).length === list.length), signs = top > 5 ? top - 1 : 6;
  const land = layers[2].in.find(p => p.at.fill === '#A5A16A'); if (!land) throw Error('The .svg file is drawn in another style, and its land cannot be told from its sea. Go back to the default style in Perilous Shores, and export it again.');
  const shore = lines(land.at.d).filter(s => Math.abs(area(s)) > 30), coast = shore.map(s => flat(ring(s, .7))), rocky = list.filter(h => h.terrain === 'rocks').map(h => hexCentre(h.q, h.r));
  // Two files of different maps would give towns in the sea.
  if (list.filter(h => (h.terrain === 'water' || h.terrain === 'rocks') === inside(hexCentre(h.q, h.r), shore)).length > list.length * .1) throw Error('The .json and the .svg file are of two different maps.');

  const forest: number[][] = [], leafy: number[][] = [], leaves: P[][] = [], rivers: number[][] = [];
  for (const p of layers[4].in) {
    const { d = '', fill } = p.at, large = () => lines(d).filter(s => Math.abs(area(s)) > 60);
    if (fill === '#585E50') for (const s of large()) forest.push(flat(ring(s, 1))); // rings that wind the other way are clearings round a village
    if (fill === '#878053') for (const s of large()) { leaves.push(s); leafy.push(flat(ring(s, 1))); } // the round-crowned woods; only the drawing tells them from the pines
    if (fill === '#8E8858') for (const s of lines(d)) { const m = mean(s); if (rocky.some(c => far(m, c) < 60) && Math.abs(area(s)) > 30) coast.push(flat(ring(s, .4))); } // rocks in the sea are small shores of their own
    if (fill === '#A9BCC8' && d.length > 3000) { const c = middle(lines(d)), w = new Map(c.map(v => [v[0] + ',' + v[1], v[2]])); rivers.push(flat(simplify(c.map(v => [v[0], v[1]] as P), .6).map(v => [...v, w.get(v[0] + ',' + v[1])]))); }
  }
  const roads = all(layers[signs - 1]).filter(p => p.name === 'path' && p.at.fill === '#981D0F').map(p => flat(lines(p.at.d).map(mean)));

  const peaks: number[][] = [], dunes: number[] = [], icons: number[][] = [];
  for (const g of layers[signs].in) {
    if (!g.at.transform) continue; const [x, y] = fromMap(...numbers(g.at.transform) as P), parts = all(g), fills = new Set(parts.map(p => p.at.fill)), n = parts.flatMap(p => (p.at.d || '').length > 10 ? numbers(p.at.d) : []); if (!n.length) continue;
    const xs = n.filter((_, i) => !(i & 1)), ys = n.filter((_, i) => i & 1), w = Math.max(...xs) - Math.min(...xs), top = Math.min(...ys);
    if (fills.has('#A1693F')) icons.push([rounded(x, 1), rounded(y, 1), rounded(w), +fills.has('#981D0F')]);
    else if (fills.has('#56564C')) peaks.push([rounded(x, 1), rounded(y, 1), rounded(w, 1), rounded(-top, 1), rounded(xs[ys.indexOf(top)], 1)]);
    else if (fills.has('#D6C9A4')) dunes.push(rounded(x), rounded(y), rounded(w));
  }

  // The file may come from anybody and ends up in the page, so a kind of town or a link of another sort is left out.
  const place = (p: RawPlace) => { const { seed, type, link, info, ...rest } = p; return { ...rest, name: String(p.name), ...(type !== undefined && { type: ['village', 'town', 'city'].includes(type) ? type as Town['type'] : 'town' }), ...(info !== undefined && { info: String(info) }), ...(/^https?:\/\//i.test(link) && { link: String(link) }) }; };
  const hexes: Hex[] = list.map(h => {
    const t: string = h.terrain ?? 'plains', o = { q: h.q, r: h.r, t: t === 'rocks' ? 'water' : TERRAIN.includes(t as Terrain) ? t : 'plains' } as Hex; if (t === 'rocks') o.rocks = 1;
    if (t.startsWith('forest') && inside(hexCentre(h.q, h.r), leaves)) o.leaf = 1; if (h.town) o.town = { type: 'town', info: '', ...place(h.town) }; if (h.danger) o.danger = place(h.danger); return o;
  });
  if (hexes.every(h => h.t === 'water')) throw Error('This map is all sea, and a party needs land to set out from.');
  const sites = new Set(hexes.flatMap(h => [h.town?.name, h.danger?.name]));
  return {
    ...(columns && { tops: 'flat' as const }), name: String(D.name || 'A map without a name'), origin: String(D.origin || ''), seed: +D.bp.seed || 1, hexes, regions: D.features.filter(f => !sites.has(f.name)).map(f => columns ? { ...f, hexes: f.hexes.map(own) } : f), roadHexes: Object.values(D.roads).map(p => columns ? p.map(own) : p), riverEdges: Object.values(D.rivers).flatMap(r => columns ? r.channel.map(own) : r.channel),
    coast, forest, rivers, roads, peaks, dunes, icons, ...(leafy.length && { leafy }),
  };
}
