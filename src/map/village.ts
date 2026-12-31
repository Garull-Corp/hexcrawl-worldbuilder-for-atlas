// Builds the 3D scene for one village from src/data/villages: ground, water, fields, houses, wood, and the lamps lit after dark.
// Units are metres. x is east, z is south. Returns { scene, half, heightAt, light(sky, cam), shade(cam), tick(seconds), wind(x, z), glow(lightning) }.
import * as THREE from 'three';
import { clamp, mix, noiseField, rng, step } from '../generator/hex';
import * as D from './detail';
import { slices } from './slices';
import { smoke } from './smoke';
import { distanceTo, painter, trace as outline, waterSkin } from './water';
import type { Daylight } from './sky';
import type { Village } from '../generator/types';

/** The spot looked at, and from how far. */
export interface Eye { d: number; x: number; z: number }
/** What a kind of surface is made of: the corners of its triangles, three numbers each, their colours, and where they lie on the picture. */
export interface Buf { p: number[]; c: number[]; u: number[] }
/** Where a spot of a thing being built lies in the scene. */
type Place = (x: number, y: number, z: number) => number[];

/** wall: which side has its door, at: how far along, step: the spot before it, lamp: the light beside it. y: how high it stands. */
type House = Omit<Village['houses'][number], 'p'> & { p: number[][]; wall?: number; at?: number; step?: number[]; y?: number; lamp?: number[] };
/** One tree or plant: place, width, height, turn and colour. */
export type Grown = [x: number, y: number, z: number, wide: number, tall: number, turn: number, colour: THREE.ColorRepresentation];

