// The workshop builds sheets of land one after another, each matched to those before it.
import { LIMIT, clamp, key } from './hex';
import { growSheet, newWorld } from './world';
import { buildTerrain } from './terrain';
import { furnish } from './objects';
import { pack, rimOf } from './pack';
import type { Ground, Hex, Make, MapSheet, Numbers, OldSheet, PackedSheet, Rect, Round } from './types';

/** An old sheet before it can tell its heights. */
export type Remains = Omit<OldSheet, 'heightAt'>;
export const workshop = (maps: MapSheet[], wild: number): Make => shop(maps, wild).make;
/** The same, for land that is kept (see keeper.ts). made: hears of every sheet once it is finished, before its numbers are handed over. */
export function shop(maps: MapSheet[], wild: number, made?: (t: Ground, out: PackedSheet, old: OldSheet) => void) {
  const standing = (r: Remains): OldSheet => {
    const o = r as OldSheet, { ox, oz } = o, G = Math.sqrt(o.low.length), CELL = 1000 / (G - 1);
    o.heightAt = (x, z) => { const h = o.low; if (!h) return 0; const u = clamp((x - ox + 1000) / CELL / 2, 0, G - 1.001), v = clamp((z - oz + 1000) / CELL / 2, 0, G - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * G + i; return ((h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + G] * (1 - a) + h[k + G + 1] * a) * b) / 64; };
    return o;
  };
  const slim = ({ sx, sy, ox, oz, N, sites, roads, outflow, peaks, dunes, hexes, H, sdf, col }: Ground, low: Int16Array) => standing({ sx, sy, ox, oz, sites, roads, outflow, peaks, dunes, hexes, low, H: rimOf(H, N), sdf: rimOf(sdf, N), col: rimOf(col, N, 4) });
  const W = newWorld(maps, wild); let last = '', done = true, undo = () => {};
  // Keep only what later sheets match themselves to, and not even the ground once nothing is left to build beside a sheet.
  const tidy = () => { for (const o of W.sheets) { let open = false; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) open ||= LIMIT(o.sx + x, o.sy + y) && !W.sheets.some(v => v.sx === o.sx + x && v.sy === o.sy + y); if (!open) o.H = o.sdf = o.col = o.low = null; } };
  // A sheet that failed has already taken names and roads, and would come out as other land the next time. So the world goes back to before it first,
  // also when the sheet was finished here but asked for again, because it never reached the page.
  const ready = (k: string) => { if (!done || k === last) undo(); else tidy(); undo = W.mark(); last = k; done = false; };
  // With at, the land is handed over in rounds from that hex outward, through part(); each holds the ground so far and what stands on it.
  const make: Make = async (sx, sy, tell, at, part) => {
    ready(key(sx, sy)); const plan = W.plan(sx, sy) || growSheet(sx, sy, W); W.learn(plan);
    let sent = ''; const all: Record<string, Float32Array[]> = {};
    const round = (t: Ground, hexes: Hex[], [x0, y0, x1, y1]: Rect) => {
      const w = x1 - x0 + 1, own: ArrayBuffer[] = [], cut = <A extends Numbers>(A: A, n: number): A => { const o = new (A.constructor as new (length: number) => A)(w * (y1 - y0 + 1) * n); for (let y = y0; y <= y1; y++) o.set(A.subarray((y * t.N + x0) * n, (y * t.N + x0 + w) * n), (y - y0) * w * n); own.push(o.buffer as ArrayBuffer); return o; };
      const near = new Set(hexes.map(h => key(h.q, h.r))), p: Round = { hexes, sites: t.sites.filter(s => near.has(key(s.q, s.r))), kinds: furnish(t, W, hexes) }; for (const k in p.kinds) { (all[k] ||= []).push(p.kinds[k].slice()); own.push(p.kinds[k].buffer as ArrayBuffer); }
      if (!sent) p.first = { sdf: t.sdf.slice(), rivers: t.rivers, regions: t.regions, roads: t.roads, roadPaths: t.roadPaths, riverHexes: t.riverHexes, canyonHexes: t.canyonHexes, total: t.hexes.length };
      if (sent !== (sent = [x0, y0, x1, y1].join())) Object.assign(p, { rect: [x0, y0, x1, y1], H: cut(t.H, 1), nrm: cut(t.nrm, 4), col: cut(t.col, 4) });
      return part(p, own);
    };
    const t = await buildTerrain(plan, W, tell, at && { at, part: round }); let kinds; if (!at) { await tell('Planting the forest', .92); kinds = furnish(t, W); } else kinds = Object.fromEntries(Object.entries(all).map(([k, a]) => { const o = new Float32Array(a.reduce((n, v) => n + v.length, 0)); let i = 0; for (const v of a) { o.set(v, i); i += v.length; } return [k, o]; }));
    const out = pack(W.hex, t, kinds) as PackedSheet;
    const old = slim(t, out.H.slice()); W.sheets.push(old);
    if (!at) for (const k of ['sx', 'sy', 'ox', 'oz', 'sites', 'rivers', 'hexes', 'regions', 'roads', 'roadPaths', 'riverHexes', 'canyonHexes']) (out as unknown as Record<string, unknown>)[k] = t[k as 'sites']; done = true; made?.(t, out, old); return out;
  };
  // A sheet that was made before is only planned again, which takes the same names and roads as it did then. False, and nothing changed, if that comes to other land.
  const take = (r: Remains) => {
    const back = W.mark(), { sx, sy, hexes } = r, plan = W.plan(sx, sy) || growSheet(sx, sy, W); if (plan.hexes.length !== hexes.length || plan.hexes.some((h, i) => h.q !== hexes[i].q || h.r !== hexes[i].r || h.t !== hexes[i].t)) { back(); return false; }
    W.learn(plan); W.sheets.push(standing({ ...r, hexes: plan.hexes })); tidy(); return true;
  };
  return { make, take, /** Whether a sheet was drawn or planned beforehand, and not grown out of those before it. */ planned: (sx: number, sy: number) => !!W.plan(sx, sy) };
}
