// Builds the 3D scene for one town or city from src/data/cities: land and water, streets, houses, the wall, the castle and the churches.
// Units are metres. x is east, z is south. What it returns works like a village (see village.ts), and adds stand, where the party waits.
import * as THREE from 'three';
import { clamp, mix, noiseField, rng, step } from '../generator/hex';
import * as D from './detail';
import { slices } from './slices';
import { smoke } from './smoke';
import { distanceTo, painter, trace, waterSkin } from './water';
import type { Daylight } from './sky';
import type { Buf, Eye, Grown } from './village';
import type { City } from '../generator/types';

type P2 = [number, number];
type P3 = [number, number, number];
const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]), mid = (p: number[][]): P2 => [0, 1].map(j => p.reduce((s, v) => s + v[j], 0) / p.length) as P2;
const offLine = (q: number[], line: number[][]) => { let m = 1e9; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, t = clamp(((q[0] - ax) * dx + (q[1] - az) * dz) / (dx * dx + dz * dz || 1)); m = Math.min(m, Math.hypot(ax + dx * t - q[0], az + dz * t - q[1])); } return m; };
const pairs = (a: number[]): P2[] => { const o: P2[] = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };

/* ---------- shapes of houses, seen from above ---------- */
const turn = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
export const area = (p: P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const within = (q: number[], p: number[][]) => { let hit = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit; return hit; };
/** The same outline, always wound one way, without corners that are hardly there. */
export const tidy = (p: P2[]): P2[] => {
  let o = area(p) < 0 ? [...p].reverse() : [...p];
  for (let go = true; go && o.length > 3;) { go = false; for (let i = 0; i < o.length; i++) { const a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length]; if (far(a, b) < .5 || Math.abs(turn(a, b, c)) < .05 * far(a, b) * far(b, c)) { o.splice(i, 1); go = true; break; } } }
  return o;
};
/** Cuts an outline with inward corners into parts without any, each cut running on from a wall that is there. */
export const convex = (shape: P2[], deep = 0): P2[][] => {
  const p = tidy(shape), n = p.length, at = p.findIndex((b, i) => turn(p[(i + n - 1) % n], b, p[(i + 1) % n]) < 0);
  const whole = () => Math.abs(area(p)) > 3 && n > 2 ? [p] : []; if (at < 0 || n < 4 || deep > 12) return whole();
  const v = p[at]; let best: { t: number; j: number; hit: P2 } | null = null;
  for (const from of [p[(at + n - 1) % n], p[(at + 1) % n]]) {
    const l = far(from, v), dx = (v[0] - from[0]) / l, dz = (v[1] - from[1]) / l;
    for (let k = 1; k < n - 1; k++) { const j = (at + k) % n, a = p[j], b = p[(j + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], c = dx * ez - dz * ex; if (Math.abs(c) < 1e-6) continue;
      const t = ((a[0] - v[0]) * ez - (a[1] - v[1]) * ex) / c, s = ((a[0] - v[0]) * dz - (a[1] - v[1]) * dx) / c; if (t > .01 && s > -1e-6 && s < 1 + 1e-6 && (!best || t < best.t)) best = { t, j, hit: [v[0] + dx * t, v[1] + dz * t] }; }
  }
  if (!best) return whole();
  const one: P2[] = [v], two: P2[] = [best.hit]; for (let i = (at + 1) % n; ; i = (i + 1) % n) { one.push(p[i]); if (i === best.j) break; } one.push(best.hit); for (let i = (best.j + 1) % n; ; i = (i + 1) % n) { two.push(p[i]); if (i === at) break; }
  return [...convex(one, deep + 1), ...convex(two, deep + 1)];
};
/** One wall of an outline: from a to b, l long, in the direction x, z. */
interface Edge { a: P2; b: P2; l: number; x: number; z: number }
/** The roof over an outline without inward corners. Its slopes rise from the walls and meet halfway; the walls across the longest one run
 *  up to the ridge as gables, unless hipped. Heights are counted in distance from the walls: multiply them by the pitch. */
export const roofOver = (p: P2[], hipped = false) => {
  const n = p.length, edges = p.map((a, i): Edge => { const b = p[(i + 1) % n], l = far(a, b); return { a, b, l, x: (b[0] - a[0]) / l, z: (b[1] - a[1]) / l }; }), main = edges.reduce((m, e) => e.l > m.l ? e : m);
  const off = (e: Edge, q: number[]) => (q[1] - e.a[1]) * e.x - (q[0] - e.a[0]) * e.z, along = edges.filter(e => Math.abs(e.x * main.x + e.z * main.z) > .6);
  const slopes = !hipped && n > 3 && along.some(e => e.x * main.x + e.z * main.z < -.6) ? along : edges;
  const cut = (q: P2[], f: (v: P2) => number) => { const o: P2[] = []; q.forEach((a, i) => { const b = q[(i + 1) % q.length], u = f(a), v = f(b); if (u >= 0) o.push(a); if (u >= 0 !== v >= 0) { const t = u / (u - v); o.push([mix(a[0], b[0], t), mix(a[1], b[1], t)]); } }); return o; };
  const high = (q: number[]) => Math.max(0, Math.min(...slopes.map(e => off(e, q))));
  const faces = slopes.map(e => { let q = p; for (const o of slopes) if (o !== e && q.length) q = cut(q, v => off(o, v) - off(e, v)); return { e, p: q, y: q.map(v => Math.max(0, off(e, v))) }; }).filter(f => f.p.length > 2);
  const gables = edges.filter(e => !slopes.includes(e)).map(e => { const ts = [0, 1]; for (const a of slopes) for (const b of slopes) { const u = off(a, e.a) - off(b, e.a), v = off(a, e.b) - off(b, e.b); if (u * v < 0) ts.push(u / (u - v)); } ts.sort((a, b) => a - b); return { e, at: ts.map(t => { const q: P2 = [mix(e.a[0], e.b[0], t), mix(e.a[1], e.b[1], t)]; return { q, y: high(q) }; }) }; });
  return { edges, slopes, faces, gables, top: Math.max(0, ...faces.flatMap(f => f.y)) };
};

/** Takes a second or so, in slices between which the page goes on. */
export const buildCity = async (C: City, renderer: THREE.WebGLRenderer, small: boolean, fine: D.Fine) => {
const breath = slices();
const scene = new THREE.Scene(), half = C.half;
let seed = 11; for (const c of C.name) seed = Math.imul(seed, 31) + c.charCodeAt(0) | 0;
const R = rng(seed), F = noiseField(seed), any = <T>(a: T[]): T => a[R() * a.length | 0], col = (c: THREE.ColorRepresentation) => new THREE.Color(c), tint = (c: string | THREE.Color, a: number) => col(c).multiplyScalar(1 + (R() - .5) * a);
const houses = C.houses.map(([kind, d, ...p]) => ({ kind, d, p: tidy(pairs(p)) })).filter(h => h.p.length > 2).map(h => ({ ...h, c: mid(h.p), size: area(h.p) }));
const water = C.water.map(pairs), squares = C.squares.map(pairs), greens = C.greens.map(pairs), fields = C.fields.map(pairs), wells = C.wells.map(pairs), districts = C.districts.map(d => ({ name: d.name, p: pairs(d.p) }));
const roads = C.roads.map(r => ({ w: r.w, p: pairs(r.p) })), ring = pairs(C.ring), rivers = C.rivers.map(r => ({ w: r.w, p: pairs(r.p) })), planks = C.planks.map(r => ({ w: r.w, p: pairs(r.p) }));
const walls = C.walls.map(w => pairs(w) as [P2, P2]), towers = C.towers.map(([x, z, r]) => ({ c: [x, z] as P2, r: r * .92 })), gates = C.gates.map(g => g.map(pairs));

/* ---------- how far it is from anywhere to the water, and to the nearest house ---------- */
const distance = (draw: (g: CanvasRenderingContext2D) => void) => distanceTo(half, 2, draw, breath), path = trace;
const strokes = (g: CanvasRenderingContext2D, list: { w: number; p: P2[]; }[]) => { g.lineCap = 'butt'; g.lineJoin = 'round'; for (const r of list) { g.lineWidth = r.w; g.beginPath(); path(g, r.p, false); g.stroke(); } };
const wet = water.length || rivers.length ? await distance(g => { g.beginPath(); for (const w of water) path(g, w); g.fill(); strokes(g, rivers); }) : () => 1e4;
const built = await distance(g => { g.beginPath(); for (const h of houses) path(g, h.p); g.fill(); g.lineWidth = 9; for (const w of walls) { g.beginPath(); path(g, w, false); g.stroke(); } });
const way = await distance(g => { strokes(g, roads); g.beginPath(); for (const s of squares) path(g, s); g.fill(); });
// The water lies at height 0, its bank at 2; from there the land rolls gently, and more so where nobody has built.
const heightAt = (x: number, z: number) => { const s = wet(x, z), land = 2 + step(15, 320, s) * (6 + 15 * F.fbm(x / 520 + 5, z / 520, 3)) + step(60, 400, built(x, z)) * 14 * Math.max(0, .1 + F.fbm(x / 240, z / 240 + 9, 3)); return s > 5 ? land : mix(-7, land, step(-9, 3, s)); };
const inTown = (q: P2) => districts.some(d => within(q, d.p)), inside = (q: P2) => ring.length ? within(q, ring) : inTown(q); // a town without a wall is all of a piece
for (const r of roads) for (const [end, next] of [[0, 1], [r.p.length - 1, r.p.length - 2]]) { // the drawing starts some roads in the middle of a river: carry them on to the other bank
  const a = r.p[end], b = r.p[next], l = far(a, b); if (wet(...a) > 4 || !rivers.length) continue; for (let s = 4; s < 90; s += 2) { const q: P2 = [a[0] + (a[0] - b[0]) / l * s, a[1] + (a[1] - b[1]) / l * s]; if (wet(...q) > 6) { end ? r.p.push(q) : r.p.unshift(q); break; } }
}

/* ---------- the ground, painted from above ---------- */
const PX = Math.min(small ? 2048 : 4096, renderer.capabilities.maxTextureSize), k = PX / (2 * half), cv = createEl('canvas'); cv.width = cv.height = PX;
const settle = painter(renderer, cv);
const g = cv.getContext('2d'), spot = (): P2 => [(R() * 2 - 1) * half, (R() * 2 - 1) * half]; g.setTransform(k, 0, 0, k, PX / 2, PX / 2); g.lineJoin = g.lineCap = 'round';
const dab = (x: number, z: number, r: number, c: string, a: number, to = g) => { const q = to.createRadialGradient(x, z, 0, x, z, r); q.addColorStop(0, c + a + ')'); q.addColorStop(.55, c + a * .7 + ')'); q.addColorStop(1, c + '0)'); to.fillStyle = q; to.fillRect(x - r, z - r, 2 * r, 2 * r); };
const fill = (p: number[][], c: string | CanvasGradient | CanvasPattern) => { g.beginPath(); path(g, p); g.fillStyle = c; g.fill(); };
g.fillStyle = '#86a262'; g.fillRect(-half, -half, 2 * half, 2 * half);
await breath(); for (let i = 0; i < 1500; i++) dab(...spot(), 20 + R() * 90, ['rgba(158,176,102,', 'rgba(108,143,84,', 'rgba(171,178,118,'][i % 3], .28);
await settle();
for (const [n, f] of fields.entries()) { // ploughed along its longest side
  if (n % 12 === 11) await settle();
  let a = f[0], b = f[1]; f.forEach((v, i) => { const w = f[(i + 1) % f.length]; if (far(v, w) > far(a, b)) { a = v; b = w; } });
  const l = far(a, b) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, c = mid(f), r = Math.max(...f.map(v => far(v, c))), [earth, row] = any([['#a38a5f', 'rgba(92,70,44,.55)'], ['#b9a45c', 'rgba(138,112,52,.55)'], ['#8f9c56', 'rgba(82,98,44,.5)'], ['#93785a', 'rgba(74,54,38,.55)'], ['#c2ab62', 'rgba(150,122,60,.5)']]);
  g.save(); fill(f, earth); g.lineWidth = 2.2; g.strokeStyle = 'rgba(84,98,52,.8)'; g.stroke(); g.clip(); for (let i = 0; i < 6; i++) dab(c[0] + (R() - .5) * r * 1.6, c[1] + (R() - .5) * r * 1.6, r * .5, i % 2 ? 'rgba(80,70,40,' : 'rgba(210,196,140,', .22);
  g.beginPath(); for (let s = -r; s < r; s += 3.2) { g.moveTo(c[0] - uz * s - ux * r, c[1] + ux * s - uz * r); g.lineTo(c[0] - uz * s + ux * r, c[1] + ux * s + uz * r); } g.lineWidth = 1.1; g.strokeStyle = row; g.stroke(); g.restore();
}
await settle();
for (const h of houses) dab(...h.c, 17 + Math.sqrt(h.size) * .8, 'rgba(178,160,122,', .75);
await settle();
// Within the wall all is street, but for the gardens in the open middles of the blocks. Without a wall, only what lies close to the houses is.
g.save(); g.filter = 'blur(3px)'; if (ring.length) fill(ring, '#b8a784'); else { g.strokeStyle = '#b8a784'; g.lineWidth = 13; g.beginPath(); for (const h of houses) path(g, h.p); g.stroke(); } g.restore();
await settle();
const castle = houses.find(h => h.kind === 2), garden = (x: number, z: number) => Math.min(built(x, z) - 7, way(x, z) - 6, wet(x, z) - 24, castle ? Math.hypot(x - castle.c[0], z - castle.c[1]) - 125 : 99), groves: P3[] = [];
for (let z = -half, n = 0; z < half; z += 5, await (++n % 45 ? breath() : settle())) for (let x = -half; x < half; x += 5) { const a = x + R() * 5, b = z + R() * 5, s = garden(a, b); if (s > 0 && built(a, b) < 60 && inTown([a, b])) { dab(a, b, 8, 'rgba(118,146,80,', .8); if (s > 1.5 && R() < (inside([a, b]) ? .2 : .06)) groves.push([a, b, 2.3 + R() * 1.7]); } }
await settle();
for (const p of greens) fill(p, '#7f9e58');
for (const [c, m] of [['rgba(120,112,78,.55)', 1.7], ['#bdab85', 1.25], ['#d0c19c', .85]] as [string, number][]) { g.strokeStyle = c; for (const r of roads) { g.lineWidth = r.w * m; g.beginPath(); path(g, r.p, false); g.stroke(); } }
await settle();
for (const s of squares) { await breath(); g.save(); fill(s, '#c6b792'); g.clip(); const c = mid(s), r = Math.max(...s.map(v => far(v, c))); for (let i = 0; i < 2600; i++) { g.fillStyle = ['rgba(140,124,94,.5)', 'rgba(232,222,194,.55)', 'rgba(118,108,86,.35)'][i % 3]; g.fillRect(c[0] + (R() - .5) * 2 * r, c[1] + (R() - .5) * 2 * r, 1.2, .9); } g.restore(); }
await settle();
{ // the bank: sand and mud where nobody has built a quay, and the bottom of the water
  const cw = createEl('canvas'); cw.width = cw.height = 512; const q = cw.getContext('2d'), im = q.createImageData(512, 512);
  for (let j = 0; j < 512; j++, await breath()) for (let i = 0; i < 512; i++) { const s = wet((i / 511 * 2 - 1) * half, (j / 511 * 2 - 1) * half), o = (j * 512 + i) * 4, deep = step(0, -30, s), a = 1 - step(2, 13, s); im.data[o] = mix(190, 62, deep); im.data[o + 1] = mix(172, 84, deep); im.data[o + 2] = mix(126, 82, deep); im.data[o + 3] = 255 * a; }
  q.putImageData(im, 0, 0); g.drawImage(cw, -half, -half, 2 * half, 2 * half);
}
const picture = (c: HTMLCanvasElement, repeat = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; else t.flipY = false; return t; };

await settle(); const ground = picture(cv);

/* ---------- street lamps: along the streets, at the gates and round the squares ---------- */
const lamps: P2[] = [];
for (const r of roads) for (let i = 1, s = 20; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], l = far(a, b); for (; s < l; s += 42) { const q: P2 = [mix(a[0], b[0], s / l) - (b[1] - a[1]) / l * 5, mix(a[1], b[1], s / l) + (b[0] - a[0]) / l * 5]; if (built(...q) > .8 && built(...q) < 25 && wet(...q) > 6) lamps.push(q); } s -= l; }
for (const s of squares) { const c = mid(s); for (const v of s) lamps.push([mix(v[0], c[0], .14), mix(v[1], c[1], .14)]); }
const gc = createEl('canvas'); gc.width = gc.height = 1024; { const q = gc.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, 1024, 1024); q.setTransform(512 / half, 0, 0, 512 / half, 512, 512); q.globalCompositeOperation = 'lighter'; for (const l of lamps) dab(l[0], l[1], 24, 'rgba(255,186,104,', .75, q); for (const h of houses) if (R() < .22) dab(h.c[0], h.c[1], 19, 'rgba(255,170,90,', .3, q); }