/** Takes a moment, in slices between which the page goes on. */
export const buildVillage = async (V: Village, renderer: THREE.WebGLRenderer, small: boolean, fine: D.Fine) => {
const breath = slices(), scene = new THREE.Scene(), half = V.half;
let seed = 7; for (const c of V.name) seed = Math.imul(seed, 31) + c.charCodeAt(0) | 0;
const R = rng(seed), F = noiseField(seed), pairs = (a: number[]) => { const o: number[][] = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
const mid = (p: number[][]) => [0, 1].map(j => p.reduce((s, v) => s + v[j], 0) / p.length), far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const houses: House[] = V.houses.map(h => ({ ...h, p: pairs(h.p) })), core = Math.max(...houses.map(h => far(mid(h.p), [0, 0]))) + 6;
const roads = V.roads.map(r => ({ w: r.w, p: pairs(r.p) })), isTrail = (r: { p: number[][] }) => roads.some(o => o !== r && far(o.p[o.p.length - 1], r.p[0]) < .5);
const squares = V.squares.map(pairs), fields = V.fields.map(f => ({ p: pairs(f.p), rows: f.rows.map(pairs) }));
const toLine = (q: number[], line: number[][]) => { let m = 1e9; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, t = clamp(((q[0] - ax) * dx + (q[1] - az) * dz) / (dx * dx + dz * dz || 1)); m = Math.min(m, Math.hypot(ax + dx * t - q[0], az + dz * t - q[1])); } return m; };
const water = V.water.map(pairs), planks = V.planks.map(r => ({ w: r.w, p: pairs(r.p) })), LEVEL = -1.1, wet = water.length ? await distanceTo(half, .8, g => { g.beginPath(); for (const w of water) outline(g, w); g.fill(); }, breath) : () => 1e4;
// Level among the houses, then low hills, which come down again to a river or the sea.
const heightAt = (x: number, z: number) => { const d = Math.hypot(x, z), s = wet(x, z), land = step(core * .8, core * 2.4, d) * step(3, 70, s) * (4 + 9 * F.fbm(x / 130 + 3, z / 130, 3)) + F.n(x / 26, z / 26) * .25; return s > 4 ? land : mix(-3.4, land, step(-7, 4, s)); };

/* ---------- the ground, painted from above ---------- */
const PX = small ? 2048 : 4096, k = PX / (2 * half), cv = createEl('canvas'); cv.width = cv.height = PX;
const settle = painter(renderer, cv);
const g = cv.getContext('2d'), M = (v: number): number => (v + half) * k, trace = (p: number[][], close?: boolean) => { g.beginPath(); p.forEach(([x, z], i) => i ? g.lineTo(M(x), M(z)) : g.moveTo(M(x), M(z))); if (close) g.closePath(); };
const dab = (x: number, z: number, r: number, c: string, a: number) => { const q = g.createRadialGradient(M(x), M(z), 0, M(x), M(z), r * k); q.addColorStop(0, c + a + ')'); q.addColorStop(.55, c + a * .7 + ')'); q.addColorStop(1, c + '0)'); g.fillStyle = q; g.fillRect(M(x - r), M(z - r), 2 * r * k, 2 * r * k); };
const flecks = (n: number, at: () => number[], cols: string[], len: number) => { g.lineWidth = Math.max(1, .07 * k); for (let c = 0; c < cols.length; c++) { g.strokeStyle = cols[c]; g.beginPath(); for (let i = 0; i < n / cols.length; i++) { const [x, z] = at(), a = R() * 6.28, l = len * (.5 + R()); g.moveTo(M(x), M(z)); g.lineTo(M(x + Math.cos(a) * l), M(z + Math.sin(a) * l)); } g.stroke(); } };
g.fillStyle = '#86a262'; g.fillRect(0, 0, PX, PX); g.lineJoin = g.lineCap = 'round';
for (let i = 0; i < 900; i++) dab((R() * 2 - 1) * half, (R() * 2 - 1) * half, 5 + R() * 20, ['rgba(158,176,102,', 'rgba(108,143,84,', 'rgba(171,178,118,'][i % 3], .3);
await settle();
flecks(small ? 40000 : 110000, () => [(R() * 2 - 1) * half, (R() * 2 - 1) * half], ['rgba(74,104,52,.42)', 'rgba(180,196,122,.4)', 'rgba(98,128,66,.5)'], .5);
await settle();
const wood: number[][] = []; for (let i = 0; i < V.trees.length; i += 3) wood.push([V.trees[i], V.trees[i + 1], V.trees[i + 2] || 5.6 + R() * 3.4]);
await breath(); for (const [x, z, r] of wood) dab(x, z, r * 1.7, 'rgba(47,66,42,', .34);
for (const h of houses) { const c = mid(h.p); dab(c[0], c[1], 11, 'rgba(190,172,128,', .5); }
await settle();
for (const f of fields) {
  await breath();
  g.save(); trace(f.p, true); g.strokeStyle = 'rgba(92,86,52,.7)'; g.lineWidth = 1.1 * k; g.stroke(); g.fillStyle = '#8d7257'; g.fill(); g.clip();
  const c = mid(f.p); for (let i = 0; i < 40; i++) dab(c[0] + (R() - .5) * 70, c[1] + (R() - .5) * 70, 4 + R() * 9, i % 2 ? 'rgba(120,92,66,' : 'rgba(166,138,104,', .35);
  for (const r of f.rows) { trace(r); g.strokeStyle = 'rgba(66,47,34,.62)'; g.lineWidth = .62 * k; g.stroke(); g.save(); g.translate(.42 * k, .42 * k); g.strokeStyle = 'rgba(184,152,114,.5)'; g.lineWidth = .3 * k; g.stroke(); g.restore(); }
  g.restore();
}
await settle();
const track = (p: number[][], w: number, a: number) => { for (const [c, m] of [['rgba(120,124,80,.5)', 2.3], ['rgba(176,160,118,.85)', 1.5], ['rgba(209,193,154,.95)', 1]] as [string, number][]) { trace(p); g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w * m * k; g.stroke(); } g.globalAlpha = 1; };
const nearestWay = (q: number[]) => { let m = 1e9, b = q; for (const line of [...squares.map(s => [...s, s[0]]), ...roads.filter(r => !isTrail(r)).map(r => r.p)]) for (const v of line) if (far(v, q) < m) { m = far(v, q); b = v; } return b; };
for (const r of roads) track(r.p, isTrail(r) ? 1 : 2.1, isTrail(r) ? .6 : 1);
for (const h of houses) { // the wall with the door: the one the drawing marks, or else the one that faces the road
  const c = mid(h.p), aim = h.door || nearestWay(c); let best = 0, m = 1e9; for (let i = 0; i < 4; i++) { const e = mid([h.p[i], h.p[(i + 1) % 4]]), d = far(e, aim) + (h.door ? 0 : far(h.p[i], h.p[(i + 1) % 4]) < 9 ? 0 : 2); if (d < m) { m = d; best = i; } }
  h.wall = best; const a = h.p[best], b = h.p[(best + 1) % 4], L = far(a, b); h.at = clamp(h.door ? ((h.door[0] - a[0]) * (b[0] - a[0]) + (h.door[1] - a[1]) * (b[1] - a[1])) / L : L * (.35 + R() * .3), 1.25, L - 1.25);
  h.step = [0, 1].map(j => a[j] + (b[j] - a[j]) * h.at / L); const w = nearestWay(h.step); if (far(w, h.step) < 24) track([h.step, [mix(h.step[0], w[0], .5) + (R() - .5), mix(h.step[1], w[1], .5) + (R() - .5)], w], 1.1, .9);
}
await settle();
for (const s of squares) {
  await breath();
  trace(s, true); g.strokeStyle = 'rgba(120,124,80,.5)'; g.lineWidth = 3 * k; g.stroke(); g.strokeStyle = 'rgba(181,165,124,.9)'; g.lineWidth = 1.3 * k; g.stroke(); g.fillStyle = '#cfbf98'; g.fill(); g.save(); g.clip();
  const c = mid(s), at = (): [number, number] => [c[0] + (R() - .5) * 74, c[1] + (R() - .5) * 74];
  for (let i = 0; i < 120; i++) dab(...at(), 2 + R() * 7, i % 2 ? 'rgba(170,150,108,' : 'rgba(226,214,180,', .3);
  for (let i = 0; i < 9000; i++) { if (i % 2250 === 2249) await settle(); const [x, z] = at(), r = .08 + R() * .2; g.fillStyle = ['rgba(150,133,98,.5)', 'rgba(236,227,200,.6)', 'rgba(128,116,92,.4)'][i % 3]; g.beginPath(); g.ellipse(M(x), M(z), r * k, r * .7 * k, R() * 3, 0, 6.3); g.fill(); }
  g.restore();
}
await settle();
if (water.length) { // the bank and the bottom, over everything that was painted there
  const cw = createEl('canvas'); cw.width = cw.height = 512; const q = cw.getContext('2d'), im = q.createImageData(512, 512);
  for (let j = 0; j < 512; j++, await breath()) for (let i = 0; i < 512; i++) { const s = wet((i / 511 * 2 - 1) * half, (j / 511 * 2 - 1) * half), o = (j * 512 + i) * 4, deep = step(0, -12, s); im.data[o] = mix(178, 62, deep); im.data[o + 1] = mix(163, 84, deep); im.data[o + 2] = mix(118, 82, deep); im.data[o + 3] = 255 * (1 - step(.4, 3.6, s)); }
  q.putImageData(im, 0, 0); g.drawImage(cw, 0, 0, PX, PX);
}
await settle(); const paint = new THREE.CanvasTexture(cv); paint.colorSpace = THREE.SRGBColorSpace; paint.anisotropy = 8; paint.flipY = false;
const SEG = 180, pos: number[] = [], uv: number[] = [], ix: number[] = [];
for (let j = 0; j <= SEG; j++, await breath()) for (let i = 0; i <= SEG; i++) { const x = (i / SEG * 2 - 1) * half, z = (j / SEG * 2 - 1) * half; pos.push(x, heightAt(x, z), z); uv.push(i / SEG, j / SEG); if (i < SEG && j < SEG) { const a = j * (SEG + 1) + i, b = a + SEG + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
const geo = (p: number[], i: number[] | null, u?: number[] | null, c?: number[]) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (u) q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); if (c) q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); if (i) q.setIndex(i); q.computeVertexNormals(); return q; };
const add = (q: THREE.BufferGeometry, m: THREE.Material, cast = true) => { const o = new THREE.Mesh(q, m); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
add(geo(pos, ix, uv), D.dressed(new THREE.MeshStandardMaterial({ map: paint, roughness: 1 }), fine, D.GRASS, .22, .5));
await breath();
{ // the cut edge, in the same earth as the hex map
  const p: number[] = [], i: number[] = [], c: number[] = [], cutWater: number[] = [], bands: [number, string][] = [[0, '#6f5a38'], [-3, '#6f5a38'], [-3, '#57401f'], [-9, '#57401f'], [-9, '#866639'], [-13, '#866639'], [-13, '#4a3519'], [-22, '#4a3519']];
  for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) { let was: number[] | null = null; for (let n = 0; n <= SEG; n++) { const x = mix(ax, bx, n / SEG) * half, z = mix(az, bz, n / SEG) * half, h = heightAt(x, z), s = p.length / 3; bands.forEach(([y, col], q) => { p.push(x, q ? Math.min(h, y + F.n((x + z) / 30, q >> 1) * 1.6) : h, z); c.push(...new THREE.Color(col).toArray()); if (n && q % 2) i.push(s + q - 9, s + q - 8, s + q - 1, s + q - 1, s + q - 8, s + q); }); const v = [x, Math.min(LEVEL, h), z]; if (was && water.length && (h < LEVEL || was[1] < LEVEL)) cutWater.push(was[0], LEVEL, was[2], ...was, x, LEVEL, z, x, LEVEL, z, ...was, ...v); was = v; } }
  add(geo(p, i, null, c), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), false); if (cutWater.length) add(geo(cutWater, null), new THREE.MeshStandardMaterial({ color: 0x3d6f7c, roughness: .4, side: THREE.DoubleSide }), false);
}
const uTime = { value: 0 }; if (water.length) { const sea = add(new THREE.PlaneGeometry(2 * half, 2 * half).rotateX(-Math.PI / 2), waterSkin(uTime), false); sea.position.y = LEVEL; sea.renderOrder = 1; }
const table = new THREE.Mesh(new THREE.CircleGeometry(4000, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1 })); table.position.y = -22; table.receiveShadow = true; scene.add(table);

