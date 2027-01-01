// Round a world of any size the land closes. Apart from sizes-worlds.test.ts, so that the two run at the same time.
import { describe, expect, it, vi } from 'vitest';
import { sheetsOf } from '../src/generator/chart';
import { latticeOf } from '../src/generator/hex';
import type { Spot } from '../src/generator/types';
import { growSheet, newWorld } from '../src/generator/world';
import { isCoast, sheetsIn } from '../src/map/rings';
import { SEEDS, all, laid } from './sized';

vi.setConfig({ testTimeout: 60_000 });
describe.each(SEEDS.flatMap(s => all.map(a => [s, ...a] as const)))('world %s, %s, with %s tops', (seed, size, tops) => {
  const L = latticeOf({ size, tops });
  it('closes in the sea all round', async () => {
    const W = newWorld(sheetsOf(await laid(seed, size, tops)), 77); for (const k of sheetsIn(L).filter(k => isCoast(L, k))) { const p = growSheet(...k.split(',').map(Number) as Spot, W); W.learn(p); }
    const far = [...W.hexes.values()].filter(h => L.offshore(...L.hexCentre(h.q, h.r)) > 1300); expect(far.length).toBeGreaterThan(0); expect(far.every(h => h.t === 'water')).toBe(true);
  });
});

