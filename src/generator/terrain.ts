// Builds one sheet of land: await buildTerrain(sheet, W, onStep) -> heights, colours and lookups.
// With rings = { at: [q, r], part }, the land is finished outward from that hex, and part(ground, hexes, rect) is called for
// each round as soon as its ground is final. Without, all of it is done in one go; a sheet that must match neighbours needs that.
// Units are the SVG's own: one hex is 86.6 wide = 6 miles. Each sheet is a 2000-unit square that overlaps its neighbours,
// and copies their ground along the join, so no seam shows. Runs in a worker or in the page.
import { REALMS, STYLES } from './world';
import { rimAt } from './pack';
import type { Ground, Hex, Numbers, OldSheet, Plan, Rect, Rim, Site, Spot, Tell, Town, World } from './types';
import { HW, COLS, ROWS, key, rng, hash, clamp, mix, step, noiseField, curve } from './hex';

/** The colours the ground of one kind of country is painted in. line: how high its snow begins. vein: molten rock in its cracks. */
type Palette = Record<'sand' | 'sandHi' | 'sandLo' | 'green' | 'green2' | 'wood' | 'leaf' | 'bog' | 'bog2' | 'pool' | 'dead' | 'rock' | 'rock2' | 'rock3' | 'snow' | 'shore' | 'bed' | 'bed2' | 'road' | 'mud' | 'town', number[]> & { line: number; vein?: number[] };

// Distance from every cell to the nearest set cell (Felzenszwalb and Huttenlocher), in cells.
function distances(mask: Uint8Array, N: number) {
  const INF = 1e9, f = new Float32Array(N * N), v = new Int32Array(N), z = new Float32Array(N + 1), t = new Float32Array(N);
  for (let i = 0; i < N * N; i++) f[i] = mask[i] ? 0 : INF;
  const line = (o: number, s: number) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 0; q < N; q++) t[q] = f[o + q * s];
    for (let q = 1; q < N; q++) {
      let c: number; do { const p = v[k]; c = (t[q] + q * q - t[p] - p * p) / (2 * (q - p)); } while (c <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = c; z[k + 1] = INF;
    }
    for (let q = 0, j = 0; q < N; q++) { while (z[j + 1] < q) j++; f[o + q * s] = (q - v[j]) ** 2 + t[v[j]]; }
  };
  for (let x = 0; x < N; x++) line(x, N);
  for (let y = 0; y < N; y++) line(y * N, 1);
  for (let i = 0; i < N * N; i++) f[i] = Math.sqrt(f[i]);
  return f;
}