/* ---------- houses ---------- */
const buf = (): Buf => ({ p: [], c: [], u: [] }), solid = buf(), roof = buf(), dark = buf(), glow = buf(), col = (c: THREE.ColorRepresentation) => new THREE.Color(c);
const quad = (b: Buf, A: number[], B: number[], C: number[], D: number[], c: THREE.Color, u?: number[][]) => { for (const [v, t] of [[A, 0], [B, 1], [C, 2], [A, 0], [C, 2], [D, 3]] as [number[], number][]) { b.p.push(...v); b.c.push(c.r, c.g, c.b); b.u.push(...(u ? u[t] : [0, 0])); } };
const block = (b: Buf, at: Place, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: THREE.Color) => { const v: Place = (x, y, z) => at(x, y, z), a = v(x0, y0, z0), d = v(x1, y0, z0), e = v(x1, y1, z0), f = v(x0, y1, z0), a2 = v(x0, y0, z1), d2 = v(x1, y0, z1), e2 = v(x1, y1, z1), f2 = v(x0, y1, z1); quad(b, a, d, e, f, c); quad(b, d2, a2, f2, e2, c); quad(b, a2, a, f, f2, c); quad(b, d, d2, e2, e, c); quad(b, f, e, e2, f2, c); quad(b, a2, d2, d, a, c); };
const tint = (c: string | THREE.Color, a: number) => col(c).multiplyScalar(1 + (R() - .5) * a), OAK = col('#4a3423'), OAK2 = col('#5d432c'), STONE = ['#8f8a7e', '#9d978a', '#7f7b72', '#a59d8c'], PLASTER = ['#e6dabd', '#ddcda8', '#efe6cf', '#d9c6a2', '#e3cfae'], PAINT = ['#6f2f26', '#38566b', '#4f6640', '#7a5a2e'];
const stacks: number[][] = [];
for (const h of houses) {
  await breath(); const L4 = [0, 1, 2, 3].map(i => far(h.p[i], h.p[(i + 1) % 4])), first = L4[0] > L4[1] ? 0 : 1, len = L4[first], wid = L4[first ? 0 : 1], c0 = mid(h.p), a = h.p[first], b = h.p[(first + 1) % 4], ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
  const slate = (c => c.b > c.r)(col(h.roof)), ground = Math.min(...h.p.map(p => heightAt(p[0], p[1])), heightAt(c0[0], c0[1])), y0 = Math.max(...h.p.map(p => heightAt(p[0], p[1]))) + .25, wallH = len > 11.4 ? 3.5 : 2.9, rise = wid * .56, hl = len / 2, hw = wid / 2;
  h.y = y0; const at = (x: number, y: number, z: number) => [c0[0] + ux * x - uz * z, y0 + y, c0[1] + uz * x + ux * z], skin = slate ? tint(STONE[1], .1) : tint(PLASTER[R() * 5 | 0], .06), trim = col(PAINT[R() * 4 | 0]);
  block(solid, at, -hl - .12, hl + .12, ground - y0 - .8, .3, -hw - .12, hw + .12, tint(STONE[0], .1));
  // the four walls: a frame of oak, panels between the posts, windows, and the door on its own wall
  const corner = [at(-hl, 0, -hw), at(hl, 0, -hw), at(hl, 0, hw), at(-hl, 0, hw)].map(v => [v[0], v[2]]);
  for (let i = 0; i < 4; i++) {
    const A = corner[i], B = corner[(i + 1) % 4], l = far(A, B), tx = (B[0] - A[0]) / l, tz = (B[1] - A[1]) / l, gable = i % 2, W = (s: number, y: number, o: number) => [A[0] + tx * s + tz * o, y0 + y, A[1] + tz * s - tx * o];
    const door = far(mid([A, B]), mid([h.p[h.wall], h.p[(h.wall + 1) % 4]])) < .4 ? clamp((h.step[0] - A[0]) * tx + (h.step[1] - A[1]) * tz, 1.1, l - 1.1) : -9;
    quad(solid, W(0, .3, 0), W(l, .3, 0), W(l, wallH, 0), W(0, wallH, 0), skin); if (gable) quad(solid, W(0, wallH, 0), W(l, wallH, 0), W(l / 2, wallH + rise, 0), W(l / 2, wallH + rise, 0), skin);
    const beam = (s0: number, s1: number, a0: number, a1: number, c = OAK) => block(solid, (s, y, o) => W(s, y, o), s0, s1, a0, a1, -.02, .09, c), n = Math.max(2, Math.round(l / 2.5)), w = l / n;
    if (!slate) { beam(0, l, .3, .52); beam(0, l, wallH - .22, wallH); for (let q = 0; q <= n; q++) { const s = clamp(q * w, .11, l - .11); if (Math.abs(s - door) > .75) beam(s - .11, s + .11, .5, wallH - .2); } if (gable) { beam(l / 2 - .1, l / 2 + .1, wallH, wallH + rise - .2); beam(l * .25, l * .75, wallH + rise * .48, wallH + rise * .48 + .17); } }
    else for (const s of [0, l]) for (let y = .3; y < wallH; y += .46) beam(s ? l - .3 - (y * 9 | 0) % 2 * .2 : 0, s || .3 + (y * 9 | 0) % 2 * .2, y, y + .4, tint(STONE[3], .2));
    for (let q = 0; q < n; q++) {
      const s = (q + .5) * w, over = Math.abs(s - door); if (over < 1.25) continue;
      if (R() < .72) { const ww = .42, lo = 1.25, hi = 2.25; quad(h.lit ? glow : dark, W(s - ww, lo, .05), W(s + ww, lo, .05), W(s + ww, hi, .05), W(s - ww, hi, .05), col('#fff')); beam(s - ww - .1, s + ww + .1, lo - .12, lo, OAK2); beam(s - ww - .1, s + ww + .1, hi, hi + .1, OAK2); beam(s - ww - .1, s - ww, lo, hi, OAK2); beam(s + ww, s + ww + .1, lo, hi, OAK2); beam(s - .03, s + .03, lo, hi, OAK2); beam(s - ww, s + ww, 1.72, 1.78, OAK2); if (w > 1.95) for (const v of [-1, 1]) beam(s + v * .72 - .17, s + v * .72 + .17, lo - .04, hi + .04, trim); }
      else if (!slate) for (const v of [1, -1]) if (R() < .6) quad(solid, W(s - v * w * .42, .5, .07), W(s - v * w * .42 + v * .22, .5, .07), W(s + v * w * .42, wallH - .2, .07), W(s + v * w * .42 - v * .22, wallH - .2, .07), OAK);
    }
    if (gable) { const s = l / 2 + (slate ? 0 : l * .11), y = wallH + rise * .1; quad(h.lit ? glow : dark, W(s - .28, y, .05), W(s + .28, y, .05), W(s + .28, y + .7, .05), W(s - .28, y + .7, .05), col('#fff')); beam(s - .38, s + .38, y - .1, y, OAK2); beam(s - .38, s + .38, y + .7, y + .8, OAK2); }
    if (door > 0) {
      block(solid, W, door - .52, door + .52, .02, 2.12, 0, .1, trim); for (const v of [-.26, 0, .26]) beam(door + v - .015, door + v + .015, .05, 2.1, col('#241812')); beam(door - .68, door - .52, 0, 2.3, OAK); beam(door + .52, door + .68, 0, 2.3, OAK); beam(door - .75, door + .75, 2.12, 2.32, OAK);
      block(solid, W, door - .85, door + .85, -.6, .06, .05, .95, tint(STONE[3], .1)); block(roof, (s, y, o) => W(s, y - o * .5, o), door - 1, door + 1, 2.78, 2.9, 0, 1.05, col(h.roof)); h.lamp = W(door + 1, 2.05, .35);
      if (h.lit) { block(solid, W, door + .97, door + 1.03, 2.3, 2.36, 0, .4, OAK); block(glow, W, door + .9, door + 1.1, 1.95, 2.25, .26, .46, col('#fff')); }
    }
  }
  const tile = col(h.roof).lerp(col(slate ? '#7f93a3' : '#a4603c'), slate ? .35 : .5), ol = hl + .55, oh = .6, drop = oh * rise / hw, sl = Math.hypot(hw + oh, rise + drop); // warmer than the drawing, to read under sunlight
  for (const v of [-1, 1]) { const e = (x: number, t: number, th: number) => at(x, wallH + mix(rise, -drop, t) + th, v * mix(0, hw + oh, t)), u = [[0, 0], [len / 2.4, 0], [len / 2.4, sl / 2.4], [0, sl / 2.4]]; quad(roof, e(-ol, 0, .26), e(ol, 0, .26), e(ol, 1, .26), e(-ol, 1, .26), tint(tile, .05).copy(tile), u); quad(solid, e(-ol, 0, .02), e(ol, 0, .02), e(ol, 1, .02), e(-ol, 1, .02), OAK); quad(solid, e(-ol, 1, .02), e(ol, 1, .02), e(ol, 1, .26), e(-ol, 1, .26), OAK2); for (const x of [-ol, ol]) quad(solid, e(x, 0, -.06), e(x, 1, -.06), e(x, 1, .27), e(x, 0, .27), OAK2); }
  block(roof, at, -ol, ol, wallH + rise + .18, wallH + rise + .36, -.17, .17, tile.clone().multiplyScalar(.82));
  if (len > 8.6) { const x = (R() < .5 ? -1 : 1) * hl * (.35 + R() * .25), z = hw * .18, t = wallH + rise + .95; block(solid, at, x - .42, x + .42, wallH, t, z - .42, z + .42, tint(STONE[2], .1)); block(solid, at, x - .52, x + .52, t, t + .16, z - .52, z + .52, col(STONE[3])); block(solid, at, x - .2, x + .2, t + .16, t + .42, z - .2, z + .2, col('#8a4a32')); if (h.lit || R() < .35) stacks.push(at(x, t + .5, z)); }
}
for (const w of V.wells) { // a stone ring under a little roof
  const p = pairs(w), c = mid(p), r = far(p[0], c), y = heightAt(c[0], c[1]), n = p.length, ring = (q: number, f: number, h: number) => [c[0] + (p[q % n][0] - c[0]) * f, y + h, c[1] + (p[q % n][1] - c[1]) * f];
  for (let i = 0; i < n; i++) { const s = tint(STONE[i % 4], .15); quad(solid, ring(i, 1, -.4), ring(i + 1, 1, -.4), ring(i + 1, 1, .85), ring(i, 1, .85), s); quad(solid, ring(i, 1.04, .85), ring(i + 1, 1.04, .85), ring(i + 1, .74, .9), ring(i, .74, .9), tint(STONE[3], .15)); quad(solid, ring(i, .76, .88), ring(i + 1, .76, .88), ring(i + 1, .76, .1), ring(i, .76, .1), tint(STONE[2], .15)); quad(solid, ring(i, .77, .3), ring(i + 1, .77, .3), [c[0], y + .3, c[1]], [c[0], y + .3, c[1]], col('#27404a')); }
  const at = (x: number, h: number, z: number) => [c[0] + x * .9 - z * .44, y + h, c[1] + x * .44 + z * .9]; for (const v of [-1, 1]) block(solid, at, v * r * .9 - .1, v * r * .9 + .1, .3, 3, -.1, .1, OAK); block(solid, at, -r, r, 2, 2.14, -.09, .09, OAK2); block(solid, at, -.16, .16, 1.25, 1.6, -.16, .16, OAK2); block(solid, at, -.02, .02, 1.6, 2, -.02, .02, col('#b9a377'));
  for (const v of [-1, 1]) quad(roof, at(-r - .5, 3.7, 0), at(r + .5, 3.7, 0), at(r + .5, 2.75, v * 1.5), at(-r - .5, 2.75, v * 1.5), col('#a4603c'), [[0, 0], [2, 0], [2, .8], [0, .8]]);
}
// Piers, and a bridge wherever a road crosses the water: boards on posts, with a rail on bridges.
const boards = (a: number[], b: number[], w: number, y: number, rail: boolean) => { const l = far(a, b), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, at = (x: number, h: number, z: number) => [a[0] + ux * x - uz * z, h, a[1] + uz * x + ux * z], n = Math.ceil(l / .45), m = Math.max(1, Math.round(l / 3.2)); for (let i = 0; i < n; i++) block(solid, at, i * l / n + .03, (i + 1) * l / n - .03, y - .14, y, -w / 2, w / 2, tint('#7d6448', .22)); for (const v of [-1, 1]) { block(solid, at, 0, l, y - .4, y - .14, v * w * .38 - .12, v * w * .38 + .12, OAK2); for (let i = 0; i <= m; i++) { const x = clamp(i * l / m, .12, l - .12); block(solid, at, x - .12, x + .12, -4, y + (rail ? 1 : .35), v * w / 2 - .12, v * w / 2 + .12, OAK); } if (rail) block(solid, at, 0, l, y + .86, y + 1, v * w / 2 - .08, v * w / 2 + .08, OAK2); } };
for (const o of planks) for (let i = 1; i < o.p.length; i++) boards(o.p[i - 1], o.p[i], o.w, -.1, false);
if (water.length) for (const r of roads) { // walk each road and lay one bridge from bank to bank
  let from: number[] | null = null; for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], l = far(a, b); for (let s = 0; s < l; s += .5) { const q = [mix(a[0], b[0], s / l), mix(a[1], b[1], s / l)], over = wet(q[0], q[1]) < 1.5; if (over) from ||= q; else if (from) { if (far(from, q) > 2) boards(from, q, Math.max(2.4, r.w * 1.6), .3, true); from = null; } } }
}
const shingle = (() => { const c = createEl('canvas'), q = c.getContext('2d'); c.width = c.height = 256; q.fillStyle = '#e9e4de'; q.fillRect(0, 0, 256, 256); for (let r = 0; r < 8; r++) for (let i = -1; i < 9; i++) { const v = 196 + R() * 59 | 0; q.fillStyle = `rgb(${v},${v - 5},${v - 9})`; q.fillRect(i * 32 + r % 2 * 16 + 1, r * 32, 30, 31); q.fillStyle = 'rgba(40,24,18,.5)'; q.fillRect(i * 32 + r % 2 * 16, r * 32 + 28, 32, 4); q.fillRect(i * 32 + r % 2 * 16, r * 32, 1.5, 32); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide, vertexColors: true, ...o }), lampM = std({ color: 0x3d4a52, emissive: 0xff9a35, emissiveIntensity: 0, roughness: .4 });
for (const [b, m] of [[solid, D.dressed(std({}), fine, D.STONE, .42, .6)], [roof, D.dressed(std({ map: shingle }), fine, D.TILE, .55, 1, true)], [dark, std({ color: 0x33414a, roughness: .25 })], [glow, lampM]] as [Buf, THREE.Material][]) if (b.p.length) { await breath(); add(geo(b.p, null, b.u, b.c), m); }

/* ---------- the wood, the orchard and the crops ---------- */
const lump = (s: number) => { const r = rng(s), p: number[] = [], c: number[] = []; for (let i = 0; i < 6; i++) { const q = new THREE.IcosahedronGeometry(1, 1), a = i / 5 * 6.28 + r(), o = i ? .46 : 0, z = i ? .52 + r() * .12 : .72, y = i ? .78 + r() * .4 : 1.3, v = q.attributes.position; for (let j = 0; j < v.count; j++) { const x = v.getX(j), t = v.getY(j), w = v.getZ(j), d = 1 + .22 * Math.sin(x * 5 + s) * Math.sin(t * 6 + i) * Math.sin(w * 5 + 2); const Y = y + t * z * d * .85; p.push(Math.cos(a) * o + x * z * d, Y, Math.sin(a) * o + w * z * d); const l = .62 + .4 * clamp(Y / 1.9); c.push(l, l, l); } } return geo(p, null, null, c); };
const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), tone = new THREE.Color();
const many = (q: THREE.BufferGeometry, m: THREE.MeshStandardMaterial, list: Grown[], cast = true) => { const o = new THREE.InstancedMesh(q, m, list.length); list.forEach(([x, y, z, sx, sy, rot, c], i) => { o.setMatrixAt(i, m4.compose(P3.set(x, y, z), qt.setFromEuler(eu.set(0, rot, 0)), S3.set(sx, sy, sx))); o.setColorAt(i, tone.set(c)); }); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; scene.add(o); };
const clear = ([x, z, r]: number[]) => wet(x, z) > 2.5 && Math.abs(x) < half - 1 && Math.abs(z) < half - 1 && !houses.some(h => far(mid(h.p), [x, z]) < 5.5) && !roads.some(o => toLine([x, z], o.p) < 1.3);
const LEAF = ['#5d8250', '#4c7349', '#6b8c50', '#456a4c', '#7c9553', '#547c5a'], trees = wood.filter(clear), leaf = D.dressed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), fine, D.LEAF, .32, 1.1);
const placed = trees.map(([x, z, r]) => { const y = heightAt(x, z), tall = r * (1.02 + R() * .3); return { x, y, z, r: r * .74, tall, rot: R() * 6.28, c: '#' + new THREE.Color(LEAF[R() * 6 | 0]).multiplyScalar(.86 + R() * .28).getHexString() }; });
await breath(); for (let i = 0; i < 3; i++, await breath()) many(lump(i * 13 + 5), leaf, placed.filter((_, n) => n % 3 === i).map((t): Grown => [t.x, t.y + t.tall * .3, t.z, t.r, t.tall * .82, t.rot, t.c]));
many(new THREE.CylinderGeometry(.55, .9, 1, 7).translate(0, .5, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), placed.map((t): Grown => [t.x, t.y - .3, t.z, t.r * .12 + .12, t.tall * .8, t.rot, '#5b4530']));
await breath(); const crop: Grown[] = []; for (const f of fields) { await breath(); const c = ['#7f9a45', '#a5a04c', '#c2a552', '#6f9148'][R() * 4 | 0]; for (const r of f.rows) for (let i = 1; i < r.length; i++) { const l = far(r[i - 1], r[i]); for (let s = R(); s < l; s += .85) { const x = mix(r[i - 1][0], r[i][0], s / l) + .45, z = mix(r[i - 1][1], r[i][1], s / l) + .45; if (R() < .93) crop.push([x, heightAt(x, z), z, .34 + R() * .16, .42 + R() * .3, R() * 6, c]); } } }
if (crop.length) many(new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, .5, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, side: THREE.DoubleSide }), crop, false);

