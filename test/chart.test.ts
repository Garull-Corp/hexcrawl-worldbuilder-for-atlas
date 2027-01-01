// A world of Azgaar's laid out in hexes: whole worlds are made here, from nothing but a seed.
import { describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { overview } from '../src/azgaar/overview';
import { chartOf, charted, dryness, sheetsOf } from '../src/generator/chart';
import { key, latticeOf, sheetOf } from '../src/generator/hex';
import type { Tops } from '../src/generator/hex';

vi.setConfig({ testTimeout: 60_000 }); // a whole world takes a second or two, and longer on a busy computer
const made = new Map<string, ReturnType<typeof makeWorld>>(), world = (seed: string) => { if (!made.has(seed)) made.set(seed, makeWorld(seed)); return made.get(seed)!; };
const both = new Map<string, ReturnType<typeof makeWorld>>(), laid = (seed: string, tops: Tops) => { const k = seed + tops; if (!both.has(k)) both.set(k, world(seed).then(w => tops === 'flat' ? { ...w, chart: chartOf(w.world, 'flat') } : w)); return both.get(k)!; };

describe.each(['1', '577584713', '31'].flatMap(s => (['pointy', 'flat'] as const).map(t => [s, t] as const)))('world %s, %s tops', (seed, tops) => {
  const { apart, hexAt, neighbours } = latticeOf({ tops: tops === 'flat' ? tops : undefined });
  it('is mostly land enough, and has everything a journey needs', async () => {
    const { chart: C } = await laid(seed, tops), hexes = charted(C); expect(hexes.length).toBe(88 * 104); expect(dryness(C)).toBeGreaterThan(.28);
    expect(C.towns.length).toBeGreaterThan(50); expect(C.dangers.length).toBeGreaterThan(15); expect(C.rivers.length).toBeGreaterThan(10); expect(C.regions.length).toBeGreaterThan(20);
    expect(hexes[C.home].town?.type).toBe('city'); expect(JSON.stringify(C).length).toBeLessThan(250_000);
  });
  it('can be judged at a glance: each realm is named on its own land, the largest first', async () => {
    const { world: A, chart: C } = await laid(seed, tops), o = overview(A, C), { p, h, state } = A.cells, size = (i: number) => state.filter((s, c) => s === i && h[c] >= 20).length; expect(o.realms.length).toBeGreaterThan(2); expect([o.towns, o.rivers, o.dangers]).toEqual([C.towns.length, C.rivers.length, C.dangers.length]);
    const of = o.realms.map(r => { const c = p.findIndex(([x, y]) => x / A.width === r.x && y / A.height === r.y); expect(h[c]).toBeGreaterThanOrEqual(20); expect(A.states.find(s => s.i === state[c])!.name).toBe(r.name); return size(state[c]); }); expect(of).toEqual([...of].sort((a, b) => b - a));
    expect(o.capitals.length).toBeGreaterThan(0); for (const c of o.capitals) { expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x).toBeLessThanOrEqual(1); expect(c.y).toBeGreaterThanOrEqual(0); expect(c.y).toBeLessThanOrEqual(1); }
  });
  it('has its places on land, one to a hex and none side by side', async () => {
    const { chart: C } = await laid(seed, tops), hexes = charted(C), all = [...C.towns, ...C.dangers].map(([i]) => hexes[i]);
    for (const [n, h] of all.entries()) { expect(h.t).not.toBe('water'); for (const o of all.slice(n + 1)) expect(apart([h.q, h.r], [o.q, o.r])).toBeGreaterThan(1); }
  });
  it('has roads that go from hex to hex over land', async () => {
    const { chart: C } = await laid(seed, tops), hexes = charted(C);
    for (const road of C.roads) road.forEach((i, n) => { expect(hexes[i].t).not.toBe('water'); if (n) expect(apart([hexes[road[n - 1]].q, hexes[road[n - 1]].r], [hexes[i].q, hexes[i].r])).toBe(1); });
  });
  it('has rivers that end in water or in another river', async () => {
    const { chart: C } = await laid(seed, tops), at = new Map(charted(C).map(h => [key(h.q, h.r), h.t]));
    const near = (p: number[]) => { const h = hexAt(p[0], p[1]); return [h, ...neighbours(...h)].some(n => at.get(key(...n)) === 'water'); };
    for (const [n, r] of C.rivers.entries()) { const end = r.p[r.p.length - 1]; if (r.join) expect(C.rivers.slice(0, n).some(o => o.p.some(p => Math.hypot(p[0] - end[0], p[1] - end[1]) < 1))).toBe(true); else expect(near(end)).toBe(true); }
  });
  it('comes apart into sixteen sheets that know where a river crosses', async () => {
    const { chart: C } = await laid(seed, tops), S = sheetsOf(C); expect(S.map(s => s.at.join()).sort()).toEqual([...new Set(charted(C).map(h => sheetOf(h.q, h.r).join()))].sort()); expect(S.length).toBe(16);
    expect(S[0].plan.hexes[0].town).toBeTruthy(); for (const s of S) expect(s.plan.hexes.length).toBe(22 * 26);
    const starts = S.flatMap(s => s.plan.rivers).filter(r => r.start !== undefined).map(r => r.start).sort(), ends = S.flatMap(s => s.plan.rivers).filter(r => r.end !== undefined).map(r => r.end).sort(); expect(starts).toEqual(ends);
  });
});