/* ---------- the land ---------- */
const SEG = small ? 220 : 400, pos: number[] = [], uv: number[] = [], ix: number[] = [];
for (let j = 0; j <= SEG; j++, await breath()) for (let i = 0; i <= SEG; i++) { const x = (i / SEG * 2 - 1) * half, z = (j / SEG * 2 - 1) * half; pos.push(x, heightAt(x, z), z); uv.push(i / SEG, j / SEG); if (i < SEG && j < SEG) { const a = j * (SEG + 1) + i, b = a + SEG + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
const geo = (p: number[], i: number[] | null, u?: number[] | null, c?: number[]) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (u) q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); if (c) q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); if (i) q.setIndex(i); q.computeVertexNormals(); return q; };
const add = (q: THREE.BufferGeometry, m: THREE.Material, cast = true) => { const o = new THREE.Mesh(q, m); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
const groundM = D.dressed(new THREE.MeshStandardMaterial({ map: ground, emissiveMap: picture(gc), emissive: 0xffffff, emissiveIntensity: 0, roughness: 1 }), fine, D.GRASS, .3, .35); add(geo(pos, ix, uv), groundM);
await breath();
{ // the cut edge, in the same earth as the hex map, and the water where it is cut through
  const p: number[] = [], i: number[] = [], c: number[] = [], w: number[] = [], bands: [number, string][] = [[0, '#6f5a38'], [-9, '#6f5a38'], [-9, '#57401f'], [-26, '#57401f'], [-26, '#866639'], [-38, '#866639'], [-38, '#4a3519'], [-60, '#4a3519']];
  for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) { let was: number[] | null = null; for (let n = 0; n <= SEG; n++) { const x = mix(ax, bx, n / SEG) * half, z = mix(az, bz, n / SEG) * half, h = heightAt(x, z), s = p.length / 3; bands.forEach(([y, colour], q) => { p.push(x, q ? Math.min(h, y + F.n((x + z) / 90, q >> 1) * 4) : h, z); c.push(...col(colour).toArray()); if (n && q % 2) i.push(s + q - 9, s + q - 8, s + q - 1, s + q - 1, s + q - 8, s + q); }); if (was && (h < 0 || was[2] < 0)) w.push(was[0], 0, was[1], was[0], Math.min(0, was[2]), was[1], x, 0, z, x, 0, z, was[0], Math.min(0, was[2]), was[1], x, Math.min(0, h), z); was = [x, z, h]; } }
  add(geo(p, i, null, c), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), false); if (w.length) add(geo(w, null), new THREE.MeshStandardMaterial({ color: 0x3d6f7c, roughness: .4, side: THREE.DoubleSide }), false);
}
const table = new THREE.Mesh(new THREE.CircleGeometry(half * 12, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1 })); table.position.y = -60; table.receiveShadow = true; scene.add(table);
const uTime = { value: 0 };
if (water.length || rivers.length) add(new THREE.PlaneGeometry(2 * half, 2 * half).rotateX(-Math.PI / 2), waterSkin(uTime), false).renderOrder = 1;

