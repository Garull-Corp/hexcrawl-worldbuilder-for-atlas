// Lays canyons over the dry country of a sheet. Like rivers they follow hex edges, but they run from the foot of one range to
// the foot of another, throw off arms toward further mountains, and are frayed by short gullies on both sides.
// Every choice is drawn from the place itself, never from the sheet's own run of luck, so nothing else on the sheet shifts.
import { HW, OX, OY, key, hash, clamp, mix, step, curve } from './hex';
import { REALMS } from './world';
import type { Lattice } from './hex';
import type { Canyon, Hex, Spot } from './types';

interface Corner { k: string; x: number; z: number; hex: Hex[]; to: Corner[]; foot: boolean }
type Trail = { path: Corner[]; cost: number };

/** hexes: the whole sheet. rivers: their lines, which canyons keep clear of. inside: whether a hex lies off the sheet's rim. */
export function layCanyons({ hexCentre, hexAt }: Lattice, hexes: Hex[], rivers: number[][][], roads: Spot[][], inside: (q: number, r: number) => boolean): { canyons: Canyon[]; canyonHexes: string[] } {
  const land = new Map(hexes.map(h => [key(h.q, h.r), h])), mesa = (h: Hex) => !!REALMS[h.land]?.mesa, dry = (h: Hex) => h.t === 'desert' || h.t === 'plains' && mesa(h);
  const none: { canyons: Canyon[]; canyonHexes: string[] } = { canyons: [], canyonHexes: [] }, most = Math.min(3, Math.round(hexes.filter(h => dry(h) && mesa(h)).length / 50) + (hexes.filter(h => h.t === 'desert' && !mesa(h)).length > 45 ? 1 : 0)); if (!most) return none;
  const wet = rivers.flat(), clear = (x: number, z: number, m: number) => wet.every(p => Math.abs(p[0] - x) > m || Math.abs(p[1] - z) > m || Math.hypot(p[0] - x, p[1] - z) > m);

  const all = new Map<string, Corner>(), corner = (x: number, z: number) => { const k = Math.round((x - OX) / (HW / 2)) + ':' + Math.round((z - OY) / 25); let v = all.get(k); if (!v) all.set(k, v = { k, x, z, hex: [], to: [], foot: false }); return v; };
  for (const h of hexes) { const [cx, cz] = hexCentre(h.q, h.r), c = [0, 1, 2, 3, 4, 5].map(i => corner(cx + 50 * Math.cos((i - .5) * Math.PI / 3), cz + 50 * Math.sin((i - .5) * Math.PI / 3))); c.forEach((v, i) => { const w = c[(i + 1) % 6]; v.hex.push(h); if (!v.to.includes(w)) v.to.push(w); if (!w.to.includes(v)) w.to.push(v); }); }
  const open = new Set<Corner>(); // the corners a canyon may touch
  for (const v of all.values()) {
    const high = v.hex.filter(h => h.t === 'mountain').length; if (v.hex.length < 3 || high > 2 || !v.hex.every(h => (dry(h) || h.t === 'mountain') && !h.town && !h.danger && inside(h.q, h.r)) || !clear(v.x, v.z, 50)) continue;
    v.foot = high > 0; open.add(v);
  }
  const crossed = new Set(roads.flatMap(p => p.slice(1).flatMap((h, i) => [key(...h) + '|' + key(...p[i]), key(...p[i]) + '|' + key(...h)])));
  // The cheapest way from a corner to every other that can be reached over open ground; a foot is an end, never a step on the way.
  const reach = (from: Corner, goal: (v: Corner) => boolean): Trail[] => {
    const cost = new Map([[from, 0]]), prev = new Map<Corner, Corner>(), queue = [from], ends: Trail[] = [];
    while (queue.length) {
      let m = 0; for (let i = 1; i < queue.length; i++) if (cost.get(queue[i]) < cost.get(queue[m])) m = i;
      const v = queue.splice(m, 1)[0]; if (v !== from && goal(v)) { const path = [v]; while (path[0] !== from) path.unshift(prev.get(path[0])); ends.push({ path, cost: cost.get(v) }); continue; } if (v !== from && v.foot) continue;
      for (const w of v.to) { if (!open.has(w)) continue; const [a, b] = v.hex.filter(h => w.hex.includes(h)), c = cost.get(v) + .6 + hash(v.x + w.x, v.z + w.z, 91) * 1.5 + (a && b && crossed.has(key(a.q, a.r) + '|' + key(b.q, b.r)) ? 2.5 : 0) + w.hex.filter(h => h.t === 'plains').length * .8; if (c < (cost.get(w) ?? 1e9)) { if (!cost.has(w)) queue.push(w); cost.set(w, c); prev.set(w, v); } }
    }
    return ends;
  };
  const span = (p: Corner[]) => Math.hypot(p[0].x - p[p.length - 1].x, p[0].z - p[p.length - 1].z), far = (v: Corner, of: Corner[], m: number) => of.every(o => Math.hypot(o.x - v.x, o.z - v.z) > m);

  const canyons: Canyon[] = [], canyonHexes = new Set<string>(), used: Corner[] = [], spots = new Map<Corner, number[]>();
  // One line through the given corners. size: how much of a full canyon it is at each end, running to whole in between.
  const lay = (path: Corner[], first: number, last: number) => {
    const P: number[][] = []; for (const v of path) {
      const here = spots.get(v) || [v.x + (hash(v.x, v.z, 92) - .5) * 24, v.z + (hash(v.x, v.z, 93) - .5) * 24]; spots.set(v, here);
      if (P.length) { const a = P[P.length - 1], dx = here[0] - a[0], dz = here[1] - a[1], l = Math.hypot(dx, dz) || 1, b = (hash(v.x, v.z, 94) - .5) * 30; P.push([(a[0] + here[0]) / 2 - dz / l * b, (a[1] + here[1]) / 2 + dx / l * b]); } P.push(here);
    }
    const line = curve(P, 5), n = line.length - 1, ease = Math.min(26, n / 3), pts = line.map((p, i) => [p[0], p[1], mix(first, 1, step(0, ease, i)) * mix(last, 1, step(0, ease, n - i))]);
    canyons.push({ pts }); path.forEach((v, i) => { if (i) for (const h of v.hex) if (path[i - 1].hex.includes(h)) canyonHexes.add(key(h.q, h.r)); }); return pts;
  };
  // Short side gullies, each running out on the plateau.
  const fray = (pts: number[][], salt: number) => {
    for (let i = 14; i < pts.length - 14; i += 9 + Math.floor(hash(pts[i][0], pts[i][1], 95) * 9)) {
      const [x, z, size] = pts[i], a = pts[i - 2], b = pts[i + 2], side = hash(x, z, 96 + salt) < .5 ? -1 : 1, turn = Math.atan2(b[1] - a[1], b[0] - a[0]) + side * mix(.7, 1.45, hash(x, z, 97)), long = mix(34, 82, hash(x, z, 98)) * size, P = [[x, z]]; if (size < .5) continue;
      for (let j = 1; j < 4; j++) { const w = turn + (hash(x + j, z, 99) - .5) * 1.1, o = P[j - 1]; P.push([o[0] + Math.cos(w) * long / 3, o[1] + Math.sin(w) * long / 3]); }
      if (!P.every(([X, Z]) => { const h = land.get(key(...hexAt(X, Z))); return h && dry(h) && !h.town && !h.danger && inside(h.q, h.r); }) || !clear(P[3][0], P[3][1], 60)) continue;
      const line = curve(P, 5); canyons.push({ pts: line.map((p, j) => [p[0], p[1], size * .8 * (1 - j / (line.length - 1))]) });
    }
  };
  const feet = [...open].filter(v => v.foot).map(v => [hash(v.x, v.z, 90), v] as [number, Corner]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  // The longer and straighter runs over bare desert come first: the wide gaps between two ranges.
  const runs = feet.flatMap(f => reach(f, v => v.foot && Math.hypot(v.x - f.x, v.z - f.z) > 290)).filter(t => span(t.path) < 620).map(t => ({ ...t, worth: span(t.path) / 25 - t.cost * 1.1 + hash(t.path[0].x, t.path[t.path.length - 1].z, 89) * 4 })).sort((a, b) => b.worth - a.worth);
  let trunks = 0; for (const t of runs) {
    if (trunks >= most) break; if (!t.path.every(v => far(v, used, 260))) continue; trunks++;
    const mine = [...t.path]; used.push(...mine); fray(lay(t.path, .12, .12), 0);
    // Up to two arms, from other mountains down into the trunk.
    let arms = 0; for (const f of feet) {
      if (arms > 1) break; if (!far(f, mine, 80)) continue; const inner = new Set(t.path.slice(2, -2)), arm = reach(f, v => inner.has(v))[0];
      if (!arm || arm.path.length < 4 || arm.path.length > 11 || arm.path.slice(0, -2).some(v => !far(v, mine, 60))) continue; mine.push(...arm.path); used.push(...arm.path); arms++; fray(lay(arm.path, .12, .9), 1);
    }
  }
  return { canyons, canyonHexes: [...canyonHexes] };
}