/* ---------- light, lamps and smoke ---------- */
const sun = new THREE.DirectionalLight(0xffffff, 3), sky = new THREE.HemisphereLight(0xffffff, 0x888888, 1.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096); sun.shadow.bias = -.0004; scene.add(sun, sun.target, sky);
const lamps = houses.filter(h => h.lit && h.lamp).map(h => { const l = new THREE.PointLight(0xffb55a, 0, 26, 1.7); l.position.set(...(h.lamp as [number, number, number])); scene.add(l); return l; });
const hearths = smoke(); hearths.set(stacks.map(s => ({ x: s[0], y: s[1], z: s[2], size: 1.9 }))); scene.add(hearths.mesh); scene.fog = new THREE.Fog(0xffffff, 1e6, 2e6);
let fill = 1; const dir = new THREE.Vector3(0, 1, 0), lit = { x: 1e9, z: 0, h: 1 };
const V3 = {
  scene, half, heightAt, name: V.name,
  shade(cam: Eye, force?: boolean) { const h = clamp(cam.d * .95, 45, half * 1.5); if (!force && Math.hypot(cam.x - lit.x, cam.z - lit.z) < lit.h * .15 && h < lit.h * 1.15 && h > lit.h * .7) return; Object.assign(lit, { x: cam.x, z: cam.z, h }); Object.assign(sun.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 50, far: 1500 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = h / 900; sun.target.position.set(cam.x, 0, cam.z); sun.position.copy(dir).multiplyScalar(700).add(sun.target.position); renderer.shadowMap.needsUpdate = true; },
  light(s: Daylight, cam: Eye) { sun.color.copy(s.sun); sun.intensity = s.power * mix(1, .95, s.night); sky.color.copy(s.sky); sky.groundColor.copy(s.ground); sky.intensity = fill = s.fill * mix(1, .85, s.night); scene.background = s.back; table.material.color.copy(s.back).multiply(new THREE.Color(.62, .74, .95)); dir.copy(s.dir); lampM.emissiveIntensity = s.night * 1.7; for (const l of lamps) l.intensity = s.night * 70; hearths.light(s.night); scene.fog.color.copy(s.back); V3.shade(cam, true); },
  tick(t: number) { hearths.uniforms.uTime.value = uTime.value = t % 3600; }, glow(v: number) { sky.intensity = fill * (1 + 1.1 * v); }, wind(x: number, z: number) { hearths.uniforms.uWind.value.set(x, z); },
};
breath.done(); return V3;
};