/* ---------- pictures of walls and roofs ---------- */
const canvas = (w: number, h: number) => { const c = createEl('canvas'); c.width = w; c.height = h; return c; };
// One picture for every front: eight bays wide, one row for each kind of storey. Its twin holds the windows that are lit after dark.
const BAY = 128, TIMBER = 0, STONE = 2, PLASTER = 4, GABLE = 6, CHURCH = 7, front = canvas(1024, 1024), night = canvas(1024, 1024);
{
  const q = front.getContext('2d'), n = night.getContext('2d'), r = rng(77), box = (x: number, y: number, w: number, h: number, c: string | CanvasGradient | CanvasPattern, to = q) => { to.fillStyle = c; to.fillRect(x, y, w, h); }; n.fillStyle = '#000'; n.fillRect(0, 0, 1024, 1024);
  const pane = (x: number, y: number, w: number, h: number, frame: string, lit: boolean) => { box(x - 6, y - 6, w + 12, h + 12, frame); box(x, y, w, h, '#36444c'); box(x, y, w, h * .35, '#4a5c66'); if (lit) { box(x, y, w, h, ['#ffd08a', '#ffbe6a', '#f0a050'][r() * 3 | 0], n); box(x + w / 2 - 2, y, 4, h, '#402000', n); box(x, y + h / 2 - 2, w, 4, '#402000', n); } box(x + w / 2 - 2, y, 4, h, frame); box(x, y + h / 2 - 2, w, 4, frame); };
  const door = (x: number, y: number, c: string, frame: string) => { box(x - 7, y - 7, 54, 95, frame); box(x, y, 40, 88, c); for (let i = 1; i < 4; i++) box(x + i * 10 - 1, y, 2, 88, 'rgba(0,0,0,.35)'); box(x + 31, y + 46, 5, 5, '#c9b27a'); };
  const stones = (y: number, h: number, wide: number) => { for (let j = 0; j < h / 16; j++) for (let i = -1; i < 1024 / wide; i++) { const v = 186 + r() * 56 | 0; box(i * wide + (j % 2) * wide / 2 + 1, y + j * 16 + 1, wide - 2, 14, `rgb(${v},${v - 4},${v - 12})`); } };
  for (let row = 0; row < 8; row++) {
    await breath();
    const y = row * BAY, low = row < 6 && row % 2 === 1, kind = row === GABLE || row === CHURCH ? row : row - row % 2, oak = '#5b4432';
    if (kind === STONE || kind === CHURCH) { box(0, y, 1024, BAY, '#a39b8b'); stones(y, BAY, 32); } else { box(0, y, 1024, BAY, '#f1eadb'); for (let i = 0; i < 260; i++) box(r() * 1024, y + r() * BAY, 3 + r() * 14, 2 + r() * 5, r() < .5 ? 'rgba(120,100,70,.07)' : 'rgba(255,255,255,.18)'); }
    if (kind === GABLE) { for (let i = 0; i < 16; i++) box(i * 64 - 5, y, 10, BAY, oak); continue; }
    for (let b = 0; b < 8; b++) {
      const x = b * BAY, lit = r() < .42;
      if (kind === CHURCH) { for (const [to, c] of [[q, '#4b463e'], [q, '#33414d'], ...(b % 2 ? [[n, '#c98a4a']] : [])] as [CanvasRenderingContext2D, string][]) { const e = c === '#4b463e' ? 7 : 0; to.fillStyle = c; to.beginPath(); to.moveTo(x + 44 - e, y + 112 + e); to.lineTo(x + 44 - e, y + 44); to.quadraticCurveTo(x + 46 - e, y + 20 - e, x + 64, y + 8 - e); to.quadraticCurveTo(x + 82 + e, y + 20 - e, x + 84 + e, y + 44); to.lineTo(x + 84 + e, y + 112 + e); to.fill(); } box(x + 62, y + 14, 4, 98, '#4b463e'); box(x - 8, y, 16, BAY, '#8d8576'); continue; }
      if (kind === TIMBER) { box(x - 6, y, 12, BAY, oak); if (!low && r() < .45) { q.strokeStyle = oak; q.lineWidth = 9; q.beginPath(); q.moveTo(x + 6, y + BAY); q.lineTo(x + 30, y + 12); q.stroke(); } }
      const frame = kind === STONE ? '#77705f' : oak;
      if (low && (b === 2 || b === 6)) { door(x + 44, y + 40, ['#6f2f26', '#38566b', '#4f6640', '#7a5a2e'][r() * 4 | 0], frame); continue; }
      if (low && b === 4) { pane(x + 20, y + 40, 88, 44, frame, lit); q.fillStyle = '#8a4c39'; q.fillRect(x + 10, y + 22, 108, 14); continue; } // a shop
      pane(x + 44, y + 34, 40, 54, frame, lit); if (kind !== STONE && r() < .6) for (const s of [-1, 1]) box(x + 64 + s * 34 - 9, y + 30, 18, 62, ['#5d6b52', '#7c4a3a', '#4c5e6c'][b % 3]);
    }
    if (kind === TIMBER) { box(0, y, 1024, 11, oak); box(0, y + BAY - 7, 1024, 7, oak); } if (low) box(0, y + BAY - 12, 1024, 12, '#8f8878');
  }
}
const shingle = canvas(256, 256), ashlar = canvas(512, 512);
{ const q = shingle.getContext('2d'); q.fillStyle = '#e9e4de'; q.fillRect(0, 0, 256, 256); for (let r = 0; r < 8; r++) for (let i = -1; i < 9; i++) { const v = 190 + R() * 65 | 0; q.fillStyle = `rgb(${v},${v - 5},${v - 9})`; q.fillRect(i * 32 + r % 2 * 16 + 1, r * 32, 30, 31); q.fillStyle = 'rgba(40,24,18,.45)'; q.fillRect(i * 32 + r % 2 * 16, r * 32 + 28, 32, 4); } }
{ const q = ashlar.getContext('2d'); q.fillStyle = '#9c968a'; q.fillRect(0, 0, 512, 512); for (let r = 0; r < 16; r++) for (let i = -1; i < 9; i++) { const v = 200 + R() * 52 | 0; q.fillStyle = `rgb(${v},${v - 3},${v - 9})`; q.fillRect(i * 64 + r % 2 * 32 + 1, r * 32 + 1, 62, 30); } }

