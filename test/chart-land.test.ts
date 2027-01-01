// The 3D land of a generated world, and the sea round it. Apart from chart.test.ts, so that the two run at the same time.
import { describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { sheetsOf, type Chart } from '../src/generator/chart';
import { POINTY } from '../src/generator/hex';
import type { Spot } from '../src/generator/types';
import { workshop } from '../src/generator/workshop';
import { growSheet, newWorld } from '../src/generator/world';

vi.setConfig({ testTimeout: 60_000 }); // a whole world takes a second or two, and longer on a busy computer
const world = makeWorld('1');

describe('the land of a generated world', () => {
  const built = async (C: Chart, n: number) => { const S = sheetsOf(C), make = workshop(S, 7), [ax, ay] = S[0].at, near = S.slice().sort((a, b) => Math.hypot(a.at[0] - ax, a.at[1] - ay) - Math.hypot(b.at[0] - ax, b.at[1] - ay)), out = []; for (const s of near.slice(0, n)) out.push(await make(s.at[0], s.at[1], async () => {})); return out; };
  it('is built, and has its settlements on dry ground', async () => {
    const { chart } = await world; for (const s of await built(chart, 2)) { expect(s.hexes.length).toBe(572); expect([...s.H].every(Number.isFinite)).toBe(true); for (const p of s.sites) expect(p.y).toBeGreaterThan(0); }
  });
  it('is closed off by sea where the world ends in sea', async () => {
    const { chart: C } = await world, W = newWorld(sheetsOf(C), 7); let beside = 0, wet = 0;
    for (const at of [[-3, -1], [2, -1], [-1, 1]] as Spot[]) { expect(POINTY.limit(...at)).toBe(true); const s = growSheet(...at, W); for (const h of s.hexes) if (W.shore(h.q, h.r)) { beside++; if (h.t === 'water') wet++; } W.learn(s); }
    if (beside) expect(wet / beside).toBeGreaterThan(.7);
  });
});
