// A generated world as a flat map: drawn straight from its chart, hex by hex, without the 3D land and in a second or two. It is what the page shows while a world is made,
// and the picture of its Atlas scene. In the scene it lies exactly under the same hexes as the 3D map (flatOf in bridge.ts), so one can take the other's place.
import { COLS, HW, OX, OY, ROWS, curve, hash, key, latticeOf, mix } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import { charted, type Chart } from '../generator/chart';
import { openIn } from '../generator/shards';
import { REALMS } from '../generator/world';
import type { Hex } from '../generator/types';
import STYLES from '../data/styles.json';
import { SIGNS, markAt, type shownOn } from '../party/hexnotes';
import { SCALE, flatOf } from './bridge';

interface Style { ground: string[]; light: string[]; dark: string[]; rock: string }
export const SEA = '#7f9bb3';
const HOME: Style = { ground: ['#c9bd86'], light: ['#8a9c5a'], dark: ['#4f6a4c'], rock: '#a39a8c' }, INK = '#3a3426', PAPER = '#f7f4eb', RED = '#892b21', SAND = '#e3c78f', BOG = '#86906a', DEAD = '#8a7866';
const HAND = 'Neucha,"Comic Sans MS",cursive', DIGITS = '"Share Tech Mono",monospace';
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), blend = (a: string, b: string, t: number) => { const u = rgb(a), v = rgb(b); return `rgb(${u.map((n, i) => Math.round(mix(n, v[i], t)))})`; };
const hexed = (c: string) => '#' + c.match(/\d+/g).map(n => (+n).toString(16).padStart(2, '0')).join(''), toned = (a: string, b: string, t: number) => hexed(blend(a, b, t));
const styleOf = (h: Hex) => (STYLES as Record<string, Style>)[h.land] ?? HOME;
/** The ground under what grows on it. */
function groundOf(h: Hex): string {
  const S = styleOf(h), g = S.ground[0]; const c = h.t === 'desert' ? toned(SAND, g, .25) : h.t === 'swamp' ? toned(BOG, g, .25) : h.t === 'mountain' ? toned(S.rock, g, .45) : h.t === 'forest-dead' ? toned(g, DEAD, .4) : h.t === 'forest-light' ? toned(g, S.light[0], .55) : h.t === 'forest-dark' ? toned(g, S.dark[0], .5) : g;
  const v = hash(h.q, h.r, 21); return toned(c, v < .5 ? '#000000' : '#ffffff', Math.abs(v - .5) * .09);
}

type Point = [number, number];
/** The outline of a hex on the map, a little uneven, as if drawn by hand. Two hexes side by side have the same side in common. */
function outline(L: Lattice, q: number, r: number): Point[][] {
  const [x, z] = L.hexCentre(q, r), at = (n: number): Point => [x + 50 * Math.cos((n - .5) * Math.PI / 3), z + 50 * Math.sin((n - .5) * Math.PI / 3)], id = (p: Point) => [Math.round((p[0] - OX) / (HW / 2)), Math.round((p[1] - OY) / 25)], off = (i: number, j: number, n: number, by: number) => (hash(i, j, n) - .5) * by;
  const corner = (n: number): Point => { const p = at(n), [i, j] = id(p); return [p[0] + off(i, j, 31, 9), p[1] + off(i, j, 32, 9)]; };
  return [0, 1, 2, 3, 4, 5].map(n => {
    const [i, j] = id(at(n)), [k, l] = id(at(n + 1)), turned = i > k || i === k && j > l, a = corner(turned ? n + 1 : n), b = corner(turned ? n : n + 1), long = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (a[1] - b[1]) / long, nz = (b[0] - a[0]) / long;
    const side = [0, .25, .5, .75, 1].map((t, m): Point => { const w = m % 4 ? off(i + k, j + l, 33 + m, 11) : 0; return L.toMap(mix(a[0], b[0], t) + nx * w, mix(a[1], b[1], t) + nz * w); }); return turned ? side.reverse() : side;
  });
}