/* ---------- building blocks ---------- */
const buf = (): Buf => ({ p: [], c: [], u: [] }), fronts = buf(), roofs = buf(), stone = buf(), wood = buf(), dark = buf();
const tri = (b: Buf, A: number[], B: number[], C: number[], c: THREE.Color, a = [0, 0], d = [0, 0], e = [0, 0]) => { b.p.push(...A, ...B, ...C); b.c.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b); b.u.push(...a, ...d, ...e); };
const quad = (b: Buf, A: number[], B: number[], C: number[], D: number[], c: THREE.Color, u = [[0, 0], [0, 0], [0, 0], [0, 0]]) => { tri(b, A, B, C, c, u[0], u[1], u[2]); tri(b, A, C, D, c, u[0], u[2], u[3]); };
const TILE = 9; // metres of masonry to one picture
const face = (b: Buf, a: P2, d: P2, y0: number, y1: number, c: THREE.Color, y2 = y0, y3 = y1) => { const l = far(a, d) / TILE; quad(b, [a[0], y0, a[1]], [d[0], y2, d[1]], [d[0], y3, d[1]], [a[0], y1, a[1]], c, [[0, y0 / TILE], [l, y2 / TILE], [l, y3 / TILE], [0, y1 / TILE]]); };
const lid = (b: Buf, p: P2[], y: number, c: THREE.Color) => { for (let i = 2; i < p.length; i++) tri(b, [p[0][0], y, p[0][1]], [p[i - 1][0], y, p[i - 1][1]], [p[i][0], y, p[i][1]], c, ...[p[0], p[i - 1], p[i]].map(v => [v[0] / TILE, v[1] / TILE]) as [number[], number[], number[]]); };
const drum = (b: Buf, p: P2[], y0: number, y1: number, c: THREE.Color, top = true) => { p.forEach((a, i) => face(b, a, p[(i + 1) % p.length], y0, y1, c)); if (top) lid(b, p, y1, c); };
const cone = (b: Buf, p: P2[], y0: number, y1: number, c: THREE.Color, at = mid(p)) => p.forEach((a, i) => { const d = p[(i + 1) % p.length], s = Math.hypot(far(a, at), y1 - y0) / 4; tri(b, [a[0], y0, a[1]], [d[0], y0, d[1]], [at[0], y1, at[1]], c, [i * 2, 0], [i * 2 + far(a, d) / 4, 0], [i * 2 + far(a, d) / 8, s]); });
const round = (c: P2, r: number, n = 14): P2[] => Array.from({ length: n }, (_, i) => [c[0] + Math.cos(i / n * 6.2832) * r, c[1] + Math.sin(i / n * 6.2832) * r] as P2), grown = (p: P2[], by: number): P2[] => { const c = mid(p); return p.map(v => { const l = far(v, c); return [c[0] + (v[0] - c[0]) * (l + by) / l, c[1] + (v[1] - c[1]) * (l + by) / l]; }); };
const bar = (b: Buf, a: P2, d: P2, w: number, y0: number, y1: number, c: THREE.Color, y2 = y0, y3 = y1) => { const l = far(a, d) || 1, nx = -(d[1] - a[1]) / l * w / 2, nz = (d[0] - a[0]) / l * w / 2, A: P2 = [a[0] + nx, a[1] + nz], B: P2 = [d[0] + nx, d[1] + nz], E: P2 = [d[0] - nx, d[1] - nz], G: P2 = [a[0] - nx, a[1] - nz]; face(b, A, B, y0, y1, c, y2, y3); face(b, E, G, y2, y3, c, y0, y1); face(b, B, E, y2, y3, c); face(b, G, A, y0, y1, c); quad(b, [A[0], y1, A[1]], [B[0], y3, B[1]], [E[0], y3, E[1]], [G[0], y1, G[1]], c, [[0, 0], [l / TILE, 0], [l / TILE, w / TILE], [0, w / TILE]]); };
const merlons = (a: P2, b: P2, y0: number, y1: number, c: THREE.Color, gap = 3.2) => { const l = far(a, b), n = Math.floor(l / gap); for (let i = 0; i < n; i++) { const s = (i + .22) / n, t = (i + .78) / n, y = mix(y0, y1, (s + t) / 2); bar(stone, [mix(a[0], b[0], s), mix(a[1], b[1], s)], [mix(a[0], b[0], t), mix(a[1], b[1], t)], .9, y, y + 1.5, c); } };
const crown = (p: P2[], y: number, c: THREE.Color) => p.forEach((a, i) => merlons(a, p[(i + 1) % p.length], y, y, c, 2.9));
const slits = (p: P2[], y: number, step = 7) => p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = far(a, b), n = Math.floor(l / step), nx = (b[1] - a[1]) / l * .06, nz = -(b[0] - a[0]) / l * .06; for (let j = 0; j < n; j++) { const at = (s: number) => [mix(a[0], b[0], s) + nx, mix(a[1], b[1], s) + nz], u = at((j + .5) / n - .35 / l), v = at((j + .5) / n + .35 / l); quad(dark, [u[0], y, u[1]], [v[0], y, v[1]], [v[0], y + 2.2, v[1]], [u[0], y + 2.2, u[1]], col('#fff')); } });
const floorOf = (p: P2[]) => { const h = p.map(v => heightAt(...v)); return [Math.min(...h) - 1.2, Math.max(...h) + .15]; };