describe.each(['1', '577584713', '31'])('world %s with flat tops', seed => {
  // Every hex of the one is looked up at its own place on the map in the other, which is 2 in 100 wider or narrower.
  const pairs = async () => { const P = latticeOf(), F = latticeOf({ tops: 'flat' }), a = charted((await laid(seed, 'pointy')).chart), b = charted((await laid(seed, 'flat')).chart), box = (L: typeof P, hexes: typeof a) => { const at = hexes.map(h => L.toMap(...L.hexCentre(h.q, h.r))), x = at.map(p => p[0]), y = at.map(p => p[1]); return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; };
    const A = box(P, a), B = box(F, b), by = new Map(b.map(h => [key(h.q, h.r), h])); return a.flatMap(h => { const [x, y] = P.toMap(...P.hexCentre(h.q, h.r)), o = by.get(key(...F.hexAt(...F.fromMap(B[0] + (x - A[0]) / (A[1] - A[0]) * (B[1] - B[0]), B[2] + (y - A[2]) / (A[3] - A[2]) * (B[3] - B[2]))))); return o ? [[h, o] as const] : []; }); };
  it('is the same world: its land and its kinds of country lie where they did', async () => {
    const all = await pairs(), dry = all.filter(([a, b]) => a.t !== 'water' && b.t !== 'water'), same = (l: typeof all, f: (h: (typeof all)[number][0]) => unknown) => l.filter(([a, b]) => f(a) === f(b)).length / l.length;
    expect(all.length).toBeGreaterThan(9000); expect(same(all, h => h.t === 'water')).toBeGreaterThan(.9); expect(same(dry, h => h.land)).toBeGreaterThan(.8);
  });
  it('has the same towns', async () => { const names = async (t: Tops) => (await laid(seed, t)).chart.towns.map(([, h]) => h.name), a = await names('pointy'), b = new Set(await names('flat')); expect(a.filter(n => b.has(n)).length / a.length).toBeGreaterThan(.9); });
  it('says that its tops are flat, and the other says nothing', async () => { expect((await laid(seed, 'flat')).chart.tops).toBe('flat'); expect('tops' in (await laid(seed, 'pointy')).chart).toBe(false); expect(sheetsOf((await laid(seed, 'flat')).chart).every(s => s.tops === 'flat')).toBe(true); });
});

it('comes out the same every time', async () => { const { world: A, chart } = await world('1'); expect(chartOf(A)).toEqual(chart); expect((await makeWorld('1')).chart).toEqual(chart); });
it('leaves the random numbers of the page alone', async () => { const was = Math.random; await makeWorld('2'); expect(Math.random).toBe(was); });