/* ---------- what stands on the ground: each round its own foot, y downwards ---------- */
type Pen = CanvasRenderingContext2D;
const poly = (g: Pen, p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };
function fir(g: Pen, x: number, y: number, s: number, c: string) {
  g.fillStyle = INK; g.fillRect(x - .8 * s, y - 2 * s, 1.6 * s, 3 * s); g.fillStyle = c; poly(g, [x, y - 17 * s, x + 6 * s, y - 2 * s, x - 6 * s, y - 2 * s]); g.fill(); g.stroke(); g.fillStyle = '#0000002e'; poly(g, [x, y - 17 * s, x + 6 * s, y - 2 * s, x + 1 * s, y - 2 * s]); g.fill();
}
function broad(g: Pen, x: number, y: number, s: number, c: string) {
  g.fillStyle = INK; g.fillRect(x - .9 * s, y - 4 * s, 1.8 * s, 5 * s); g.fillStyle = c; g.beginPath(); g.arc(x, y - 9 * s, 6.4 * s, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ffffff30'; g.beginPath(); g.arc(x - 2 * s, y - 11 * s, 2.8 * s, 0, 7); g.fill();
}
function bare(g: Pen, x: number, y: number, s: number) { g.beginPath(); for (const [a, b, c, d] of [[0, 1, 0, -14], [0, -6, -5, -12], [0, -8, 5, -14], [0, -4, 4, -8]]) { g.moveTo(x + a * s, y + b * s); g.lineTo(x + c * s, y + d * s); } g.stroke(); }
function peak(g: Pen, x: number, y: number, s: number, lean: number, rock: string, snow: boolean) {
  const w = 21 * s, h = 34 * s, t = x + lean * 5 * s; g.fillStyle = toned(rock, '#ffffff', .16); poly(g, [x - w, y, x - w * .45, y - h * .5, t, y - h, x + w * .5, y - h * .45, x + w, y]); g.fill();
  g.fillStyle = toned(rock, '#1c1a22', .34); poly(g, [t, y - h, x + w * .5, y - h * .45, x + w, y, x + w * .1, y, x - w * .06, y - h * .4]); g.fill();
  if (snow) { g.fillStyle = '#fbfdff'; poly(g, [t, y - h, x + w * .33, y - h * .62, x + w * .1, y - h * .56, x - w * .06, y - h * .66, x - w * .3, y - h * .6]); g.fill(); }
  poly(g, [x - w, y, x - w * .45, y - h * .5, t, y - h, x + w * .5, y - h * .45, x + w, y]); g.stroke();
}
function house(g: Pen, x: number, y: number, s: number) { g.fillStyle = PAPER; g.fillRect(x - 5 * s, y - 6 * s, 10 * s, 6 * s); g.strokeRect(x - 5 * s, y - 6 * s, 10 * s, 6 * s); g.fillStyle = RED; poly(g, [x - 6.5 * s, y - 6 * s, x, y - 12 * s, x + 6.5 * s, y - 6 * s]); g.fill(); g.stroke(); }
function tower(g: Pen, x: number, y: number, s: number) { g.fillStyle = PAPER; g.fillRect(x - 3.5 * s, y - 16 * s, 7 * s, 16 * s); g.strokeRect(x - 3.5 * s, y - 16 * s, 7 * s, 16 * s); g.fillStyle = RED; poly(g, [x - 5 * s, y - 16 * s, x, y - 25 * s, x + 5 * s, y - 16 * s]); g.fill(); g.stroke(); }
/** A settlement, its middle in the middle of the hex: houses, with a wall round a town, and towers in a city. */
function settled(g: Pen, x: number, y: number, type: string) {
  g.lineWidth = 1.3; g.strokeStyle = INK; if (type === 'village') { house(g, x - 8, y + 1, .95); house(g, x + 8, y - 1, .85); house(g, x, y + 9, 1.05); return; }
  const s = type === 'city' ? 1.3 : 1; g.fillStyle = '#d8cdb0'; g.beginPath(); g.ellipse(x, y + 3, 21 * s, 14 * s, 0, 0, 7); g.fill(); g.stroke(); if (type === 'city') { tower(g, x + 2, y - 2, 1.25); tower(g, x - 15, y + 3, .85); tower(g, x + 18, y + 3, .85); }
  for (const [a, b] of [[-10, 0], [9, -1], [-1, 5], [-13, 8], [12, 8]]) house(g, x + a * s, y + b * s, .8); g.lineWidth = 3.4; g.strokeStyle = '#6d6554'; g.beginPath(); g.ellipse(x, y + 3, 21 * s, 14 * s, 0, .1, Math.PI - .1); g.stroke();
}
/** The mouth of a dungeon. */
function mouth(g: Pen, x: number, y: number) { g.lineWidth = 1.6; g.strokeStyle = INK; g.fillStyle = '#8d8574'; poly(g, [x - 17, y + 10, x - 15, y - 6, x - 6, y - 15, x + 7, y - 14, x + 15, y - 4, x + 17, y + 10]); g.fill(); g.stroke(); g.fillStyle = '#1d1913'; g.beginPath(); g.moveTo(x - 8, y + 10); g.lineTo(x - 8, y); g.arc(x, y, 8, Math.PI, 0); g.lineTo(x + 8, y + 10); g.fill(); }

/** A name on the map. half: how far it reaches to either side. */
interface Name { text: string; size: number; gap: number; x: number; y: number; half: number; colour: string; rim: string }
/** All there is to know of a world before any of it is drawn. It takes a while, and serves for every piece of the picture. P: where the hexes lie on the map. sides: the outlines of the land. order: the hexes from the north down. names: once they have found their places. */
interface Survey { C: Chart; L: Lattice; hexes: Hex[]; P: Point[]; of: Map<string, Hex>; sides: Map<Hex, Point[][]>; lies: (q: number, r: number) => boolean; streams: { from: number; to: number; line: number[][] }[]; roads: number[][][]; clear: (x: number, z: number, by: number) => boolean; order: [number, Hex][]; names?: Name[] }
type Breath = () => Promise<void> | undefined | void;
/** A piece of the map, from its left and upper edge to its right and lower one. */
type Box = readonly [number, number, number, number];
const dry = (h?: Hex) => !!h && h.t !== 'water';
const BESIDE = [[1, 0], [.5, 1], [-.5, 1], [-1, 0], [-.5, -1], [.5, -1]]; // the neighbour across each side, from the land's own east on clockwise
const across = (L: Lattice, q: number, r: number, n: number): [number, number] => { const [a, b] = BESIDE[n]; return [b ? q + a - .5 + L.odd(r) : q + a, r + b]; };

async function survey(C: Chart, breath: Breath): Promise<Survey> {
  const L = latticeOf(C), hexes = charted(C), P = hexes.map(h => L.toMap(...L.hexCentre(h.q, h.r))), sides = new Map<Hex, Point[][]>(), lies = openIn(C);
  for (const h of hexes) if (dry(h) && lies(h.q, h.r)) { sides.set(h, outline(L, h.q, h.r)); await breath(); }
  // what grows keeps clear of rivers and roads
  const busy = new Map<string, Point[]>(), clear = (x: number, z: number, by: number) => { const a = Math.floor(x / 60), b = Math.floor(z / 60); for (let i = a - 1; i < a + 2; i++) for (let j = b - 1; j < b + 2; j++) for (const p of busy.get(i + ',' + j) ?? []) if (Math.hypot(p[0] - x, p[1] - z) < by) return false; return true; };
  const keep = (line: number[][]) => { for (const [x, z] of line) { const k = Math.floor(x / 60) + ',' + Math.floor(z / 60); const b = busy.get(k); if (b) b.push([x, z]); else busy.set(k, [[x, z]]); } };
  const streams = C.rivers.map(r => ({ from: r.from, to: r.to, line: curve(r.p.map(([x, z]) => L.toMap(x, z)), 8) })); for (const s of streams) keep(s.line);
  const roads = C.roads.map(road => curve(road.map(i => { const h = hexes[i], still = h.town ? 0 : 20; return [P[i][0] + (hash(h.q, h.r, 51) - .5) * still, P[i][1] + (hash(h.q, h.r, 52) - .5) * still]; }), 8)); roads.forEach(keep); await breath();
  return { C, L, hexes, P, of: new Map(hexes.map(h => [key(h.q, h.r), h])), sides, lies, streams, roads, clear, order: [...hexes.entries()].sort((a, b) => P[a[0]][1] - P[b[0]][1]) };
}

/** Draws a world, or as much of it as lies in the box, into a context that counts in the land's own units, with north at the top. fine: large enough for names and numbers. breath: awaited now and then, so that the page can go on meanwhile. */
async function draw(g: Pen, V: Survey, fine: boolean, breath: Breath, box?: Box) {
  const { C, L, hexes, P, of, sides, lies, streams, clear } = V, on = (h: Hex) => lies(h.q, h.r), near = (x: number, y: number, by: number) => !box || x > box[0] - by && x < box[2] + by && y > box[1] - by && y < box[3] + by, by = (i: number, far: number) => near(P[i][0], P[i][1], far); g.lineJoin = g.lineCap = 'round';
  const land = hexes.flatMap((h, i) => { const s = by(i, 150) && sides.get(h); return s ? [[h, s] as const] : []; }); // a hex reaches 60 from its middle, and the shallows 75 from the coast
  // the coast: the sides that land has in common with water, lighter shallows round it
  const coast = new Path2D();
  for (const [h, s] of land) s.forEach((side, n) => { const [q, r] = across(L, h.q, h.r, n); if (dry(of.get(key(q, r))) || !lies(q, r)) return; side.forEach((p, i) => coast[i ? 'lineTo' : 'moveTo'](...p)); });
  for (const [w, c] of [[150, '#87a3b9'], [96, '#93afc2'], [46, '#a6c0cd']] as const) { g.lineWidth = w; g.strokeStyle = c; g.stroke(coast); await breath(); }
  g.strokeStyle = '#ffffff3a'; g.lineWidth = 1.6; for (const [i, h] of hexes.entries()) if (!dry(h) && by(i, 40) && hash(h.q, h.r, 41) < .3) { const x = P[i][0] + (hash(h.q, h.r, 42) - .5) * 34, z = P[i][1] + (hash(h.q, h.r, 43) - .5) * 30; g.beginPath(); g.moveTo(x - 12, z); g.quadraticCurveTo(x - 6, z - 6, x, z); g.quadraticCurveTo(x + 6, z - 6, x + 12, z); g.stroke(); }
  g.lineWidth = 1.5; for (const [h, s] of land) { g.beginPath(); for (const side of s) for (const p of side) g.lineTo(...p); g.closePath(); g.fillStyle = g.strokeStyle = groundOf(h); g.fill(); g.stroke(); await breath(); }
  g.lineWidth = 3; g.strokeStyle = '#46504e'; g.stroke(coast); await breath();

  // rivers and roads
  for (const [more, c] of [[2.6, '#4d6a80'], [0, '#8fb0c6']] as const) { g.strokeStyle = c; for (const { from, to, line } of streams) for (let i = 1; i < line.length; i++) { if (!near(line[i][0], line[i][1], 80)) continue; g.lineWidth = 1.5 * mix(from, to, i / line.length) + more; g.beginPath(); g.moveTo(line[i - 1][0], line[i - 1][1]); g.lineTo(line[i][0], line[i][1]); g.stroke(); } await breath(); }
  const roads = new Path2D(); for (const line of V.roads) if (line.some(p => near(p[0], p[1], 80))) line.forEach((p, i) => roads[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
  g.lineWidth = 6; g.strokeStyle = '#5b4a30a0'; g.stroke(roads); g.lineWidth = 3.4; g.strokeStyle = '#eadcb4'; g.stroke(roads); await breath();

  // what grows and stands, from the north down, so that the nearer covers the farther
  for (const [i, h] of V.order) {
    if (!by(i, 110) || !dry(h) || !on(h)) continue; await breath(); const [x, z] = P[i], S = styleOf(h), v = (n: number) => hash(h.q, h.r, n), built = !!(h.town || h.danger), room = built ? 25 : 0; g.strokeStyle = INK; g.lineWidth = 1;
    if (h.t === 'mountain') { const snow = (REALMS[h.land]?.snow ?? 0) > 0 || v(60) > .72, rock = toned(S.rock, '#6f675c', .3); g.lineWidth = 1.5; if (!built) { peak(g, x - 19 + v(61) * 6, z + 3, .74 + v(62) * .2, v(63) - .5, rock, false); peak(g, x + 20 - v(64) * 6, z + 8, .7 + v(65) * .22, v(66) - .5, rock, false); peak(g, x - 2 + (v(67) - .5) * 10, z + 25, 1.12 + v(68) * .24, v(69) - .5, rock, snow); } else { peak(g, x - 28, z + 2, .5, 0, rock, snow); peak(g, x + 28, z + 2, .5, 0, rock, snow); } continue; }
    if (h.t.startsWith('forest')) {
      const c = toned(h.t === 'forest-light' ? S.light[0] : S.dark[0], '#2c3a26', h.t === 'forest-light' ? .08 : .16), spots: Point[] = []; for (let n = 0; n < 34 && spots.length < 12; n++) { const a = v(70 + n) * Math.PI * 2, d = Math.sqrt(v(100 + n)) * 38, p: Point = [x + Math.cos(a) * d, z + Math.sin(a) * d + 6]; if (d < room || !clear(p[0], p[1] - 4, 9) || spots.some(o => Math.hypot(o[0] - p[0], (o[1] - p[1]) * 1.4) < 12)) continue; spots.push(p); }
      spots.sort((a, b) => a[1] - b[1]).forEach(([a, b], n) => { const s = .95 + v(130 + n) * .35, tone = toned(c, v(140 + n) < .5 ? '#000000' : '#ffffff', v(150 + n) * .1); if (h.t === 'forest-dead') { g.lineWidth = 1.7; bare(g, a, b, s); } else if (h.leaf) broad(g, a, b, s, tone); else fir(g, a, b, s, tone); }); continue;
    }
    for (let n = 0; n < (h.t === 'plains' ? 4 : 6); n++) {
      const a = x + (v(160 + n) - .5) * 62, b = z + (v(170 + n) - .5) * 58; if (Math.hypot(a - x, b - z) < room || !clear(a, b, 9)) continue; g.beginPath(); g.lineWidth = 1.3; g.strokeStyle = h.t === 'desert' ? '#a8884f' : h.t === 'swamp' ? '#46523a' : '#4a4a2c5c';
      if (h.t === 'desert') { g.moveTo(a - 9, b); g.quadraticCurveTo(a - 1, b - 8, a + 9, b + 1); } else { if (h.t === 'swamp') { g.moveTo(a - 8, b + 1); g.lineTo(a + 8, b + 1); } for (const d of [-3.5, 0, 3.5]) { g.moveTo(a + d * .5, b); g.lineTo(a + d, b - (h.t === 'swamp' ? 8 : 5)); } } g.stroke();
    }
  }
  for (const [i, h] of hexes.entries()) if (by(i, 60) && on(h)) { if (h.town) settled(g, ...P[i], h.town.type); else if (h.danger) mouth(g, ...P[i]); } await breath(); if (C.open) await blank(g, L, lies, near, breath); if (!fine) return;

  // numbers, as on the 3D map, and names
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `11px ${DIGITS}`; g.fillStyle = '#26251bb0'; for (const [i, h] of hexes.entries()) if (by(i, 60) && on(h)) g.fillText(L.num(h.q, h.r), P[i][0], P[i][1] - 32.5); await breath();
  for (const { text, size, gap, x, y, half, colour, rim } of V.names ??= await named(g, V, breath)) { if (!near(x, y, half + size)) continue; g.font = `${size}px ${HAND}`; g.letterSpacing = gap + 'px'; g.lineWidth = size / 4; g.strokeStyle = rim; g.fillStyle = colour; g.strokeText(text, x, y); g.fillText(text, x, y); } g.letterSpacing = '0px';
}
/** Finds a place for every name. A region's name makes way for those of the places in it. */
async function named(g: Pen, { C, hexes, P, lies }: Survey, breath: Breath): Promise<Name[]> {
  const on = (h: Hex) => lies(h.q, h.r), names: Name[] = [], taken: number[][] = [], free = (b: number[]) => !taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const write = (text: string, size: number, gap: number, places: Point[], colour = PAPER, rim = '#3f4330') => { g.font = `${size}px ${HAND}`; g.letterSpacing = gap + 'px'; const half = g.measureText(text).width / 2 + 4, boxed = ([x, y]: Point) => [x - half, y - size * .6, x + half, y + size * .6], [x, y] = places.find(p => free(boxed(p))) ?? places[0]; taken.push(boxed([x, y])); names.push({ text, size, gap, x, y, half, colour, rim }); };
  const places = hexes.flatMap((h, i) => (h.town || h.danger) && on(h) ? [{ h, at: P[i] }] : []); for (const { at: [x, y] } of places) taken.push([x - 26, y - 24, x + 26, y + 20]);
  for (const kind of ['city', 'town', 'village', 'danger']) for (const { h, at: [x, y] } of places) if ((h.town?.type ?? 'danger') === kind) { const size = kind === 'city' ? 27 : kind === 'town' ? 21 : 18, down = kind === 'city' ? 40 : 34; write((h.town ?? h.danger).name, size, 0, [[x, y + down], [x, y - down - 6], [x, y + down + size]], kind === 'danger' ? '#f3dcd4' : PAPER, kind === 'danger' ? '#5c1f18' : '#3f4330'); }
  for (const [name, whole] of C.regions) { const patch = whole.filter(i => on(hexes[i])); if (patch.length < Math.min(4, whole.length)) continue; const mx = patch.reduce((s, i) => s + P[i][0], 0) / patch.length, mz = patch.reduce((s, i) => s + P[i][1], 0) / patch.length, near = patch.map(i => P[i]).sort((a, b) => Math.hypot(a[0] - mx, a[1] - mz) - Math.hypot(b[0] - mx, b[1] - mz)); write(name, patch.length > 40 ? 34 : 27, 5, near.slice(0, 40).map(([x, z]): Point => [x, z])); await breath(); }
  g.letterSpacing = '0px'; return names;
}

/** Lays blank paper over all that is not open. What was drawn there before, such as the rest of a river, is gone from the picture, and where it ends there is a line that is no coast. */
async function blank(g: Pen, L: Lattice, lies: (q: number, r: number) => boolean, near: (x: number, y: number, by: number) => boolean, breath: Breath) {
  const { x0, y0, x1, y1 } = L.frame, end = new Path2D(), shut = new Path2D(); // one shape, or the sea would show through the seams of a small picture
  for (let r = y0 * ROWS - 1; r <= (y1 + 1) * ROWS; r++) for (let q = x0 * COLS - 1; q <= (x1 + 1) * COLS; q++) { // one hex further than there are: half of some lies in the picture
    if (lies(q, r) || !near(...L.toMap(...L.hexCentre(q, r)), 70)) continue; const s = outline(L, q, r); s.flat().forEach((p, i) => shut[i ? 'lineTo' : 'moveTo'](...p)); shut.closePath();
    s.forEach((side, n) => { if (lies(...across(L, q, r, n))) side.forEach((p, i) => end[i ? 'lineTo' : 'moveTo'](...p)); }); await breath();
  }
  g.fillStyle = g.strokeStyle = PAPER; g.lineWidth = 2; g.fill(shut); g.stroke(shut); g.lineWidth = 3; g.strokeStyle = '#b3a782'; g.stroke(end);
}

/** The markers players may see, over the flat map of a world like this. */
export function stamp(g: Pen, L: Lattice, marks: ReturnType<typeof shownOn>) {
  g.lineCap = g.lineJoin = 'round'; for (const { at, sign, i } of marks) {
    const [x, y] = flatOf(L).to(...L.hexCentre(...at)), [a, b] = markAt(i); g.save(); g.translate(x + a * SCALE, y + b * SCALE); g.beginPath(); g.arc(0, 0, 10.5, 0, 7); g.fillStyle = PAPER; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#36110d'; g.stroke();
    g.scale(.68, .68); g.translate(-12, -12); g.lineWidth = 2; g.stroke(new Path2D(SIGNS[sign][1])); g.restore();
  }
}
const canvasOf = (w: number, h: number) => { const c = createEl('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = w; c.height = h; g.fillStyle = SEA; g.fillRect(0, 0, w, h); return [c, g] as const; }; // in the page's own memory: from there it reaches the screen, or a file, without a hitch

const lettered = async () => { await Promise.all([`20px ${HAND}`, `11px ${DIGITS}`].map(f => activeDocument.fonts.load(f).catch(() => {}))); };

/** The whole world, as the picture of an Atlas scene. */
export async function pictureOf(C: Chart, marks: ReturnType<typeof shownOn>, breath: Breath) {
  const F = flatOf(C), [c, g] = canvasOf(F.width, F.height), [x, y] = F.to(0, 0); await lettered(); const V = await survey(C, breath); g.setTransform(SCALE, 0, 0, SCALE, x, y); await draw(g, V, true, breath); g.resetTransform(); stamp(g, latticeOf(C), marks); return c;
}
/** The same as a map of this many pixels, whose hexes may be few pixels wide. */
export async function smallOf(C: Chart, w: number, h: number) { const F = flatOf(C), [c, g] = canvasOf(w, h), [x, y] = F.to(0, 0), still = () => {}; g.setTransform(SCALE * w / F.width, 0, 0, SCALE * h / F.height, x * w / F.width, y * h / F.height); await draw(g, await survey(C, still), false, still); return c; }

/** Draws any piece of that picture, at any size. The whole of a large world is more than a phone has room for, so the map on the website is made of pieces. */
export interface Plates {
  /** The piece w by h pixels large, whose corner lies at x and y of the picture enlarged scale times. ruled: with the hex grid. It is drawn on the same canvas each time, so take it from there before asking for the next. */
  piece(x: number, y: number, w: number, h: number, scale: number, ruled: boolean, breath?: Breath): Promise<HTMLCanvasElement>;
}
export async function platesOf(C: Chart, breath: Breath): Promise<Plates> {
  await lettered(); const V = await survey(C, breath), [ox, oy] = flatOf(C).to(0, 0), c = createEl('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  return {
    async piece(x, y, w, h, scale, ruled, rest = () => {}) {
      c.width = w; c.height = h; g.fillStyle = SEA; g.fillRect(0, 0, w, h); const k = SCALE * scale, left = x - ox * scale, top = y - oy * scale, box: Box = [left / k, top / k, (left + w) / k, (top + h) / k]; g.setTransform(k, 0, 0, k, -left, -top); await draw(g, V, true, rest, box); if (ruled) rule(g, V.L, box); g.resetTransform(); return c;
    },
  };
}
/** The hex grid, as it is in an Atlas scene made here. */
function rule(g: Pen, L: Lattice, box: Box) {
  const lines = new Path2D(), { x0, y0, x1, y1 } = L.frame; for (let r = y0 * ROWS; r < (y1 + 1) * ROWS; r++) for (let q = x0 * COLS; q < (x1 + 1) * COLS; q++) {
    const [x, z] = L.hexCentre(q, r), [a, b] = L.toMap(x, z); if (a < box[0] - 60 || a > box[2] + 60 || b < box[1] - 60 || b > box[3] + 60) continue; for (let n = 0; n < 6; n++) lines[n ? 'lineTo' : 'moveTo'](...L.toMap(x + 50 * Math.cos((n - .5) * Math.PI / 3), z + 50 * Math.sin((n - .5) * Math.PI / 3))); lines.closePath();
  }
  g.lineWidth = 1.5 / SCALE; g.strokeStyle = '#000000b3'; g.stroke(lines);
}