/* ---------- houses ---------- */
const MASON = ['#a8a294', '#b1aa9a', '#9f998c'], WASH = ['#fff6e2', '#f6e3bd', '#f3d9b0', '#fdf1dc', '#e9d3b4', '#f0dcc8'], SLATE = '#6d7f8f', stacks: P3[] = [];
// Each district keeps to its own clay, as the drawing does. Those outside the wall are thatched as often as not.
const clays = districts.map(d => col(any(['#a8644c', '#9d5d4b', '#b07656', '#a56a4a', '#94574a', '#a97f63'])).lerp(col('#86604f'), R() * .35)), thatch = col('#a8976c');
const windowed = (e: Edge, y0: number, y1: number, row: number, bay: number, c: THREE.Color) => { const n = Math.floor(e.l / bay + .35), a = [e.a[0], y0, e.a[1]], b = [e.b[0], y0, e.b[1]], d = [e.b[0], y1, e.b[1]], f = [e.a[0], y1, e.a[1]], from = R() * 8 | 0, v0 = 1 - (row + .985) / 8, v1 = 1 - (row + .015) / 8; // too short a wall gets no window
  if (n < 1) { const g0 = 1 - (GABLE + .9) / 8, g1 = 1 - (GABLE + .1) / 8; quad(fronts, a, b, d, f, c, [[.01, g0], [.05, g0], [.05, g1], [.01, g1]]); } else quad(fronts, a, b, d, f, c, [[from / 8, v0], [(from + n) / 8, v0], [(from + n) / 8, v1], [from / 8, v1]]); };
const raise = (shape: P2[], y0: number, y1: number, base: number, { row, bay = 3.1, storey, wash, clay, steep = .85, most = 7.5, hipped = false }: { row: number; bay?: number; storey: number; wash: THREE.Color; clay: THREE.Color; steep?: number; most?: number; hipped?: boolean }) => { // walls and roof over one outline
  const parts = convex(shape), tops: { p: P2[]; r: ReturnType<typeof roofOver>; pitch: number; top: number }[] = []; for (const p of parts) {
    const r = roofOver(p, hipped || p.length > 5 && R() < .5), pitch = Math.min(steep, most / (r.top || 1)), up = (q: number[]) => q.map(v => v * pitch);
    for (const e of r.edges) { const m = mid([e.a, e.b]), out: P2 = [m[0] + e.z * .4, m[1] - e.x * .4]; if (parts.length > 1 && within(out, shape)) continue; // an inner cut, not a wall
      face(stone, e.a, e.b, base, y0 + .02, col('#8d877a')); const n = Math.max(1, Math.round((y1 - y0) / storey)); for (let i = 0; i < n; i++) windowed(e, mix(y0, y1, i / n), mix(y0, y1, (i + 1) / n), row === CHURCH ? CHURCH : row + (i ? 0 : 1), bay, wash); }
    for (const f of r.faces) { const h = up(f.y), at = (i: number) => [f.p[i][0], y1 + h[i], f.p[i][1]], w = (i: number) => { const q = f.p[i]; return [((q[0] - f.e.a[0]) * f.e.x + (q[1] - f.e.a[1]) * f.e.z) / 2.6, f.y[i] * Math.hypot(1, pitch) / 2.6]; }; for (let i = 2; i < f.p.length; i++) tri(roofs, at(0), at(i - 1), at(i), clay, w(0), w(i - 1), w(i)); }
    for (const e of r.slopes) { const o = .5, a = [e.a[0] + e.z * o, y1 - pitch * o, e.a[1] - e.x * o], b = [e.b[0] + e.z * o, y1 - pitch * o, e.b[1] - e.x * o]; quad(roofs, a, b, [e.b[0], y1, e.b[1]], [e.a[0], y1, e.a[1]], clay, [[0, 0], [e.l / 2.6, 0], [e.l / 2.6, .2], [0, .2]]); } // the eaves
    for (const v of r.gables) for (let i = 1; i < v.at.length; i++) { const a = v.at[i - 1], b = v.at[i]; if (row === CHURCH) { face(stone, a.q, b.q, y1, y1 + a.y * pitch, tint(MASON[1], .02), y1, y1 + b.y * pitch); continue; } const u = (q: number[]) => far(q, v.e.a) / 3.1 / 8, g0 = 1 - (GABLE + .9) / 8, g1 = 1 - (GABLE + .1) / 8; quad(fronts, [a.q[0], y1, a.q[1]], [b.q[0], y1, b.q[1]], [b.q[0], y1 + b.y * pitch, b.q[1]], [a.q[0], y1 + a.y * pitch, a.q[1]], wash, [[u(a.q), g0], [u(b.q), g0], [u(b.q), g1], [u(a.q), g1]]); }
    tops.push({ p, r, pitch, top: y1 + r.top * pitch });
  } return tops;
};
const spire = (c: P2, r: number, y0: number, y1: number, y2: number, dir: number, clay: THREE.Color, sides = 4) => { const p = Array.from({ length: sides }, (_, i) => { const a = dir + (i + .5) / sides * 6.2832; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r] as P2; }), s = col(MASON[1]); drum(stone, p, y0, y1, s); drum(stone, grown(p, .5), y1 - 1.2, y1, s); slits(p, y1 - 6, 4); slits(p, mix(y0, y1, .5), 5); cone(roofs, grown(p, .9), y1, y2, clay); };
for (const h of houses) {
  await breath(); const [low, y0] = floorOf(h.p);
  if (h.kind === 1) { // a church: tall windows, a steep roof, and a tower at one end
    const big = Math.sqrt(h.size / 800), y1 = y0 + clamp(9 * big, 7, 14), slate = tint(SLATE, .1), t = raise(h.p, y0, y1, low, { row: CHURCH, bay: 5, storey: 99, wash: col('#fffaf0'), clay: slate, steep: 1.25, most: 15 }).reduce((a, b) => a && area(a.p) > area(b.p) ? a : b, null);
    if (t) { const e = t.r.edges.filter(e => !t.r.slopes.includes(e)).sort((a, b) => b.l - a.l)[0] || t.r.edges[0], r = clamp(e.l * .2, 3.4, 6.5), m = mid([e.a, e.b]), at: P2 = [m[0] - e.z * r * .8, m[1] + e.x * r * .8]; spire(at, r * 1.3, low, t.top + 7 * big + 2, t.top + 7 * big + 8 + r * 2.8, Math.atan2(e.z, e.x), slate); }
    continue;
  }
  if (h.kind === 2) { // the castle: thick walls, slate roofs, a turret at every corner and the keep in the middle
    const y1 = y0 + 19, m = col(MASON[0]), slate = tint('#5f7183', .1), c = h.c;
    for (const t of raise(h.p, y0, y1, low, { row: STONE - 1, bay: 5.5, storey: 99, wash: col('#d8d2c4'), clay: slate, steep: .9, most: 12, hipped: true })) void t;
    const n = h.p.length; h.p.forEach((a, i) => { const b = h.p[(i + 1) % n]; face(stone, a, b, low, y1 + .8, m); }); slits(h.p, y0 + 5, 6.5); slits(h.p, y0 + 12.5, 6.5); crown(h.p, y1 + .8, m);
    h.p.forEach((v, i) => { if (turn(h.p[(i + n - 1) % n], v, h.p[(i + 1) % n]) <= 0) return; const p = round(v, 4.4, 12), top = y1 + 7 + R() * 4; drum(stone, p, low, top, m); drum(stone, grown(p, .7), top - 1.6, top, m); slits(p, top - 6, 2); cone(roofs, grown(p, 1.1), top, top + 11, slate); });
    const e = roofOver(tidy(h.p), true).edges.reduce((a, b) => a.l > b.l ? a : b), s = 13, k4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [c[0] + (i * e.x - j * e.z) * s, c[1] + (i * e.z + j * e.x) * s] as P2), top = y0 + 44; drum(stone, k4, low, top, col(MASON[1])); drum(stone, grown(k4, 1), top - 2, top, col(MASON[1])); for (const y of [30, 37]) slits(k4, y0 + y, 6); crown(grown(k4, .6), top, m); cone(roofs, grown(k4, -4), top, top + 15, slate);
    continue;
  }
  const inner = inside(h.c), lone = h.d < 0, tall = lone ? 1 + (R() < .3 ? 1 : 0) : inner ? (h.size < 90 ? 2 : 2 + (R() < .55 ? 1 : 0) + (R() < .12 ? 1 : 0)) : R() < .7 ? 2 : 1, poor = !inner && R() < .45;
  const style = R(), row = style < (inner ? .5 : .62) ? TIMBER : style < .72 ? STONE : PLASTER, y1 = y0 + tall * 3 + R() * .5, clay = (poor ? thatch.clone() : h.d < 0 ? col('#a9623f') : clays[h.d].clone()).multiplyScalar(.86 + R() * .3).offsetHSL((R() - .5) * .02, 0, 0);
  const tops = raise(h.p, y0, y1, low, { row, storey: 3, wash: row === STONE ? tint('#ddd6c8', .12) : tint(any(WASH), .08), clay, steep: poor ? 1.05 : .75 + R() * .25, most: 6.5 });
  const t = tops[0]; if (t && h.size > 60 && R() < .75) { const f = t.r.faces.reduce((a, b) => a.e.l > b.e.l ? a : b, t.r.faces[0]); if (f) { const c = mid(f.p), y = t.top + 1; bar(stone, [c[0] - .6, c[1]], [c[0] + .6, c[1]], 1, y1, y, tint('#a08a78', .2)); if (R() < .1) stacks.push([c[0], y + .3, c[1]]); } }
}

