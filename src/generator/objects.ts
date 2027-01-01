// Furnishes finished ground: trees, towns, ruins and road marks, as plain numbers for the page to draw as instances.
// Takes a whole sheet, or only the hexes given. Every spot draws its own luck, so the outcome is the same either way.
import { REALMS, STYLES } from './world';
import type { Ground, Spot, Things, World } from './types';
import { sheetOf, key, clamp, mix } from './hex';
export const furnish = (T: Ground, W: World, hexes = T.hexes): Things => {
const { hexAt, hexCentre } = W.hex;
const kinds: Record<string, number[]> = {}, put = (k: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, rot: number, col: string, tilt = 0) => (kinds[k] ||= []).push(x, y, z, sx, sy, sz, rot, tilt, parseInt(col.slice(1), 16));
// Trees, bushes and houses take the colours of the country they stand in.
const shaded = (c: string, t: number) => '#' + [1, 3, 5].map(i => Math.round(clamp(parseInt(c.slice(i, i + 2), 16) * t, 0, 255)).toString(16).padStart(2, '0')).join('');
const vivid = (c: string, t = 1) => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), m = (v[0] + v[1] + v[2]) / 3; return '#' + v.map(a => Math.round(clamp(m + (a - m) * t, 0, 255)).toString(16).padStart(2, '0')).join(''); };
const HOME = { oak: ['#7d7a45', '#6c7040', '#8a834c', '#757c48', '#918650'], fir: ['#5a6349', '#4a5340', '#3f4736', '#646b4c'], bush: ['#7b8049', '#8a8b52', '#696f41'], bare: '#57503f', mire: '#5b5140', palm: ['#7f8a45'] }, WOODS: Record<string, typeof HOME> = { home: HOME };
const woods = (n: string) => WOODS[n] ||= (() => { const S = STYLES[n], many = (a: string[], ...t: number[]) => a.flatMap(c => t.map(v => shaded(vivid(c, REALMS[n].vivid), v))); return { oak: many(S.light, 1.02, .9, .8), fir: many(S.dark, 1, .86, .74), bush: many([...S.light, ...S.dark], .92, .8), bare: shaded(S.dark[0], n === 'lava' ? .45 : .72), mire: shaded(S.dark[0], .66), palm: many(S.light, .95, .8) }; })();
const countryOf = (x: number, z: number) => { const l = W.countryAt(x, z); let p = l.length > 1 ? R() : 0; for (const [n, w] of l) if ((p -= w) <= 0) return n === 'home' ? null : n; return l[0][0] === 'home' ? null : l[0][0]; };
let luck = 0; const R = () => { luck = luck + 0x6D2B79F5 | 0; let t = Math.imul(luck ^ luck >>> 15, 1 | luck); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const draw = (a: number, b: number) => { luck = Math.imul(a + 7919, 374761393) ^ Math.imul(b + 104729, 668265263) ^ W.seed; }, pick = <A>(a: ArrayLike<A>): A => a[R() * a.length | 0];
const free = (x: number, z: number, m = 1.35) => T.sites.every(s => Math.hypot(x - s.x, z - s.z) > s.rad * m);
const cellOf = (x: number, z: number) => clamp(Math.round((z - T.oz + T.HALF) / T.CELL), 0, T.N - 1) * T.N + clamp(Math.round((x - T.ox + T.HALF) / T.CELL), 0, T.N - 1);
const keys = new Set(hexes.map(h => key(h.q, h.r))), mine = (h: Spot) => keys.has(key(...h)), mids = hexes.map(h => hexCentre(h.q, h.r)), box = [0, 1].map(i => { const v = mids.map(p => p[i] - (i ? T.oz : T.ox)); return [Math.min(...v) - 60, Math.max(...v) + 60]; }), STEP = 8.6;
for (let j = 0; j < 230; j++) for (let i = 0; i < 227; i++) {
  const x = i * STEP - 972, z = j * STEP - 985; if (x < box[0][0] || x > box[0][1] || z < box[1][0] || z > box[1][1]) continue; draw(i + T.sx * 227, j + T.sy * 230);
  const lot = T.base ? null : countryOf(x + T.ox, z + T.oz), K = lot && REALMS[lot], tint = lot ? woods(lot) : HOME, sway = 8 * Math.min(1, 1.45 - (K ? STYLES[lot].regular : .4)), big = K?.tall || 1;
  const X = x + T.ox + (R() - .5) * sway, Z = z + T.oz + (R() - .5) * sway; if (!mine(hexAt(X, Z))) continue;
  const k = cellOf(X, Z); if (T.sdf[k] < 3 || T.riverD[k] < 4 || T.roadD[k] < 5 || T.gorge[k] > 0) continue;
  const y = T.heightAt(X, Z), palm = K?.palm && T.sdf[k] < 260 ? K.palm : 0;
  if (K?.shard && T.mount[k] < 40 && !T.wood[k] && free(X, Z, 1.5) && T.noise.n(X / 95 + 31, Z / 95) > .22 && R() < .13) { const s = 5 + R() * 11; put('shard', X, y - 1, Z, s, s * (1 + R() * .9), s, R() * 6, K.shard, (R() - .5) * .3); continue; }
  if (palm && T.mount[k] < 6 && !T.wood[k] && free(X, Z) && R() < palm * .07) { const s = 11 + R() * 5; put('palm', X, y - .4, Z, s, s * (1 + R() * .3), s, R() * 6, pick(tint.palm), (R() - .5) * .3); continue; }
  if (T.wood[k] === 2 && palm && R() < palm) { if (!free(X, Z, 1.12) || T.mount[k] > 34 || R() < .3) continue; const s = 12 + R() * 6; put('palm', X, y - .5, Z, s, s * (1 + R() * .35), s, R() * 6, pick(tint.palm), (R() - .5) * .25); }
  else if (T.wood[k] === 2) { if (T.mount[k] > 34 || !free(X, Z, 1.12) || R() < .3) continue; const s = (10 + R() * 6.5) * big; put('oak', X, y - .5, Z, s, s * (.92 + R() * .3), s, R() * 6, pick(tint.oak)); }
  else if (T.wood[k]) { if (T.mount[k] > 34 || !free(X, Z, 1.12)) continue; const s = (9 + R() * 6.5) * big; put('fir', X, y - .6, Z, s * .72, s * 1.45, s * .72, R() * 6, pick(tint.fir)); }
  else if (T.bogAt(X, Z) > .4 && T.mount[k] < 6) { // reeds by the pools, and now and then a drowned tree
    const p = T.poolAt(X, Z, T.bogAt(X, Z)); if (!free(X, Z) || R() > (p > .03 ? .07 : p > -.14 ? .8 : .3)) continue;
    if (p < 0 && R() < .035) put('bare', X, y - .4, Z, 13, 11 + R() * 7, 13, R() * 6, tint.bare, (R() - .5) * .3); else if (p < -.1 && R() < .12) put('bush', X, y - .4, Z, 6 + R() * 5, 4 + R() * 3, 6 + R() * 5, R() * 6, pick(['#5f6b41', '#6d7446', '#55603b'])); else { const s = 5 + R() * 4; put('reed', X, y - .3, Z, s, s * (.9 + R() * .5), s, R() * 6, pick(['#8f8c55', '#767a44', '#a09a62', '#696f3f'])); }
  }
  else if (T.deadAt(X, Z) > .45 && R() < .42) put('bare', X, y - .4, Z, 12, 9 + R() * 8, 12, R() * 6, tint.mire, (R() - .5) * .25);
  else if (T.sandAt(X, Z) < .42 && T.mount[k] < 6 && free(X, Z)) { const v = T.noise.fbm(X / 60, Z / 60, 2); if (R() < .05 + clamp(v) * .5) put('bush', X, y - .3, Z, 3 + R() * 4, 2.5 + R() * 3, 3 + R() * 4, R() * 6, pick(tint.bush)); }
}
const WALL0 = ['#d8d2ba', '#cdc6ab', '#e0dac4'], TILE0 = ['#a5673c', '#b3713f', '#8f5633', '#a05a3a'], STONE = '#b9b39c', STONE2 = '#a39d86', RED = '#981d0f'; let WALL = WALL0, TILE = TILE0;
const house = (x: number, z: number, s: number, rot: number, y = T.heightAt(x, z)) => { const w = s * (.8 + R() * .3), d = s * (1.1 + R() * .5), h = s * (.65 + R() * .35); put('box', x, y - .8, z, w, h + .8, d, rot, pick(WALL)); put('roof', x, y + h, z, w * 1.22, s * .62, d * 1.12, rot, pick(TILE)); };
const flag = (x: number, y: number, z: number, h = 7) => { put('cyl', x, y, z, .5, h, .5, 0, '#4a3524'); put('box', x + 2.3, y + h * .66, z, 4.4, h * .3, .3, 0, RED); };
const tower = (x: number, y: number, z: number, w: number, h: number, roof = true) => { put('cyl', x, y - 1, z, w, h + 1, w, 0, STONE); if (roof) put('tip', x, y + h, z, w * 1.35, w * 1.5, w * 1.35, 0, pick(TILE)); else put('cyl', x, y + h, z, w * 1.2, w * .28, w * 1.2, 0, STONE2); };
for (const s of T.sites) if (mine([s.q, s.r])) { draw(s.q * 31, s.r * 17);
  const lot = T.base ? 'home' : W.countryAt(s.x, s.z)[0][0], look = lot !== 'home' && STYLES[lot]; WALL = look ? [1, .94, 1.04].map(t => shaded(look.wall, t)) : WALL0; TILE = look ? [1, .88, 1.1, .95].map(t => shaded(look.roof, t)) : TILE0; // houses follow the country
  const { x, y, z, rad } = s, ok = (a: number, b: number) => T.sdAt(a, b) > 3 && T.riverD[cellOf(a, b)] > 4;
  const placed: number[][] = [], fit = (a: number, b: number, m: number) => placed.every(p => Math.hypot(p[0] - a, p[1] - b) > (p[2] + m)) && ok(a, b);
  const scatter = (n: number, r0: number, r1: number, size: number) => { for (let i = 0, t = 0; i < n && t < n * 30; t++) { const a = R() * 6.283, d = Math.sqrt(mix(r0 * r0, r1 * r1, R())), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, sz = size * (.85 + R() * .35); if (!fit(X, Z, sz * .72)) continue; placed.push([X, Z, sz * .72]); house(X, Z, sz, Math.round(a * 1.27) * .785 + (R() - .5) * .3); i++; } };
  if (s.kind === 'city' || s.kind === 'town') {
    const n = s.kind === 'city' ? 11 : 8, W = rad * .95, off = .2, road = T.roads.flat().filter(p => Math.abs(Math.hypot(p[0] - x, p[1] - z) - rad) < 9)[0], gate = road ? Math.atan2(road[1] - z, road[0] - x) : 1.5;
    const g0 = Math.floor(((gate - off) / 6.28318 + 1) % 1 * n);
    for (let i = 0; s.walled && i < n; i++) {
      const a = off + i / n * 6.28318, b = off + (i + 1) / n * 6.28318, ax = x + Math.cos(a) * W, az = z + Math.sin(a) * W, bx = x + Math.cos(b) * W, bz = z + Math.sin(b) * W, L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, rot = -Math.atan2(bz - az, bx - ax);
      tower(ax, y, az, 4.2, 8.5, false);
      if (i === g0) { for (const q of [.36, .64]) tower(mix(ax, bx, q), y, mix(az, bz, q), 3.8, 9.5); put('box', mx, y + 4.6, mz, L * .2, 2.8, 1.8, rot, STONE2); for (const q of [.17, .83]) put('box', mix(ax, bx, q), y - 1, mix(az, bz, q), L * .34, 6.6, 1.8, rot, STONE); }
      else put('box', mx, y - 1, mz, L, 6.6, 1.8, rot, STONE);
    }
    const big = s.kind === 'city' ? 1 : .72, kx = x - rad * .3, kz = z - rad * .32; placed.push([kx, kz, 9.5 * big]);
    put('box', kx, y, kz, 12 * big, 9 * big, 9 * big, .2, STONE); put('roof', kx, y + 9 * big, kz, 13 * big, 5 * big, 10 * big, .2, pick(TILE));
    tower(kx - 6.5 * big, y, kz - 4 * big, 5 * big, 19 * big); tower(kx + 6.5 * big, y, kz + 3.5 * big, 4.6 * big, 15 * big); flag(kx - 6.5 * big, y + 26 * big, kz - 4 * big);
    if (s.kind === 'city') {
      const ex = x + rad * .36, ez = z + rad * .3; placed.push([ex, ez, 10.5]);              // the arena
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; put('box', ex + Math.cos(a) * 8, y, ez + Math.sin(a) * 6.6, 1.7, 6 + (i % 2), 3.1, -a, i % 2 ? STONE : '#cbbd96'); }
      put('cyl', ex, y, ez, 13, .5, 10.6, 0, '#dcc08a');
      scatter(34, 0, rad * .84, 4.6); scatter(16, rad * 1.15, rad * 1.7, 4.4);
      const wx = x + rad * 1.45, wz = z - rad * .5; if (ok(wx, wz)) { const wy = T.heightAt(wx, wz); put('cyl', wx, wy - 1, wz, 5, 11, 5, 0, WALL[0]); put('tip', wx, wy + 10, wz, 6.4, 4.5, 6.4, 0, TILE[0]); for (const r of [.5, 2.07]) put('box', wx + Math.sin(r) * 7, wy + 9.5 - Math.cos(r) * 7, wz + 3.4, 1.5, 14, .4, 0, '#7a4a2b', r); }
      let px = x, pz = z; for (let i = 0; i < 70 && T.sdAt(px, pz) > 1; i++) { const a = T.sdAt(px + 3, pz) - T.sdAt(px - 3, pz), b = T.sdAt(px, pz + 3) - T.sdAt(px, pz - 3), l = Math.hypot(a, b) || 1; px -= a / l; pz -= b / l; }
      if (T.sdAt(px, pz) > 1.5) continue;                                         // not a port
      const da = Math.atan2(T.sdAt(px, pz + 4) - T.sdAt(px, pz - 4), T.sdAt(px + 4, pz) - T.sdAt(px - 4, pz)) + Math.PI, c = Math.cos(da), sn = Math.sin(da);
      for (const o of [-9, 3]) { put('box', px + c * 9 - sn * o, -3, pz + sn * 9 + c * o, 22, 4.6, 2.6, -da, '#7a5a3a'); }
      for (const [o, f] of [[-3, 15], [10, 12]]) { const X = px + c * f - sn * o, Z = pz + sn * f + c * o; put('box', X, -.6, Z, 9, 2.4, 3, -da, '#6b4527'); put('cyl', X, 1.5, Z, .5, 10, .5, 0, '#4a3524'); put('box', X, 4.5, Z, .4, 5.5, 5, -da, '#efe7d0'); }
    } else { scatter(17, 0, rad * .8, 4.2); scatter(6, rad * 1.18, rad * 1.6, 4.2); }
  } else if (s.kind === 'village') { put('cyl', x, y - .5, z, 2.6, 2, 2.6, 0, STONE2); placed.push([x, z, 4]); const bx = x - 7, bz = z - 6; placed.push([bx, bz, 6]); house(bx, bz, 7.5, .3); scatter(11, 5, rad, 5); }
  else if (/king|pyramid|tomb|temple|den /i.test(s.name)) { for (let i = 0; i < 4; i++) put('pyr', x, y - 1 + i * 5, z, 27 - i * 6.6, 6, 27 - i * 6.6, .3, i % 2 ? '#c9ad74' : '#b99a61'); put('box', x + 3, y, z + 11, 5, 6, 5, .3, '#2a221a'); for (const o of [-10, 14]) { put('pyr', x + o, y - 1, z + 17, 2.6, 13, 2.6, .3, '#c9ad74'); } }
  else if (/archive|library|shrine|hall/i.test(s.name)) { put('box', x, y - 1, z, 25, 2, 17, .15, STONE2); for (let i = 0; i < 12; i++) { const X = x - 10 + (i % 6) * 4, Z = z + (i < 6 ? -6 : 6), h = pick([3, 6, 10, 10, 8]); put('cyl', X, y + 1, Z, 1.8, h, 1.8, 0, STONE); if (h > 9) put('box', X, y + 1 + h, Z, 2.6, .9, 2.6, 0, STONE2); } put('box', x - 6, y + 11.9, z - 6, 9, 1.6, 2.6, 0, STONE); put('cyl', x + 9, y + 1.4, z + 1, 1.8, 9, 1.8, .4, STONE, 1.5); }
  else { for (let i = 0; i < 4; i++) { const a = i * 1.5708 + .5, X = x + Math.cos(a) * 12, Z = z + Math.sin(a) * 12; tower(X, y, Z, 5.4, [17, 9, 21, 13][i], i === 2); const b = a + 1.5708, X2 = x + Math.cos(b) * 12, Z2 = z + Math.sin(b) * 12; put('box', (X + X2) / 2, y - 1, (Z + Z2) / 2, 17, [8, 5, 7, 3][i], 2, -Math.atan2(Z2 - Z, X2 - X), '#7c7767'); } tower(x, y, z, 8, 24, false); }
}
const inside = (h: Spot) => { const [a, b] = sheetOf(...h); return a === T.sx && b === T.sy; };
// Roads may cross older sheets, so their height comes from whichever sheet holds the ground.
const groundAt = (x: number, z: number) => { const [a, b] = sheetOf(...hexAt(x, z)), t = a === T.sx && b === T.sy ? T : W.sheets.find(s => s.sx === a && s.sy === b); return t && t.heightAt(x, z); }, every = [...T.sites, ...W.sheets.flatMap(s => s.sites)];
for (const r of T.roads) for (let i = 1; i < r.length; i++) for (const t of [0, .5]) { const X = mix(r[i - 1][0], r[i][0], t), Z = mix(r[i - 1][1], r[i][1], t), h = hexAt(X, Z), y = mine(h) || (hexes === T.hexes && !inside(h)) ? groundAt(X, Z) : 0; if (y > .2 && every.every(s => Math.hypot(X - s.x, Z - s.z) > s.rad * 1.02)) put('dot', X, y + .5, Z, 3.4, 1.8, 3.4, 0, RED); }
for (const k in kinds) (kinds as unknown as Things)[k] = new Float32Array(kinds[k]);
return kinds as unknown as Things;
};
