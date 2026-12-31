// A world of Azgaar's laid out in hexes: whole worlds are made here, from nothing but a seed.
import { describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { overview } from '../src/azgaar/overview';
import { chartOf, charted, dryness, sheetsOf } from '../src/generator/chart';
import { apart, hexAt, key, neighbours, sheetOf } from '../src/generator/hex';

vi.setConfig({ testTimeout: 60_000 }); // a whole world takes a second or two, and longer on a busy computer
const made = new Map<string, ReturnType<typeof makeWorld>>(), world = (seed: string) => { if (!made.has(seed)) made.set(seed, makeWorld(seed)); return made.get(seed)!; };

describe.each(['1', '577584713', '31'])('world %s', seed => {
  it('is mostly land enough, and has everything a journey needs', async () => {
    const { chart: C } = await world(seed), hexes = charted(C); expect(hexes.length).toBe(88 * 104); expect(dryness(C)).toBeGreaterThan(.28);
    expect(C.towns.length).toBeGreaterThan(50); expect(C.dangers.length).toBeGreaterThan(15); expect(C.rivers.length).toBeGreaterThan(10); expect(C.regions.length).toBeGreaterThan(20);
    expect(hexes[C.home].town?.type).toBe('city'); expect(JSON.stringify(C).length).toBeLessThan(250_000);
  });
  it('can be judged at a glance: each realm is named on its own land, the largest first', async () => {
    const { world: A, chart: C } = await world(seed), o = overview(A, C), { p, h, state } = A.cells, size = (i: number) => state.filter((s, c) => s === i && h[c] >= 20).length; expect(o.realms.length).toBeGreaterThan(2); expect([o.towns, o.rivers, o.dangers]).toEqual([C.towns.length, C.rivers.length, C.dangers.length]);
    const of = o.realms.map(r => { const c = p.findIndex(([x, y]) => x / A.width === r.x && y / A.height === r.y); expect(h[c]).toBeGreaterThanOrEqual(20); expect(A.states.find(s => s.i === state[c])!.name).toBe(r.name); return size(state[c]); }); expect(of).toEqual([...of].sort((a, b) => b - a));
    expect(o.capitals.length).toBeGreaterThan(0); for (const c of o.capitals) { expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x).toBeLessThanOrEqual(1); expect(c.y).toBeGreaterThanOrEqual(0); expect(c.y).toBeLessThanOrEqual(1); }
  });
  it('has its places on land, one to a hex and none side by side', async () => {
    const { chart: C } = await world(seed), hexes = charted(C), all = [...C.towns, ...C.dangers].map(([i]) => hexes[i]);
    for (const [n, h] of all.entries()) { expect(h.t).not.toBe('water'); for (const o of all.slice(n + 1)) expect(apart([h.q, h.r], [o.q, o.r])).toBeGreaterThan(1); }
  });
  it('has roads that go from hex to hex over land', async () => {
    const { chart: C } = await world(seed), hexes = charted(C);
    for (const road of C.roads) road.forEach((i, n) => { expect(hexes[i].t).not.toBe('water'); if (n) expect(apart([hexes[road[n - 1]].q, hexes[road[n - 1]].r], [hexes[i].q, hexes[i].r])).toBe(1); });
  });
  it('has rivers that end in water or in another river', async () => {
    const { chart: C } = await world(seed), at = new Map(charted(C).map(h => [key(h.q, h.r), h.t]));
    const near = (p: number[]) => { const h = hexAt(p[0], p[1]); return [h, ...neighbours(...h)].some(n => at.get(key(...n)) === 'water'); };
    for (const [n, r] of C.rivers.entries()) { const end = r.p[r.p.length - 1]; if (r.join) expect(C.rivers.slice(0, n).some(o => o.p.some(p => Math.hypot(p[0] - end[0], p[1] - end[1]) < 1))).toBe(true); else expect(near(end)).toBe(true); }
  });
  it('comes apart into sixteen sheets that know where a river crosses', async () => {
    const { chart: C } = await world(seed), S = sheetsOf(C); expect(S.map(s => s.at.join()).sort()).toEqual([...new Set(charted(C).map(h => sheetOf(h.q, h.r).join()))].sort()); expect(S.length).toBe(16);
    expect(S[0].plan.hexes[0].town).toBeTruthy(); for (const s of S) expect(s.plan.hexes.length).toBe(22 * 26);
    const starts = S.flatMap(s => s.plan.rivers).filter(r => r.start !== undefined).map(r => r.start).sort(), ends = S.flatMap(s => s.plan.rivers).filter(r => r.end !== undefined).map(r => r.end).sort(); expect(starts).toEqual(ends);
  });
});

it('comes out the same every time', async () => { const { world: A, chart } = await world('1'); expect(chartOf(A)).toEqual(chart); expect((await makeWorld('1')).chart).toEqual(chart); });
it('leaves the random numbers of the page alone', async () => { const was = Math.random; await makeWorld('2'); expect(Math.random).toBe(was); });