/* ---------- the wall, its towers and its gates ---------- */
const TALL = 10, lord = castle?.c, heart = towers.length ? mid(towers.map(t => t.c)) : [0, 0], ours = (v: number[]) => lord && towers.some(t => t.r > 9 && far(t.c, v) < 4);
for (const [a, b] of walls) {
  await breath();
  const y0 = heightAt(...a) + TALL, y1 = heightAt(...b) + TALL, c = tint(MASON[1], .05), low = Math.min(...[0, .25, .5, .75, 1].map(t => heightAt(mix(a[0], b[0], t), mix(a[1], b[1], t)))) - 1.5; bar(stone, a, b, 6, low, y0, c, low, y1);
  const l = far(a, b), from = ours(a) && ours(b) ? lord : heart, m = mid([a, b]); let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if ((m[0] - from[0]) * nx + (m[1] - from[1]) * nz < 0) { nx = -nx; nz = -nz; }
  const side = (v: number[], o: number): P2 => [v[0] + nx * o, v[1] + nz * o]; bar(stone, side(a, 3), side(b, 3), 1.1, y0 - 1.4, y0 + .7, c, y1 - 1.4, y1 + .7); merlons(side(a, 3), side(b, 3), y0 + .7, y1 + .7, c); bar(stone, side(a, -2.7), side(b, -2.7), .5, y0, y0 + .8, c, y1, y1 + .8); const s = [side(a, 3.02), side(b, 3.02)]; slits(turn(from, s[0], s[1]) > 0 ? s.slice(0, 2) : [s[1], s[0]], Math.min(y0, y1) - 5.5, 11);
}
const slateT = col('#77685c').lerp(col('#a4553c'), .55);
for (const t of towers) { await breath(); const p = round(t.c, t.r), y = heightAt(...t.c), top = y + TALL + (t.r > 9 ? 9 : 5), c = tint(MASON[0], .06); drum(stone, p, y - 3, top, c); const q = grown(p, 1); drum(stone, q, top - 1.8, top + 1, c); slits(p, top - 5, 3.3); slits(p, y + 5, 3.3); crown(q, top + 1, c); cone(roofs, grown(p, -.4), top + 1, top + 3 + t.r * 1.5, tint(slateT, .08)); }
for (const [a, b] of gates) {
  const ca = mid(a), cb = mid(b), y = heightAt(...mid([ca, cb])), top = y + TALL + 6, c = tint(MASON[2], .05), l = far(ca, cb), side = far(a[0], a[1]), s = (l - side) / 2 / l, m = mid([ca, cb]), way: [P2, P2] = [[mix(m[0], ca[0], 2 * s + .1), mix(m[1], ca[1], 2 * s + .1)], [mix(m[0], cb[0], 2 * s + .1), mix(m[1], cb[1], 2 * s + .1)]];
  for (const p of [a, b]) { const q = tidy(grown(p, -2)), o = grown(q, .9); drum(stone, q, y - 4, top, c); drum(stone, o, top - 1.6, top + .8, c); crown(o, top + .8, c); slits(q, top - 6, 5); slits(q, y + 5, 5); }
  bar(stone, way[0], way[1], 9, y + 6.2, y + TALL + 2, c); merlons(way[0], way[1], y + TALL + 2, y + TALL + 2, c); bar(wood, way[0], way[1], .5, y + 5.2, y + 6.4, col('#4a3423'));
  for (const v of way) bar(stone, v, [mix(v[0], m[0], .22), mix(v[1], m[1], .22)], 9, y - 1, y + 6.3, c);
}

