// The land must not change by accident: journeys are saved as a seed and a list of sheets, and are grown afresh each time.
// After a change that is meant to alter it, take the new values from the failure.
import { beforeAll, describe, expect, it } from 'vitest';
import { COLS, FLATTOP, POINTY, ROWS, key } from '../src/generator/hex';
import { growSheet, newWorld, seaward } from '../src/generator/world';
import { workshop } from '../src/generator/workshop';
import { ATLAS } from '../src/maps';
import type { PackedSheet, Spot } from '../src/generator/types';
import { fingerprint } from './fingerprint';
import golden from './golden.json';

const { hexAt, hexCentre } = POINTY;

describe('the generated land', () => {
  const made: PackedSheet[] = [];
  beforeAll(async () => { const make = workshop(ATLAS, 424242); for (const g of golden) made.push(await make(g.x, g.y, () => {}, g.at as Spot | undefined, g.at && (async () => {}))); }, 90_000);
  it.each(golden.map((g, i) => ({ ...g, i })))('is the same as ever at $x,$y', async ({ i, ...g }) => {
    expect(await fingerprint(made[i])).toEqual({ col: g.col, nrm: g.nrm, low: g.low, clusters: g.clusters, things: g.things });
  });
});

describe('canyons', () => {
  const W = newWorld(ATLAS, 424242), plans = [[0, 0], [0, -1], [-1, 0], [-1, -1]].map(([x, y]) => { const p = W.plan(x, y) || growSheet(x, y, W); W.learn(p); return p; });
  it('are cut in dry country only, clear of towns, rivers and the edge of the sheet', () => {
    expect(plans.some(p => p.canyons?.length)).toBe(true);
    const wrong: string[] = [], check = (ok: boolean, what: string) => { if (!ok) wrong.push(what); };
    for (const p of plans) for (const c of p.canyons || []) for (const [x, z] of c.pts) {
      const [q, r] = hexAt(x, z), h = p.hexes.find(h => h.q === q && h.r === r);
      check(['desert', 'plains', 'mountain'].includes(h?.t), `${h?.t} at ${q},${r}`); check([q - p.sx * COLS, r - p.sy * ROWS].every((v, i) => v > 0 && v < [COLS, ROWS][i] - 1), `edge at ${q},${r}`);
      for (const s of p.hexes) if (s.town || s.danger) { const [a, b] = hexCentre(s.q, s.r); check(Math.hypot(a - x, b - z) > 45, `town by ${q},${r}`); }
      for (const f of p.rivers) for (const o of f.pts) check(Math.hypot(o[0] - x, o[1] - z) > 20, `river by ${q},${r}`);
    }
    expect([...new Set(wrong)]).toEqual([]);
  });
  it('leave the drawn maps and the oldest journeys as they were', () => {
    expect(plans[0].canyons).toBeUndefined();
    const old = newWorld(ATLAS, 0); old.learn(old.plan(0, 0)); expect(growSheet(-1, 0, old).canyons).toEqual([]);
  });
});

describe('towns by the sea', () => {
  const sea = (link: string) => { const u = new URL(link).searchParams; return u.get('coast') === '1' ? u.get('sea') : undefined; };
  it('tell the side it lies on as the drawn maps do', () => {
    const seen: string[] = []; for (const M of ATLAS) { const wet = new Set(M.hexes.filter(h => h.t === 'water').map(h => key(h.q, h.r))); for (const h of M.hexes) if (h.town?.link && sea(h.town.link)) { seen.push(h.town.name); expect(seaward(POINTY, h.q, h.r, n => wet.has(key(...n))), h.town.name).toBeCloseTo(+sea(h.town.link), 2); } }
    expect(seen).toEqual(['Highbrook']);
  });
  it('do so in the wild lands too, and only there', () => {
    const W = newWorld(ATLAS, 424242); let coasts = 0; for (const [x, y] of [[0, 0], [0, -1], [-1, 0], [-1, -1]]) { const drawn = W.plan(x, y), p = drawn || growSheet(x, y, W); W.learn(p); if (drawn) continue;
      for (const h of p.hexes) if (h.town && h.town.type !== 'village') { const u = new URL(h.town.link).searchParams, s = u.get('sea'); expect(s !== null, h.town.name).toBe(u.get('coast') === '1'); if (s === null) continue; coasts++; expect(s).toMatch(/^-?[01](\.\d{1,3})?$/); } }
    expect(coasts).toBeGreaterThan(0);
  });
  it('look to one side where water lies on two', () => { expect(seaward(POINTY, 5, 5, n => n[1] === 5)).toBe(0); expect(seaward(POINTY, 5, 5, () => false)).toBeNull(); });
  it('know north where the tops are flat, and there is no hex to the east', () => {
    const side = (x: number, y: number) => { const [a, b] = FLATTOP.toMap(...FLATTOP.hexCentre(5, 5)), [q, r] = FLATTOP.hexAt(...FLATTOP.fromMap(a + x, b + y)); return seaward(FLATTOP, 5, 5, n => n[0] === q && n[1] === r); };
    expect([side(0, -86), side(0, 86), side(75, -43), side(75, 43), side(-75, 43)]).toEqual([.5, -.5, .167, -.167, -.833]);
  });
});

describe.each([POINTY, FLATTOP])('clusters of hexes with $tops tops', ({ apart, clusterOf }) => {
  it('fill the plane with 61 hexes each', () => {
    const size = new Map<string, number>();
    for (let q = -60; q < 60; q++) for (let r = -60; r < 60; r++) { const c = clusterOf(q, r); expect(apart(c, [q, r])).toBeLessThan(5); size.set(key(...c), (size.get(key(...c)) || 0) + 1); }
    for (const [k, n] of size) { const [q, r] = k.split(',').map(Number); if (Math.abs(q) < 50 && Math.abs(r) < 50) expect(n).toBe(61); }
  });
});
