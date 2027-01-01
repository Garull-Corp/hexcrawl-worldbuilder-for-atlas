// The workshop builds sheets of land one after another, each matched to those before it.
import { LIMIT, clamp, key } from './hex';
import { growSheet, newWorld } from './world';
import { buildTerrain } from './terrain';
import { furnish } from './objects';
import { pack, rimOf } from './pack';
import type { Ground, Hex, Make, MapSheet, Numbers, OldSheet, PackedSheet, Rect, Round } from './types';

export function workshop(maps: MapSheet[], wild: number): Make {
  const slim = ({ sx, sy, ox, oz, N, CELL, sites, roads, outflow, peaks, dunes, hexes, H, sdf, col }: Ground, low: Int16Array): OldSheet => {
    const o = { sx, sy, ox, oz, sites, roads, outflow, peaks, dunes, hexes, low, H: rimOf(H, N), sdf: rimOf(sdf, N), col: rimOf(col, N, 4) } as OldSheet, G = (N + 1) / 2;
    o.heightAt = (x, z) => { const h = o.low; if (!h) return 0; const u = clamp((x - ox + 1000) / CELL / 2, 0, G - 1.001), v = clamp((z - oz + 1000) / CELL / 2, 0, G - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * G + i; return ((h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + G] * (1 - a) + h[k + G + 1] * a) * b) / 64; };
    return o;
  };
  const W = newWorld(maps, wild); let last = '', done = true, undo = () => {};
  // Keep only what later sheets match themselves to, and not even the ground once nothing is left to build beside a sheet.
  const tidy = () => { for (const o of W.sheets) { let open = false; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) open ||= LIMIT(o.sx + x, o.sy + y) && !W.sheets.some(v => v.sx === o.sx + x && v.sy === o.sy + y); if (!open) o.H = o.sdf = o.col = o.low = null; } };
  // A sheet that failed has already taken names and roads, and would come out as other land the next time. So the world goes back to before it first,
  // also when the sheet was finished here but asked for again, because it never reached the page.
  const ready = (k: string) => { if (!done || k === last) undo(); else tidy(); undo = W.mark(); last = k; done = false; };
  // With at, the land is handed over in rounds from that hex outward, through part(); each holds the ground so far and what stands on it.
  return async (sx, sy, tell, at, part) => {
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
    W.sheets.push(slim(t, out.H.slice()));
    if (!at) for (const k of ['sx', 'sy', 'ox', 'oz', 'sites', 'rivers', 'hexes', 'regions', 'roads', 'roadPaths', 'riverHexes', 'canyonHexes']) (out as unknown as Record<string, unknown>)[k] = t[k as 'sites']; done = true; return out;
  };
}