/* ---------- the harbour, bridges and the market ---------- */
const OAK = ['#6b5138', '#7a5d40', '#5e4630'], deck = (a: P2, b: P2, w: number, y: number) => { bar(wood, a, b, w, y - .5, y, tint(any(OAK), .1)); const l = far(a, b); for (let s = 1; s < l; s += 6) for (const o of [-1, 1]) { const q: P2 = [mix(a[0], b[0], s / l) - (b[1] - a[1]) / l * w * .44 * o, mix(a[1], b[1], s / l) + (b[0] - a[0]) / l * w * .44 * o]; bar(wood, [q[0] - .25, q[1]], [q[0] + .25, q[1]], .5, -7, y + .9, col('#4a3423')); } };
for (const p of planks) for (let i = 1; i < p.p.length; i++) { const [a, b] = [p.p[i - 1], p.p[i]], over = wet(...a) > -3 && wet(...b) > -3; deck(a, b, p.w, over ? Math.max(2.4, heightAt(...a), heightAt(...b)) : 1.7); }
for (const r of roads) for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], l = far(a, b), at = (s: number) => [mix(a[0], b[0], s / l), mix(a[1], b[1], s / l)] as P2; for (let s = 0; s < l; s += 6) if (wet(...at(Math.min(l, s + 3))) < 5) bar(stone, at(s), at(Math.min(l, s + 6)), r.w, .6, 3, col(MASON[2])); }
const quay = (a: P2, b: P2) => { const l = far(a, b), n = Math.ceil(l / 9); for (let j = 0; j < n; j++) { const s: P2 = [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)], t: P2 = [mix(a[0], b[0], (j + 1) / n), mix(a[1], b[1], (j + 1) / n)], m = mid([s, t]); if (Math.abs(m[0]) < half - 5 && Math.abs(m[1]) < half - 5 && built(...m) < 26) bar(stone, s, t, 5, -7, 2.25, tint('#9d9687', .08)); } };
for (const w of water) w.forEach((a, i) => { const b = w[(i + 1) % w.length]; if (!rivers.some(r => offLine(mid([a, b]), r.p) < r.w * .45)) quay(a, b); });
for (const r of rivers) for (const o of [-1, 1]) { const bank = r.p.map((v, i): P2 => { const a = r.p[Math.max(0, i - 1)], b = r.p[Math.min(r.p.length - 1, i + 1)], l = far(a, b) || 1; return [v[0] - (b[1] - a[1]) / l * r.w / 2 * o, v[1] + (b[0] - a[0]) / l * r.w / 2 * o]; }); bank.forEach((b, i) => { if (i && wet(...mid([bank[i - 1], b])) > -5) quay(bank[i - 1], b); }); }
const square = squares[0], well = wells[0] && mid(wells[0]), heartOf = square ? mid(square) : [0, 0] as P2, stand: P2 = square && well ? [mix(well[0], heartOf[0], 1) + (far(well, heartOf) < 14 ? 15 : 0), heartOf[1]] : heartOf;
for (const w of wells) { // a basin with a pillar in it
  const c = mid(w), y = heightAt(...c), p = tidy(w), s = col('#b9b2a2'); drum(stone, p, y - 1, y + 1.1, s, false); drum(stone, grown(p, -.8), y - 1, y + 1.1, s, false); p.forEach((a, i) => { const b = p[(i + 1) % p.length], q = grown(p, -.8), d = q[(i + 1) % p.length]; quad(stone, [a[0], y + 1.1, a[1]], [b[0], y + 1.1, b[1]], [d[0], y + 1.1, d[1]], [q[i][0], y + 1.1, q[i][1]], s); }); lid(dark, grown(p, -.8), y + .75, col('#9fd0dc')); drum(stone, round(c, 1.5, 8), y, y + 3.4, s); cone(stone, round(c, 1, 4), y + 3.4, y + 10.5, s);
}
const stalls: P2[] = []; if (square) for (let i = 0; i < 500 && stalls.length < 24; i++) { const r = Math.max(...square.map(v => far(v, heartOf))), q: P2 = [heartOf[0] + (R() - .5) * 2 * r, heartOf[1] + (R() - .5) * 2 * r]; if (!within(q, square) || far(q, stand) < 9 || well && far(q, well) < 13 || built(...q) < 4 || stalls.some(v => far(v, q) < 6.5)) continue; stalls.push(q); // market stalls under striped cloth
  const a = R() * 3.14, y = heightAt(...q), u: P2 = [Math.cos(a) * 1.9, Math.sin(a) * 1.9], e: [P2, P2] = [[q[0] - u[0], q[1] - u[1]], [q[0] + u[0], q[1] + u[1]]], c = any(['#a8452f', '#3d6a86', '#c59a3f', '#5c7a45', '#efe3c8']); bar(wood, e[0], e[1], 1.6, y, y + 1, col(OAK[1])); for (const v of e) bar(wood, [v[0] - .1, v[1]], [v[0] + .1, v[1]], .2, y, y + 2.7, col(OAK[0])); for (const v of [-1, 1]) { const o = [-u[1] / 1.9 * 1.7 * v, u[0] / 1.9 * 1.7 * v]; quad(wood, [e[0][0], y + 3.3, e[0][1]], [e[1][0], y + 3.3, e[1][1]], [e[1][0] + o[0], y + 2.5, e[1][1] + o[1]], [e[0][0] + o[0], y + 2.5, e[0][1] + o[1]], col(c)); } }
const hull = (c: P2, a: number, l: number, sail: boolean) => { // a boat: a pointed hull, a mast, and a furled sail on the larger ones
  const w = l * .15, at = (x: number, z: number): P2 => [c[0] + Math.cos(a) * x - Math.sin(a) * z, c[1] + Math.sin(a) * x + Math.cos(a) * z], rim = [at(l * .55, 0), at(l * .25, w), at(-l * .35, w), at(-l * .5, w * .6), at(-l * .5, -w * .6), at(-l * .35, -w), at(l * .25, -w)], keel = grown(rim, -w * .6), o = tint('#6a4a32', .3), y = l * .1; rim.forEach((v, i) => { const u = rim[(i + 1) % 7]; quad(wood, [keel[i][0], -.5, keel[i][1]], [keel[(i + 1) % 7][0], -.5, keel[(i + 1) % 7][1]], [u[0], y, u[1]], [v[0], y, v[1]], o); }); lid(wood, grown(rim, -.15), y * .55, col('#8a6b4a'));
  if (sail) { const m = at(l * .05, 0); bar(wood, [m[0] - .18, m[1]], [m[0] + .18, m[1]], .36, 0, l * 1.05, col('#5e4630')); bar(wood, at(l * .05, -l * .28), at(l * .05, l * .28), .3, l * .8, l * .8 + .3, col('#5e4630')); bar(wood, at(l * .05, -l * .26), at(l * .05, l * .26), .9, l * .72, l * .8, col('#e6dcc2')); }
};
for (const p of planks) { const a = p.p[0], b = p.p[p.p.length - 1], end = wet(...a) < wet(...b) ? a : b, l = far(a, b), o = end === a ? b : a; if (wet(...end) > -14) continue; const dx = (end[0] - o[0]) / l, dz = (end[1] - o[1]) / l; for (const v of [-1, 1]) if (R() < .6) { const long = R() < .3 ? 19 : 6 + R() * 4, w = p.w / 2 + 1 + long * .16; hull([end[0] - dx * 11 - dz * w * v, end[1] - dz * 11 + dx * w * v], Math.atan2(dz, dx) + (R() < .5 ? 3.14 : 0), long, long > 8); } }
for (let i = 0, n = 0; i < 300 && n < 9; i++) { const q = spot(), s = wet(...q); if (s < -45 && s > -420 && Math.max(Math.abs(q[0]), Math.abs(q[1])) < half - 30) { hull(q, R() * 6.28, n < 3 ? 26 : 9, true); n++; } }

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: .92, side: THREE.DoubleSide, vertexColors: true, ...o }), frontM = std({ map: picture(front, true), emissiveMap: picture(night, true), emissive: 0xffd296, emissiveIntensity: 0 });
for (const [b, m] of [[fronts, frontM], [roofs, D.dressed(std({ map: picture(shingle, true) }), fine, D.TILE, .55, 1, true)], [stone, D.dressed(std({ map: picture(ashlar, true) }), fine, D.STONE, .6, .6)], [wood, std({})], [dark, std({ color: 0x33414a, roughness: .3 })]] as [Buf, THREE.Material][]) if (b.p.length) { await breath(); add(geo(b.p, null, b.u, b.c), m); b.p = b.c = b.u = null; }

