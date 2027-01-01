// Whole worlds of every size: each fills its continent, and none is emptier or more crowded than the others.
import { describe, expect, it, vi } from 'vitest';
import { charted, dryness, homeOf, sheetsOf } from '../src/generator/chart';
import { COLS, ROWS, latticeOf, shareOf, sheetOf } from '../src/generator/hex';
import { isCoast, sheetsIn } from '../src/map/rings';
import { SEEDS, SIDE, all, laid, world } from './sized';

vi.setConfig({ testTimeout: 60_000 });
describe.each(SEEDS.flatMap(s => all.map(a => [s, ...a] as const)))('world %s, %s, with %s tops', (seed, size, tops) => {
  const L = latticeOf({ size, tops }), n = SIDE[size];
  it('says its size, and fills it', async () => {
    const C = await laid(seed, size, tops), S = sheetsOf(C), hexes = charted(C); expect(C.size).toBe(size === 'large' ? undefined : size); expect('size' in C).toBe(size !== 'large'); expect(latticeOf(C)).toBe(L);
    expect(hexes).toHaveLength(n * COLS * n * ROWS); expect(S.map(s => s.at.join()).sort()).toEqual(sheetsIn(L).filter(k => !isCoast(L, k)).sort()); expect(S.every(s => latticeOf(s) === L && s.plan.hexes.length === COLS * ROWS)).toBe(true); expect(S[0].at).toEqual(sheetOf(...homeOf(C)));
  });
  it('has land and sea, and is as full as any other', async () => {
    const C = await laid(seed, size, tops), hexes = charted(C), land = hexes.filter(h => h.t !== 'water').length, { world: A } = await world(seed, size), cities = C.towns.filter(([, t]) => t.type === 'city').length; expect(dryness(C)).toBeGreaterThan(.28); expect(dryness(C)).toBeLessThan(.9);
    expect(hexes[C.home].town?.type).toBe('city'); expect(cities).toBeGreaterThan(1); expect(cities).toBeLessThanOrEqual(Math.round(13 * shareOf(L))); expect(A.states.filter(s => s.i).length).toBeLessThanOrEqual(Math.round(9 * shareOf(L)));
    expect(hexes.length / C.towns.length).toBeGreaterThan(60); expect(hexes.length / C.towns.length).toBeLessThan(95); expect(land / C.dangers.length).toBeGreaterThan(115); expect(land / C.dangers.length).toBeLessThan(165); expect(C.rivers.length).toBeGreaterThan(1); expect(C.roads.length).toBeGreaterThan(0);
  });
});