export async function buildTerrain(sheet: Plan, W: World, onStep: Tell, rings?: { at: Spot; part(t: Ground, hexes: Plan['hexes'], rect: Rect): unknown }): Promise<Ground> {
  const { apart, hexCentre, hexAt } = W.hex, south = W.hex.fromMap(0, 1); // the drawings on a map stand upright, whichever way its hexes do
  const N = 1025, HALF = 1000, CELL = 2 * HALF / (N - 1), NN = N * N;
  const ox = sheet.sx * COLS * HW, oz = sheet.sy * ROWS * 75, noise = W.noise ||= noiseField(W.seed);
  const gx = (x: number): number => (x - ox + HALF) / CELL, gz = (z: number): number => (z - oz + HALF) / CELL, wx0 = ox - HALF, wz0 = oz - HALF;
  const around = W.sheets.filter(s => Math.abs(s.sx - sheet.sx) < 2 && Math.abs(s.sy - sheet.sy) < 2);
  const near2 = (x: number, z: number, m: number) => Math.abs(x - ox) < HALF + m && Math.abs(z - oz) < HALF + m;
  const pause = (t: string, f: number) => (onStep(t, f), new Promise<void>(r => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); r(); }; port2.postMessage(0); })); // a turn for the page, or for the worker's own post

  await pause('Tracing the coastline', .05);
  const raster = (rings: number[][]) => {
    const full = new Uint8Array(NN), m = new Uint8Array(NN);
    for (let y = 0; y < N; y++) { // even-odd scanline fill
      const Z = y * CELL + wz0 + 1e-4, cut: number[] = [];
      for (const p of rings) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > Z) !== (p[j + 1] > Z)) cut.push(gx(p[i] + (Z - p[i + 1]) / (p[j + 1] - p[i + 1]) * (p[j] - p[i])));
      cut.sort((a, b) => a - b); for (let i = 0; i + 1 < cut.length; i += 2) for (let x = Math.max(0, Math.ceil(cut[i])); x <= Math.min(N - 1, cut[i + 1]); x++) full[y * N + x] = 1;
    }
    // The export's outline stops at the paper's edge; carry the edge outward so no false shore appears there.
    const lim = (i: number, m: number) => Math.round((clamp(i * CELL - HALF, -m, m) + HALF) / CELL);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) m[y * N + x] = full[lim(y, 950) * N + lim(x, 922)];
    return m;
  };
  // How sandy the ground is, blended between neighbouring hexes as the drawn map does.
  const M = 257, sand = new Float32Array(M * M), dead = new Float32Array(M * M), wt = new Float32Array(M * M), wet = new Float32Array(M * M), tree = new Float32Array(M * M), leaf = new Float32Array(M * M), bog = new Float32Array(M * M), wa = new Float32Array(M * M);
  const about = [...sheet.hexes, ...around.flatMap(s => s.hexes)].filter(h => near2(...hexCentre(h.q, h.r), 130));
  for (const h of about) {
    const [cx, cy] = hexCentre(h.q, h.r), mc = 2000 / (M - 1);
    const s = h.t === 'desert' ? 1 : 0, dd = h.t === 'forest-dead' ? 1 : 0, dry = h.t === 'water' ? 0 : 1, tr = h.t === 'forest-dark' || h.t === 'forest-light' ? 1 : 0;
    for (let y = Math.max(0, Math.ceil((cy - 130 - wz0) / mc)); y <= Math.min(M - 1, (cy + 130 - wz0) / mc); y++)
      for (let x = Math.max(0, Math.ceil((cx - 130 - wx0) / mc)); x <= Math.min(M - 1, (cx + 130 - wx0) / mc); x++) {
        const w = Math.exp(-((x * mc + wx0 - cx) ** 2 + (y * mc + wz0 - cy) ** 2) / 2200), i = y * M + x;
        wa[i] += w; if (!dry) { wet[i] += w; continue; } sand[i] += w * s; if (h.t === 'swamp') bog[i] += w; dead[i] += w * dd; tree[i] += w * tr; if (h.leaf) leaf[i] += w * tr; wt[i] += w;
      }
  }
  for (let i = 0; i < M * M; i++) leaf[i] /= tree[i] || 1;
  for (let i = 0; i < M * M; i++) { tree[i] /= wa[i] || 1; wet[i] /= wa[i] || 1; }
  for (let i = 0; i < M * M; i++) if (wt[i] > 1e-6) { sand[i] /= wt[i]; dead[i] /= wt[i]; bog[i] /= wt[i]; } else sand[i] = 1;
  const sampler = (A: Float32Array, n: number) => (x: number, z: number) => {
    const u = clamp((x - wx0) / (2 * HALF) * (n - 1), 0, n - 1.001), v = clamp((z - wz0) / (2 * HALF) * (n - 1), 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
    return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + n] * (1 - a) + A[k + n + 1] * a) * b;
  };
  const sandAt = sampler(sand, M), deadAt = sampler(dead, M), wetAt = sampler(wet, M), treeAt = sampler(tree, M), leafAt = sampler(leaf, M), bogAt = sampler(bog, M);
  // How far a spot lies inside a marsh pool: above 0 is open water.
  const poolAt = (x: number, z: number, b: number) => b < .45 ? -1 : noise.fbm(x / 26 + 11, z / 17 + 5, 3) - .34 + (b - .85) * .25;

  // Along a join, take the neighbour's ground exactly, then let the difference die away over the next stretch.
  const border: number[] = []; if (around.length) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.min(x, y, N - 1 - x, N - 1 - y) * CELL < 230) border.push(y * N + x);
  const seam = (name: 'H' | 'sdf' | 'col', A: Float32Array | Uint8ClampedArray, n = 1, cap = 0, fall = 125) => {
    if (!around.length) return; const old = A.slice(), E = HALF - 3, fit = (v: number): number => cap ? clamp(v, -cap, cap) : v;
    const at = (B: Numbers | Rim, x: number, z: number, c: number) => { const u = clamp(x / CELL, 0, N - 1.001), v = clamp(z / CELL, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j; let k = (j * N + i) * n, d = N * n; if (B.rim === true) [B, k, d] = rimAt(B, i, j, N, n); k += c; return (B[k] * (1 - a) + B[k + n] * a) * (1 - b) + (B[k + d] * (1 - a) + B[k + d + n] * a) * b; };
    for (const k of border) {
      const X = k % N * CELL + wx0, Z = (k / N | 0) * CELL + wz0; let ws = 0, best = 1e9, sum = [0, 0, 0, 0], exact: OldSheet | null = null;
      for (const s of around) {
        const px = clamp(X, s.ox - E, s.ox + E), pz = clamp(Z, s.oz - E, s.oz + E), d = Math.hypot(px - X, pz - Z); if (d >= fall) continue;
        if (d === 0) { exact = s; break; }
        const w = 1 / (d * d + .01); ws += w; best = Math.min(best, d); for (let c = 0; c < n; c++) sum[c] += w * (fit(at(s[name], px - s.ox + HALF, pz - s.oz + HALF, c)) - fit(at(old, px - wx0, pz - wz0, c)));
      }
      if (exact) for (let c = 0; c < n; c++) A[k * n + c] = at(exact[name], X - exact.ox + HALF, Z - exact.oz + HALF, c);
      else if (ws) for (let c = 0; c < n; c++) A[k * n + c] = fit(old[k * n + c]) + sum[c] / ws * step(fall, 0, best);
    }
  };
  let land: Uint8Array, wood: Uint8Array; // wood: 1 under pines, 2 under leafy trees
  if (sheet.base) { land = raster(sheet.coast); wood = raster(sheet.forest); if (sheet.leafy.length) { const l = raster(sheet.leafy); for (let i = 0; i < NN; i++) if (l[i] && !wood[i]) wood[i] = 2; } }
  else {
    const shore = new Float32Array(NN), homes = sheet.hexes.filter(h => h.town || h.danger).map(h => hexCentre(h.q, h.r)); wood = new Uint8Array(NN);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = x * CELL + wx0, Z = y * CELL + wz0, k = y * N + x;
      shore[k] = (.5 - wetAt(X, Z)) * 105 + noise.fbm(X / 64 + 7, Z / 64, 3) * 30 + noise.n(X / 150, Z / 150 + 3) * 9;
      const t = treeAt(X, Z); if (t > .2 && t + noise.fbm(X / 46, Z / 46 + 20, 3) * .42 > .5) { const l = leafAt(X, Z); wood[k] = l > .02 && l + noise.n(X / 40 + 60, Z / 40) * .3 > .5 ? 2 : 1; }
    }
    for (const [cx, cz] of homes) for (let y = Math.max(0, Math.ceil(gz(cz - 48))); y <= Math.min(N - 1, gz(cz + 48)); y++) for (let x = Math.max(0, Math.ceil(gx(cx - 48))); x <= Math.min(N - 1, gx(cx + 48)); x++) { const d = Math.hypot(x * CELL + wx0 - cx, y * CELL + wz0 - cz); if (d < 34 + noise.n(x / 9, y / 9) * 9) wood[y * N + x] = 0; if (d < 42) shore[y * N + x] = Math.max(shore[y * N + x], (30 - d) * .9); }
    seam('sdf', shore, 1, 50);
    for (const h of sheet.hexes) if (h.t !== 'water') { // a lone cape or islet still stands clear of the sea at its middle
      const [cx, cz] = hexCentre(h.q, h.r), i = Math.round(gx(cx)), j = Math.round(gz(cz)); if (shore[j * N + i] > 8) continue;
      for (let y = j - 18; y <= j + 18; y++) for (let x = i - 18; x <= i + 18; x++) { const d = Math.hypot(x - i, y - j) * CELL, k = y * N + x; if (d < 34) shore[k] = Math.max(shore[k], 26 + noise.n(x / 9, y / 9) * 9 - d); }
    }
    land = new Uint8Array(NN); for (let i = 0; i < NN; i++) land[i] = shore[i] > 0 ? 1 : 0;
  }
  const sea = land.map(v => 1 - v);
  const dSea = distances(sea, N), dLand = distances(land, N), sdf = new Float32Array(NN);
  for (let i = 0; i < NN; i++) sdf[i] = clamp((land[i] ? dSea[i] : -dLand[i]) * CELL, -3000, 3000); // a sheet may be all sea
  for (let n = 0; n < 3; n++) {        // round off the pixel steps, or the shore comes out as a staircase
    const s = sdf.slice(); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const k = y * N + x; if (Math.abs(s[k]) < 14) sdf[k] = (s[k] * 4 + (s[k - 1] + s[k + 1] + s[k - N] + s[k + N]) * 2 + s[k - N - 1] + s[k - N + 1] + s[k + N - 1] + s[k + N + 1]) / 16; }
  }
  seam('sdf', sdf, 1, 0, 55); // the shore already agrees; only the depths still differ
  const sdAt = sampler(sdf, N);
  // How deep in the wood a cell lies, in cells; the colour only fades over the first two and a half.
  const NEAR: number[][] = []; for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) if (x || y) NEAR.push([y * N + x, Math.hypot(x, y)]); NEAR.sort((a, b) => a[1] - b[1]);
  const woodIn = (k: number): number => { if (k < 2 * N + 2 || k >= NN - 2 * N - 2) return 3; for (const [o, d] of NEAR) if (!wood[k + o]) return d; return 3; };

  await pause('Raising the ranges', .2);
  /* Every step below works on one patch of cells at a time, [x0, y0, x1, y1] inclusive, so the ground can be finished from
     the party outward. step() remembers what it has done, and hands on only the cells that are new. */
  const WHOLE: Rect = [0, 0, N - 1, N - 1], wider = (r: number[], m: number): Rect => [Math.max(0, r[0] - m), Math.max(0, r[1] - m), Math.min(N - 1, r[2] + m), Math.min(N - 1, r[3] + m)];
  const both = (a: Rect, b: Rect): Rect => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], meets = (a: number[], b: number[]) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
  const stage = (fn: (r: Rect) => void) => { let d: Rect | null = null; return (r: Rect) => {
    if (!d) { d = r; fn(r); return; } const u = both(d, r), [a, b, c, e] = d; d = u;
    for (const p of [[u[0], u[1], u[2], b - 1], [u[0], e + 1, u[2], u[3]], [u[0], b, a - 1, e], [c + 1, b, u[2], e]] as Rect[]) if (p[0] <= p[2] && p[1] <= p[3]) fn(p);
  }; };

  // Every mountain drawn on the map lifts the ground where it stands, as high as it was drawn.
  const mount = new Float32Array(NN), dune = new Float32Array(NN);
  const peaks = [...sheet.peaks, ...around.flatMap(s => s.peaks)].filter(p => near2(p[0], p[1], 190)).map(([tx, ty, w, h, cr]) => ({ tx: tx - south[0] * Math.min(26, h * .18), cr, rad: Math.max(w * .56, h * .62, 20), H: 6 + h * .56, cy: ty - south[1] * Math.min(26, h * .18), spin: hash(tx, ty) * 6.28, core: 0 }));
  for (const p of peaks) p.core = p.H > 7 ? p.rad * 1.4 * (1 - Math.pow(7 / p.H, .74)) : -1e9; // how far out it stands high enough to catch rain
  const lift = (p: (typeof peaks)[number], X: number, Z: number, m: number) => {
    const dx = X - p.tx, dy = Z - p.cy, a = Math.atan2(dy, dx) + p.spin, d = Math.hypot(dx, dy) / (p.rad * (1 + .16 * Math.sin(a * 3) + .1 * Math.sin(a * 5 + p.spin)));
    if (d >= 1.1) return m; const v = p.H * (p.cr && d < .3 ? .66 - .3 * step(.26, .06, d) : Math.pow(clamp(1 - d / 1.1), 1.35)), // the burning lands have craters
      hi = Math.max(m, v), lo = Math.min(m, v); return hi + lo * .12 * (lo / (hi + .01));
  };
  const heaps: number[][] = []; for (const s of [sheet, ...around]) for (let i = 0; i < s.dunes.length; i += 3) if (near2(s.dunes[i], s.dunes[i + 1], 60)) heaps.push([s.dunes[i], s.dunes[i + 1], s.dunes[i + 2] * .62]);
  // A crescent: long slope to windward, a steep slip face in its lee.
  const heap = ([cx, cy, w]: number[], X: number, Z: number) => { const dx = (X - cx) / w, dy = (Z - cy) / w + dx * dx * .55 - .1; return (3 + w * .11) * (dy < 0 ? step(-.62, 0, dy) : step(.2, 0, dy)) * step(1, .25, Math.abs(dx)); };
  // The lie of the land before any weather, at a spot d from the shore.
  /* Kinds of country: their shares are worked out on the coarse grid and blended between its points. Drawn maps lie wholly in their own country. */
  const PLAIN: [string, number][] = [['home', 1]], shares = sheet.base ? null : Array.from({ length: M * M }, (_, i) => W.countryAt(i % M * (2000 / (M - 1)) + wx0, (i / M | 0) * (2000 / (M - 1)) + wz0));
  const kinds = shares?.map(l => l.map(p => p[0]).join()), countryAt = (X: number, Z: number): [string, number][] => {
    if (!shares) return PLAIN; const u = clamp((X - wx0) / 2000 * (M - 1), 0, M - 1.001), v = clamp((Z - wz0) / 2000 * (M - 1), 0, M - 1.001), i = u | 0, j = v | 0, k = j * M + i, a = u - i, b = v - j, A = shares[k];
    if (kinds[k] !== kinds[k + 1] || kinds[k] !== kinds[k + M] || kinds[k] !== kinds[k + M + 1]) { // the kinds change inside this square
      const o: [string, number][] = []; for (const [n, f] of [[k, (1 - a) * (1 - b)], [k + 1, a * (1 - b)], [k + M, (1 - a) * b], [k + M + 1, a * b]]) if (f > 0) for (const p of shares[n]) { const e = o.find(e => e[0] === p[0]); if (e) e[1] += p[1] * f; else o.push([p[0], p[1] * f]); } return o;
    }
    if (A.length === 1) return A;
    return A.map((p, n) => [p[0], (A[n][1] * (1 - a) + shares[k + 1][n][1] * a) * (1 - b) + (shares[k + M][n][1] * (1 - a) + shares[k + M + 1][n][1] * a) * b]);
  };
  const mesa = shares && shares.some(l => l.some(p => REALMS[p[0]]?.mesa)) ? sampler(Float32Array.from(shares, l => l.reduce((s, p) => s + (REALMS[p[0]]?.mesa ? p[1] : 0), 0)), M) : null;
  const rough = (X: number, Z: number, d: number, m: number, du: number) => {
    if (d <= 0) return -40 * (1 - Math.exp(d / 85)) - 3 * noise.fbm(X / 60, Z / 60, 3) * step(0, -30, d);
    const cliff = step(-.05, .35, noise.fbm(X / 170 + 40, Z / 170, 2)), s = sandAt(X, Z);
    let h = 1 + mix(5, 11, cliff) * (1 - Math.exp(-d / mix(26, 5, cliff))) + 9 * step(20, 330, d);
    h += (noise.fbm(X / 210, Z / 210, 4) * 15 + 2) * step(0, 90, d);
    if (s > 0 && d > 8) {
      const swell = noise.n(X / 300 + 9, Z / 300) * 1.6, along = (X * .28 + Z * .96) / 21 + swell + noise.n(X / 70, Z / 70) * .7, rip = along - Math.floor(along);
      h += s * step(8, 70, d) * ((rip < .72 ? rip / .72 : (1 - rip) / .28) * 2.6 * clamp(.55 + noise.n(X / 120 + 5, Z / 120)) + du);
    }
    const bg = bogAt(X, Z); if (bg > .02) h = mix(h, 2.1 + noise.fbm(X / 30, Z / 30, 2) * 1.5 - step(-.06, .05, poolAt(X, Z, bg)) * .9, step(.1, .75, bg) * .93); // marsh lies low and level
    if (m > .2) {
      const wx = X + noise.n(X / 38, Z / 38) * 9, wz = Z + noise.n(X / 38 + 50, Z / 38) * 9;
      h += m * (.5 + .72 * noise.ridge(wx / 66, wz / 66, 5)) * step(0, 45, d);
    }
    if (mesa) { const s = mesa(X, Z); if (s > .02) { const B = 11, f = h / B + noise.n(X / 90, Z / 90) * .3, i = Math.floor(f); h = mix(h, (i + step(.5, .92, f - i)) * B + 1, s * step(9, 20, h)); } } // canyon country steps up in ledges
    return Math.min(Math.max(.7, h), d * .95 + .05);
  };
  const raw = new Float32Array(NN), H = new Float32Array(NN); // raw is what the rain works on; H is the finished ground
  const TILE = 32, raised = new Set<number>(), raise = (r: Rect) => { for (let j = r[1] >> 5; j <= r[3] >> 5; j++) for (let i = r[0] >> 5; i <= r[2] >> 5; i++) if (!raised.has(j * 99 + i)) { raised.add(j * 99 + i); lay(i * TILE, j * TILE, Math.min(N, i * TILE + TILE) - 1, Math.min(N, j * TILE + TILE) - 1); } };
  const lay = (x0: number, y0: number, x1: number, y1: number) => {
    const patch = (cx: number, cy: number, r: number, fn: (k: number, X: number, Z: number) => void) => { for (let y = Math.max(y0, Math.floor(gz(cy - r))); y <= Math.min(y1, Math.ceil(gz(cy + r))); y++) for (let x = Math.max(x0, Math.floor(gx(cx - r))); x <= Math.min(x1, Math.ceil(gx(cx + r))); x++) fn(y * N + x, x * CELL + wx0, y * CELL + wz0); };
    for (const p of peaks) if (Math.abs(gx(p.tx) - x0) < p.rad + 40 && Math.abs(gz(p.cy) - y0) < p.rad + 40) patch(p.tx, p.cy, p.rad * 1.3, (k, X, Z) => { mount[k] = lift(p, X, Z, mount[k]); });
    for (const p of heaps) patch(p[0], p[1], p[2], (k, X, Z) => { const v = heap(p, X, Z); if (v > dune[k]) dune[k] = v; });
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * N + x; raw[k] = rough(x * CELL + wx0, y * CELL + wz0, sdf[k], mount[k], dune[k]); }
  };

  /* Rain falls on the heights, block by block. A drop runs 42 cells at most, so two blocks of one kind never touch each
     other's ground, and each block waits for the neighbours of a lower kind: whichever patch is wanted first, the drops
     fall in the same order and the land comes out the same. REACH beyond a patch, no drop can touch it. */
  const REACH = 48, WET = .89, dropSeed = W.seed ^ 0x5bd1e995 ^ Math.imul(sheet.sx, 7368787) ^ Math.imul(sheet.sy, 991651);
  const BLOCK = 96, rained = new Set<number>(), kind = (i: number, j: number) => (i & 1) + 2 * (j & 1);
  function rainOn(i: number, j: number) {
    if (i < 0 || j < 0 || i * BLOCK >= N || j * BLOCK >= N || rained.has(j * 99 + i)) return; rained.add(j * 99 + i);
    const x0 = i * BLOCK, y0 = j * BLOCK, x1 = Math.min(N, x0 + BLOCK) - 1, y1 = Math.min(N, y0 + BLOCK) - 1;
    const high = peaks.some(p => Math.abs((x0 + x1) / 2 * CELL + wx0 - p.tx) < BLOCK / 2 * CELL + p.core && Math.abs((y0 + y1) / 2 * CELL + wz0 - p.cy) < BLOCK / 2 * CELL + p.core);
    if (!high) return;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (kind(i + a, j + b) < kind(i, j)) rainOn(i + a, j + b);
    raise(wider([x0, y0, x1, y1], REACH));
    const H = raw; for (let turn = 0; turn < 7; turn++) for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const s = cy * N + cx; if (mount[s] <= 7 || (cx * 3 + cy * 5) % 7 !== turn) continue;
      const R = rng(dropSeed ^ Math.imul(s + 1, 0x9E3779B1)); if (R() > WET) continue;
      let px = cx + R(), py = cy + R(), dx = 0, dy = 0, vel = 1, wat = 1, sed = 0;
      for (let t = 0; t < 42; t++) {
        const i = px | 0, j = py | 0; if (i < 2 || j < 2 || i > N - 4 || j > N - 4) break;
        const u = px - i, v = py - j, k = j * N + i, a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1];
        const g1 = (b - a) * (1 - v) + (d - c) * v, g2 = (c - a) * (1 - u) + (d - b) * u, h0 = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
        dx = dx * .1 - g1 * .9; dy = dy * .1 - g2 * .9; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
        px += dx; py += dy; const i2 = px | 0, j2 = py | 0; if (i2 < 1 || j2 < 1 || i2 > N - 3 || j2 > N - 3) break;
        const u2 = px - i2, v2 = py - j2, k2 = j2 * N + i2, h1 = (H[k2] * (1 - u2) + H[k2 + 1] * u2) * (1 - v2) + (H[k2 + N] * (1 - u2) + H[k2 + N + 1] * u2) * v2;
        if (sdf[k2] < 4) break;
        const fall = h1 - h0, cap = Math.max(-fall, .02) * vel * wat * 3.2;
        let q: number;
        if (sed > cap || fall > 0) { q = fall > 0 ? Math.min(fall, sed) : (sed - cap) * .3; sed -= q; }
        else {
          q = Math.min((cap - sed) * .28, -fall); sed += q; const w = q / 12;
          H[k - 1] -= w; H[k + 2] -= w; H[k - N] -= w; H[k + 2 * N] -= w; H[k + N - 1] -= w; H[k + N + 2] -= w; q *= -.5;
        }
        H[k] += q * (1 - u) * (1 - v); H[k + 1] += q * u * (1 - v); H[k + N] += q * (1 - u) * v; H[k + N + 1] += q * u * v;
        vel = Math.sqrt(Math.max(.01, vel * vel - fall * .9)); wat *= .97;
      }
    }
  }
  const rain = (r: Rect) => { for (let j = r[1] / BLOCK | 0; j <= r[3] / BLOCK; j++) for (let i = r[0] / BLOCK | 0; i <= r[2] / BLOCK; i++) rainOn(i, j); };
  // One light smoothing pass takes the single-cell pits out without softening the ridges.
  const smooth = stage(([x0, y0, x1, y1]) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * N + x; H[k] = mount[k] > .2 && x && y && x < N - 1 && y < N - 1 ? raw[k] * .6 + (raw[k - 1] + raw[k + 1] + raw[k - N] + raw[k + N]) * .1 : raw[k]; } });

  const hAt = sampler(H, N);
  const nd = new Float32Array(NN).fill(1e9), ns = new Float32Array(NN);
  const near = (pts: number[][], reach: number, fn: (k: number, d: number, s: number) => void, r = WHOLE) => { // visits each cell of a patch within reach of a polyline once, with its nearest point
    const list: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1;
      const x0 = Math.max(r[0], Math.ceil(gx(Math.min(a[0], b[0]) - reach))), x1 = Math.min(r[2], gx(Math.max(a[0], b[0]) + reach)), y0 = Math.max(r[1], Math.ceil(gz(Math.min(a[1], b[1]) - reach))), y1 = Math.min(r[3], gz(Math.max(a[1], b[1]) + reach));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x * CELL + wx0, Z = y * CELL + wz0, t = clamp(((X - a[0]) * ex + (Z - a[1]) * ey) / L2), d = Math.hypot(X - a[0] - ex * t, Z - a[1] - ey * t), k = y * N + x;
        if (d <= reach && d < nd[k]) { if (nd[k] === 1e9) list.push(k); nd[k] = d; ns[k] = i - 1 + t; }
      }
    }
    for (const k of list) { fn(k, nd[k], ns[k]); nd[k] = 1e9; }
  };
  const flows = sheet.rivers.map(f => { let p = f.pts.map(q => q.slice()); if (f.clip) { const dry = f.lake ? p.findIndex(q => sdAt(q[0], q[1]) > 2) : 0, e = p.findIndex((q, i) => i >= dry && sdAt(q[0], q[1]) < -5); if (e > 2) p = p.slice(0, e + 1); } return { ...f, p }; }), rivers = flows.map(f => f.p);
  // A river's level must be known from spring to mouth before any of its valley is cut, so it is read off the rough ground.
  const lie = (X: number, Z: number) => { let m = 0, du = 0; for (const p of peaks) if (Math.abs(X - p.tx) < p.rad * 1.4 && Math.abs(Z - p.cy) < p.rad * 1.4) m = lift(p, X, Z, m); for (const p of heaps) if (Math.abs(X - p[0]) < p[2] && Math.abs(Z - p[1]) < p[2]) du = Math.max(du, heap(p, X, Z)); return rough(X, Z, sdAt(X, Z), m, du); };
  for (const f of flows) {
    const p = f.p;            // a river only ever runs downhill
    let lev = p.map(([x, z]) => { let m = 1e9; for (let a = 0; a < 6.2; a += 1.05) m = Math.min(m, lie(x + Math.cos(a) * 9, z + Math.sin(a) * 9)); return Math.max(.5, m - 1.5); });
    for (let i = 1; i < lev.length; i++) lev[i] = Math.min(lev[i], lev[i - 1]);
    for (let n = 0; n < 30; n++) lev = lev.map((v, i) => i && i < lev.length - 1 ? (lev[i - 1] + v * 2 + lev[i + 1]) / 4 : v);
    if (f.start) { lev = lev.map(v => Math.min(v, f.start)); lev[0] = f.start; for (let i = 1; i < lev.length; i++) lev[i] = Math.max(lev[i], lev[i - 1] - .35); }
    if (f.end !== undefined) lev = lev.map((v, i) => clamp(v, f.end, f.end + (lev.length - 1 - i) * .35)); // the next sheet carries it on from there
    if (f.join) { const e = p[p.length - 1]; let m = 12, end = lev[lev.length - 1]; for (const o of flows) { if (o === f) break; for (const q of o.p) { const d = Math.hypot(q[0] - e[0], q[1] - e[1]); if (d < m) { m = d; end = q[3]; } } } lev = lev.map(v => Math.max(v, end)); lev[lev.length - 1] = end; }
    p.forEach((q, i) => { q[3] = lev[i]; q[2] = Math.max(2, q[2]) * 1.15; });
  }
  const riverD = new Float32Array(NN).fill(99);
  const carve = stage(r => { for (const p of rivers) near(p, 125, (k, d, s) => {
    const i = Math.min(p.length - 2, s | 0), t = s - i, w = Math.max(mix(p[i][2], p[i + 1][2], t) * .5, CELL * 1.6), L = mix(p[i][3], p[i + 1][3], t);
    const bed = riverD[k] < 1.5; riverD[k] = Math.min(riverD[k], d - w); // bed: another river already runs here, so no bank across it
    if (sdf[k] <= 0) return;
    const o = d - w, e = o < 0 ? L - 1.6 * (1 - (d / w) ** 2) - .5 : L + .7 + o * .14 + (o / 11.5) ** 2;
    H[k] = o < 0 ? Math.min(H[k], e) : o < 7 && !bed ? clamp(H[k], L + .6, e) : Math.min(H[k], e);
  }, r); });

  const sites = sheet.hexes.filter(h => h.town || h.danger).map(h => {
    const [cx, cz] = hexCentre(h.q, h.r), info: Partial<Town> = h.town || h.danger, kind: Site['kind'] = h.danger ? 'danger' : info.type;
    const rad = { city: 31, town: 22, village: 17, danger: 15 }[kind];
    const ic = sheet.icons.filter(i => Math.hypot(i[0] - cx, i[1] - cz) < 60).sort((a, b) => b[3] - a[3])[0];
    let x = cx, z = cz; if (ic) { x = mix(ic[0], cx, .4) - south[0] * 4; z = mix(ic[1], cz, .4) - south[1] * 4; }
    for (let i = 0; i < 60 && sdAt(x, z) < rad + 5; i++) { const e = 3, a = sdAt(x + e, z) - sdAt(x - e, z), b = sdAt(x, z + e) - sdAt(x, z - e), l = Math.hypot(a, b) || 1; x += a / l * 1.5; z += b / l * 1.5; }
    return { q: h.q, r: h.r, x, y: 0, z, rad, kind, walled: !!info.walled, info, name: info.name };
  });
  const plot = (s: Site) => wider([gx(s.x - s.rad * 2.3), gz(s.z - s.rad * 2.3), gx(s.x + s.rad * 2.3), gz(s.z + s.rad * 2.3)].map(Math.round), 1);
  function found(site: Site) { // level the ground a settlement stands on
    const { x, z, rad } = site; let s = 0, n = 0; for (let a = 0; a < 6.2; a += .4) for (const q of [.3, .7, 1]) { s += hAt(x + Math.cos(a) * rad * q, z + Math.sin(a) * rad * q); n++; }
    const y = site.y = Math.max(2.5, s / n), [x0, y0, x1, y1] = plot(site);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const k = j * N + i, d = Math.hypot(i * CELL + wx0 - x, j * CELL + wz0 - z); if (sdf[k] <= 0) continue;
      H[k] = mix(y, H[k], Math.max(step(rad * 1.12, rad * 2.2, d), step(9, 2, riverD[k]))); // a river beside a town keeps its bed
    }
  }
  // Final ground for a patch, and for the whole of any settlement that reaches into it.
  const waiting = new Set(sites);
  async function ground(r: Rect, f?: (share: number) => number) {
    const mine: Site[] = []; for (let more = true; more;) { more = false; for (const s of waiting) if (meets(plot(s), r)) { waiting.delete(s); mine.push(s); r = both(r, plot(s)); more = true; } }
    raise(wider(r, REACH * 2)); if (!rings) await pause('Letting it rain', f(.3)); rain(wider(r, REACH)); if (!rings) await pause('Cutting the rivers', f(.6)); smooth(r); cleave(r); carve(r); mine.forEach(found);
  }

  const roadD = new Float32Array(NN).fill(99);
  const homes = new Map([...sites, ...W.sheets.flatMap(s => s.sites)].map(p => [key(p.q, p.r), p])), old = W.sheets.flatMap(s => s.roads.flat());
  const roads = sheet.roadDots || sheet.roadPaths.map(path => curve(path.map(([q, r], i) => {
    const h = homes.get(key(q, r)); if (h) return [h.x, h.z];
    const [x, z] = hexCentre(q, r); if (!i || i === path.length - 1) { let b: number[] | null = null, m = 45; for (const o of old) { const d = Math.hypot(o[0] - x, o[1] - z); if (d < m) { m = d; b = o; } } if (b) return b; }
    const X = x + (hash(q, r, 61) - .5) * 26, Z = z + (hash(q, r, 62) - .5) * 26; return Math.abs(X - ox) < HALF && Math.abs(Z - oz) < HALF && sdAt(X, Z) < 6 ? [x, z] : [X, Z];
  }), 10));
  for (const p of roads) near(p, 9, (k, d) => { roadD[k] = Math.min(roadD[k], d); });
  /* Canyons are cut once the roads are known, for where a road crosses one its walls have broken down into a way through.
     The country rises gently toward a canyon, or there would be too little height to cut into; the walls go down in ledges. */
  const gorge = new Float32Array(NN), RISE = 17, DEEP = 42; // gorge: 0 on the plateau, rising down the walls to 1 on the floor
  const clefts = (sheet.canyons || []).map(({ pts }) => {
    const ease = pts.map(([x, z]) => { let m = 99; for (const r of roads) for (const q of r) if (Math.abs(q[0] - x) < m && Math.abs(q[1] - z) < m) m = Math.min(m, Math.hypot(q[0] - x, q[1] - z)); return step(8, 48, m); });
    let top = pts.map(([x, z]) => lie(x, z)); for (let n = 0; n < 20; n++) top = top.map((v, i) => i && i < top.length - 1 ? (top[i - 1] + v * 2 + top[i + 1]) / 4 : v);
    return { pts, ease, floor: pts.map((p, i) => Math.max(1.6, top[i] + RISE - p[2] * DEEP * mix(.4, 1, ease[i]))) };
  });
  const along = (A: number[], s: number) => { const i = Math.min(A.length - 2, s | 0); return mix(A[i], A[i + 1], s - i); };
  const cleave = stage(r => {
    if (!clefts.length) return; const swell = new Map<number, number>();
    for (const c of clefts) near(c.pts, 105, (k, d) => { const v = RISE * step(105, 16, d) * step(15, 80, sdf[k]); if (v > (swell.get(k) || 0)) swell.set(k, v); }, r);
    for (const [k, v] of swell) H[k] += v;
    for (const c of clefts) near(c.pts, 62, (k, d, s) => {
      const X = k % N * CELL + wx0, Z = (k / N | 0) * CELL + wz0, size = mix(c.pts[s | 0][2], c.pts[Math.min(c.pts.length - 1, (s | 0) + 1)][2], s % 1), e = along(c.ease, s);
      const o = d + (noise.fbm(X / 24 + 70, Z / 24, 3) * 12 + noise.n(X / 6, Z / 6 + 70) * 1.2) * size, t = clamp((o - mix(.5, 8, size)) / (mix(5, 14, size) * mix(2.2, 1, e))), f = t * 3, i = Math.floor(f);
      if (t >= 1 || sdf[k] < 12) return; const up = mix(step(0, 1, t), Math.min(1, (i + step(.3, .95, f - i)) / 3), e * .85);
      H[k] = Math.min(H[k], mix(along(c.floor, s) + noise.n(X / 13, Z / 13 + 30) * .8, H[k], up)); gorge[k] = Math.max(gorge[k], 1 - t);
    }, r);
  });
  const nrm = new Uint8Array(NN * 4), col = new Uint8ClampedArray(NN * 4);
  const hex = (s: string) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const C = Object.fromEntries(Object.entries({ sand: '#dccba4', sandHi: '#eadcba', sandLo: '#c0a679', green: '#a3a065', green2: '#85884f', wood: '#535a45', leaf: '#6f7049', bog: '#7f8158', bog2: '#666c48', pool: '#5d7683', dead: '#7d7a5a', rock: '#d3cfb6', rock2: '#938d78', rock3: '#6a6557', snow: '#f4f3ec', shore: '#b59f73', bed: '#8fa3a5', bed2: '#54687c', road: '#a5764c', mud: '#77734a', town: '#b7a27a' }).map(([k, v]) => [k, hex(v)])) as unknown as Palette;
  // Every kind of country paints with its own style's colours, laid out as the drawn maps' colours are above.
  const blend = (a: number[], b: number[], t: number) => a.map((v, i) => mix(v, b[i], t)), dim = (a: number[], t: number) => a.map(v => v * t), WHITE = [250, 251, 252], paints: Record<string, Palette> = { home: C };
  const paletteOf = (n: string) => paints[n] ||= (() => {
    const S = STYLES[n], K = REALMS[n], g = S.ground.map(hex), light = S.light.map(hex), dark = S.dark.map(hex), one = g.length < 3, sand = one ? g[0] : g[1], rock = hex(S.rock);
    const green = one ? blend(g[0], light[0], K.snow ? .04 : .38) : blend(g[0], light[0], .18), green2 = one ? blend(g[0], dark[0], K.snow ? .12 : .45) : blend(g[2], dark[0], .3), wood = blend(dark[dark.length >> 1], C.wood, .3), v = K.vein && hex(K.vein);
    return { ...C, sand, sandHi: blend(sand, WHITE, .28), sandLo: dim(sand, .84), green, green2, wood: K.snow ? blend(wood, g[0], .35) : wood, leaf: blend(light[light.length >> 1], C.leaf, .25), bog: blend(green2, C.bog, .45), bog2: blend(dark[0], C.bog2, .5), dead: blend(dim(green, .8), C.dead, .35), rock, rock2: dim(rock, .72), rock3: dim(rock, .5), snow: K.vein || K.mesa ? rock : C.snow, shore: K.snow ? blend(g[0], hex(S.water), .3) : dim(blend(sand, C.shore, .3), .92), town: blend(green, C.town, .5), line: K.snow ? 62 - 46 * K.snow : 62, vein: v };
  })();
  C.line = 62;
  const paint = stage(([x0, y0, x1, y1]) => { for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const k = y * N + x, X = x * CELL + wx0, Z = y * CELL + wz0, h = H[k];
      const gx1 = (H[k + (x < N - 1 ? 1 : 0)] - H[k - (x ? 1 : 0)]) / (2 * CELL), gz1 = (H[k + (y < N - 1 ? N : 0)] - H[k - (y ? N : 0)]) / (2 * CELL);
      const l = 1 / Math.hypot(gx1, 1, gz1), ny = l;
      nrm[k * 4] = (-gx1 * l * .5 + .5) * 255; nrm[k * 4 + 1] = (ny * .5 + .5) * 255; nrm[k * 4 + 2] = (-gz1 * l * .5 + .5) * 255; nrm[k * 4 + 3] = !wood[k] || mount[k] > 34 ? 255 : wood[k] === 2 ? 110 : 0; // where trees stand, for when they are too far off to be drawn
      const n1 = noise.fbm(X / 34, Z / 34, 3), n2 = noise.n(X / 6.5, Z / 6.5), d = sdf[k];
      const c = [0, 0, 0]; let sum: number[] | null = null, glows = 0, glow: number; const to = (T: number[], t: number) => { t = clamp(t); c[0] += (T[0] - c[0]) * t; c[1] += (T[1] - c[1]) * t; c[2] += (T[2] - c[2]) * t; };
      const lands = d > 0 ? countryAt(X, Z) : PLAIN;
      for (const [land, share] of lands) {
      const C = paletteOf(land); glow = 0;
      if (d <= 0) { to(C.bed, 1); to(C.bed2, step(-5, -70, d)); }
      else {
        to(C.green, 1); to(C.green2, .5 + n1 * 1.3);
        const s = step(.34, .66, sandAt(X, Z) + n1 * .35 + n2 * .05 - step(16, 0, riverD[k]) * .5);
        const S = [0, 1, 2].map(i => mix(C.sand[i], n1 > 0 ? C.sandHi[i] : C.sandLo[i], clamp(Math.abs(n1) * 1.3)));
        to(S, s); to(C.dead, deadAt(X, Z) * .8);
        const bg = bogAt(X, Z); if (bg > .05) { const v = step(.25, .7, bg + n1 * .3); to(C.bog, v); to(C.bog2, v * clamp(.35 + n1 * 1.4 + n2 * .3)); if (mount[k] < 1 && riverD[k] > 3 && roadD[k] > 5) { const p = poolAt(X, Z, bg); to(C.mud, step(-.1, -.02, p) * .6); to(C.pool, step(-.02, .03, p) * .95); } }
        to(wood[k] === 2 ? C.leaf : C.wood, wood[k] ? step(0, 5, woodIn(k) * CELL) * .94 : 0);
        const m = mount[k], rk = clamp(step(2.5, 11, m + n1 * 7) * .6 + step(.93, .78, ny) * .75);
        if (rk > 0 && m > .5) { const v = clamp(.5 + n1 * .9 + n2 * .22 + (ny - .75) * .9); to([0, 1, 2].map(i => v > .5 ? mix(C.rock2[i], C.rock[i], (v - .5) * 2) : mix(C.rock3[i], C.rock2[i], v * 2)), rk * step(1, 7, m)); }
        else if (ny < .86) to(C.sandLo, step(.86, .7, ny) * .7);
        if (gorge[k] > 0) { // bare rock in bands down the walls, and a dry bed of gravel at the foot
          const g = gorge[k], b = (h + n1 * 3) / 4.6, v = b - Math.floor(b), floor = step(.86, 1, g);
          to(v < .3 ? C.rock3 : v < .62 ? C.rock2 : C.rock, step(0, .12, g) * (1 - floor) * .9); to(C.rock3, floor * clamp(.52 + n2 * .3 + n1 * .3)); to(C.sandLo, floor * step(.05, .4, n1 + n2 * .4) * .6);
        }
        to(C.snow, step(C.line, C.line + 18, h + n1 * 22) * step(.5, .72, ny));
        to(C.shore, step(7, 1, d) * .85); to(C.mud, step(5, 0, riverD[k]) * .55);
        to(C.road, step(4.2, 1.6, roadD[k] + n2) * .7);
        for (const q of sites) { const e = Math.hypot(X - q.x, Z - q.z); if (e < q.rad * 1.35) to(C.town, step(q.rad * 1.35, q.rad * .8, e + n1 * 9) * .75); }
        if (C.vein) { // cracks of molten rock run through the burning lands
          const q = Math.abs(noise.n(X / 74 + 7, Z / 74) + .45 * noise.n(X / 23, Z / 23 + 9)), o = step(.3, .5, noise.n(X / 210 + 3, Z / 210) + .42) * step(6, 16, d) * step(4, 10, roadD[k]) * step(.55, .8, ny) * (sites.some(p => Math.hypot(X - p.x, Z - p.z) < p.rad * 1.5) ? 0 : 1);
          to(C.rock3, step(.13, .05, q) * o * .8); glow = step(.05, .018, q) * o; to(C.vein, glow);
        }
        const g = 1 + n2 * .05; c[0] *= g; c[1] *= g; c[2] *= g;
      }
      if (lands.length > 1) { sum ||= [0, 0, 0]; for (let i = 0; i < 3; i++) { sum[i] += c[i] * share; c[i] = 0; } } glows += glow * share;
      }
      if (sum) { c[0] = sum[0]; c[1] = sum[1]; c[2] = sum[2]; }
      col[k * 4] = c[0]; col[k * 4 + 1] = c[1]; col[k * 4 + 2] = c[2]; col[k * 4 + 3] = 255 - glows * 255;
    }
  } });
  const outflow = rivers.map(p => p[p.length - 1]).filter(e => hexAt(e[0], e[1]).some((v, i) => { const lo = i ? sheet.sy * ROWS : sheet.sx * COLS; return v < lo || v >= lo + (i ? ROWS : COLS); }));
  const done: Ground = { base: !!sheet.base, sx: sheet.sx, sy: sheet.sy, ox, oz, N, HALF, CELL, H, nrm, col, sdf, mount, riverD, gorge, roadD, wood, sites, rivers, roads, outflow, hexes: sheet.hexes, regions: sheet.regions, roadPaths: sheet.roadPaths, riverHexes: sheet.riverHexes, canyonHexes: sheet.canyonHexes || [], peaks: sheet.peaks, dunes: sheet.dunes, noise, heightAt: sampler(H, N), sdAt, sandAt, deadAt, bogAt, poolAt };
  if (!rings || around.length) {
    await ground(WHOLE, f => .2 + f * .75); seam('H', H); await pause('Painting the ground', .78); paint(WHOLE); seam('col', col, 4);
    if (rings) rings.part(done, sheet.hexes, WHOLE); return done;
  }
  // Rounds: the hex the party stands on with the four rings about it, 61 in all, then a ring at a time.
  const from = (h: Hex) => apart([h.q, h.r], rings.at), last = Math.max(...sheet.hexes.map(from)); let r: Rect | null = null;
  for (let n = 4, m = -1; m < last; m = n, n += n < 9 ? 1 : 2) {
    const hexes = sheet.hexes.filter(h => from(h) > m && from(h) <= n); if (!hexes.length) continue;
    for (const h of hexes) { const [x, z] = hexCentre(h.q, h.r), b = wider([gx(x - 44), gz(z - 50), gx(x + 44), gz(z + 50)].map(Math.round), 8); r = r ? both(r, b) : b; }
    if (n >= last) r = WHOLE; await ground(wider(r, 2)); paint(r); await rings.part(done, hexes, r);
  }
  return done;
};