/* ---------- trees and lamps ---------- */
const lump = (s: number) => { const r = rng(s), p: number[] = [], c: number[] = []; for (let i = 0; i < 4; i++) { const q = new THREE.IcosahedronGeometry(1, 0), a = i / 3 * 6.28 + r(), o = i ? .44 : 0, z = i ? .58 + r() * .12 : .74, y = i ? .75 + r() * .35 : 1.25, v = q.attributes.position; for (let j = 0; j < v.count; j++) { const Y = y + v.getY(j) * z * .85; p.push(Math.cos(a) * o + v.getX(j) * z, Y, Math.sin(a) * o + v.getZ(j) * z); const l = .62 + .4 * clamp(Y / 1.9); c.push(l, l, l); } } return geo(p, null, null, c); };
const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), tone = new THREE.Color();
const many = (q: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, list: Grown[]) => { if (!list.length) return; const o = new THREE.InstancedMesh(q, m, list.length); list.forEach(([x, y, z, sx, sy, rot, c], i) => { o.setMatrixAt(i, m4.compose(V.set(x, y, z), qt.setFromEuler(eu.set(0, rot, 0)), S.set(sx, sy, sx))); o.setColorAt(i, tone.set(c)); }); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; scene.add(o); };
const trees: P3[] = [...groves, ...pairs(C.trees).map(([x, z]) => [x, z, 3 + R() * 1.5] as P3)], crops = await distance(g => { g.beginPath(); for (const f of fields) path(g, f); g.fill(); });
for (let i = 0; i < (small ? 5000 : 14000); i++) { if (i % 200 === 0) await breath(); const [x, z] = spot(), open = Math.min(built(x, z) - 12, way(x, z) - 9, wet(x, z) - 14); if (open < 0) continue; const c = crops(x, z), wild = F.fbm(x / 170 + 40, z / 170, 3); if (c > 3 ? wild > .16 || R() < .035 : c > -1.5 && R() < .22) trees.push([x, z, 3 + R() * 2.4]); }
const LEAF = ['#5d8250', '#4c7349', '#6b8c50', '#456a4c', '#7c9553', '#547c5a'], leaf = D.dressed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), fine, D.LEAF, .4, 1), placed = trees.map(([x, z, r]) => ({ x, y: heightAt(x, z), z, r, tall: r * (1.5 + R() * .5), c: '#' + tint(any(LEAF), .28).getHexString() }));
await breath(); for (let i = 0; i < 3; i++, await breath()) many(lump(i * 13 + 5), leaf, placed.filter((_, n) => n % 3 === i).map((t): Grown => [t.x, t.y + t.tall * .28, t.z, t.r, t.tall * .8, R() * 6.28, t.c]));
many(new THREE.CylinderGeometry(.55, .9, 1, 5).translate(0, .5, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), placed.map((t): Grown => [t.x, t.y - .4, t.z, t.r * .15 + .1, t.tall * .8, 0, '#5b4530']));
const lampM = new THREE.MeshStandardMaterial({ color: 0x54493a, emissive: 0xffa84e, emissiveIntensity: 0 }), posts = lamps.map(([x, z]) => [x, heightAt(x, z), z] as P3);
many(new THREE.CylinderGeometry(.09, .14, 3.4, 5).translate(0, 1.7, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), posts.map((p): Grown => [...p, 1, 1, 0, '#3a2d20'])); many(new THREE.BoxGeometry(.55, .7, .55).translate(0, 3.6, 0), lampM, posts.map((p): Grown => [...p, 1, 1, 0, '#ffffff']));

/* ---------- the names of the districts ---------- */
await breath(); const named: P2[] = [], signs = districts.map((d, i) => { // where two lie close together, one stands higher
  const own = houses.filter(h => h.d === i), c = own.length ? mid(own.map(h => h.c)) : mid(d.p), t = canvas(1024, 128), q = t.getContext('2d'); q.font = '74px Neucha,"Comic Sans MS",cursive'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round'; q.lineWidth = 15; q.strokeStyle = 'rgba(38,33,24,.82)'; q.strokeText(d.name, 512, 66); q.fillStyle = '#fbf3dd'; q.fillText(d.name, 512, 66);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: Object.assign(picture(t), { flipY: true }), transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false, fog: false, opacity: 0 })); named.push(c); s.position.set(c[0], heightAt(...c) + 34 + 48 * named.filter(v => v !== c && far(v, c) < 170).length, c[1]); s.scale.set(.26, .0325, 1); s.renderOrder = 9; scene.add(s); return s;
});

/* ---------- light, lamps and smoke ---------- */
const sun = new THREE.DirectionalLight(0xffffff, 3), sky = new THREE.HemisphereLight(0xffffff, 0x888888, 1.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096); sun.shadow.bias = -.0004; scene.add(sun, sun.target, sky);
const hearths = smoke(); hearths.set(stacks.map(s => ({ x: s[0], y: s[1], z: s[2], size: 2.2 }))); scene.add(hearths.mesh); scene.fog = new THREE.Fog(0xffffff, 1e6, 2e6);
let glow = 1; const dir = new THREE.Vector3(0, 1, 0), lit = { x: 1e9, z: 0, h: 1 };
const T = {
  scene, half, heightAt, stand, name: C.name,
  shade(cam: Eye, force = false) {
    const near = clamp((cam.d - 260) / 160) * .95; for (const s of signs) { s.material.opacity = near; s.visible = near > .01; }
    const h = clamp(cam.d * .95, 60, half * 1.45); if (!force && Math.hypot(cam.x - lit.x, cam.z - lit.z) < lit.h * .15 && h < lit.h * 1.15 && h > lit.h * .7) return; Object.assign(lit, { x: cam.x, z: cam.z, h });
    Object.assign(sun.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 50, far: 7200 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = h / 900; sun.target.position.set(cam.x, 0, cam.z); sun.position.copy(dir).multiplyScalar(3600).add(sun.target.position); renderer.shadowMap.needsUpdate = true;
  },
  light(s: Daylight, cam: Eye) { sun.color.copy(s.sun); sun.intensity = s.power * mix(1, .95, s.night); sky.color.copy(s.sky); sky.groundColor.copy(s.ground); sky.intensity = glow = s.fill * mix(1, .85, s.night); scene.background = s.back; table.material.color.copy(s.back).multiply(col(0xffffff).setRGB(.62, .74, .95)); dir.copy(s.dir); frontM.emissiveIntensity = s.night * 1.5; lampM.emissiveIntensity = s.night * 2.6; groundM.emissiveIntensity = s.night * .85; hearths.light(s.night); scene.fog.color.copy(s.back); T.shade(cam, true); },
  tick(t: number) { uTime.value = hearths.uniforms.uTime.value = t % 3600; }, glow(v: number) { sky.intensity = glow * (1 + 1.1 * v); }, wind(x: number, z: number) { hearths.uniforms.uWind.value.set(x, z); },
};
breath.done(); return T;
};
