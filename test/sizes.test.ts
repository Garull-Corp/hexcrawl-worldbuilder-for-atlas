// Worlds of every size. What a large one was before there was a choice, it has to stay.
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { worldKey } from '../src/generator/book';
import { homeOf, mapOf, sheetsOf } from '../src/generator/chart';
import { COLS, FLATTOP, POINTY, ROWS, SIZES, endingOf, key, latticeOf, shareOf, sheetOf } from '../src/generator/hex';
import type { Size, Tops } from '../src/generator/hex';
import { SCALE, flatOf } from '../src/map/bridge';
import { frontsOver } from '../src/map/omen';
import { SPAN, cornerOf, inOrder, isCoast, ringsTo, sheetsIn } from '../src/map/rings';
import { idOf } from '../src/obsidian/world';
import type { Spot } from '../src/generator/types';
import { SIDE, all, laid } from './sized';

vi.mock('obsidian', () => ({ Modal: class {}, Setting: class {}, ButtonComponent: class {} }));
vi.setConfig({ testTimeout: 60_000 });

describe.each(all)('a %s continent of hexes with %s tops', (size, tops) => {
  const L = latticeOf({ size, tops }), n = SIDE[size], { x0, y0 } = L.frame, hexes = Array.from({ length: n * COLS * n * ROWS }, (_, i): Spot => [x0 * COLS + i % (n * COLS), y0 * ROWS + Math.floor(i / (n * COLS))]);
  it('has its sheets, and one ring of coasts about them', () => {
    const S = sheetsIn(L); expect(new Set(S).size).toBe((n + 2) ** 2); expect(S.filter(k => !isCoast(L, k))).toHaveLength(n * n); expect(S.every(k => L.limit(...k.split(',').map(Number) as Spot))).toBe(true); expect(shareOf(L)).toBe(n * n / 16);
    for (const h of hexes) expect(L.offshore(...L.hexCentre(...h))).toBeLessThan(44); // half a hex sticks out at the end of every other row
  });
  it('has room for every hex in the pictures of the 3D map, coasts and all', () => {
    const [a, b] = cornerOf(L), { x1, y1 } = L.frame, { x0: w, y0: n } = L.frame; expect(Math.min((w - 1) * COLS + a, (n - 1) * ROWS + b)).toBeGreaterThan(0); expect(Math.max((x1 + 2) * COLS + a, (y1 + 2) * ROWS + b)).toBeLessThan(SPAN); if (size === 'large') expect([a, b]).toEqual([100, 140]);
  });
  it('makes its land before the coasts beside it', () => {
    const S = sheetsIn(L), o = inOrder(L, S, [], true, ringsTo(L, [(x0 + 1) * COLS, (y0 + 1) * ROWS])); expect(new Set(o)).toEqual(new Set(S));
    o.forEach((k, i) => { if (!isCoast(L, k)) return; const [a, b] = k.split(',').map(Number); for (const s of S) { const [x, y] = s.split(',').map(Number); if (!isCoast(L, s) && Math.abs(x - a) < 2 && Math.abs(y - b) < 2) expect(o.indexOf(s)).toBeLessThan(i); } });
  });
  it('fills its picture, the first hex in the corner', () => {
    const F = flatOf(L), at = hexes.map(h => F.to(...L.hexCentre(...h))), xs = at.map(p => p[0]), ys = at.map(p => p[1]), half = [L.flat ? 50 * SCALE : 50, L.flat ? 50 : 50 * SCALE];
    const min = (a: number[]) => a.reduce((x, y) => Math.min(x, y)), max = (a: number[]) => a.reduce((x, y) => Math.max(x, y));
    expect(min(xs)).toBeCloseTo(half[0], 3); expect(min(ys)).toBeCloseTo(half[1], 3); expect(Math.abs(F.width - max(xs) - half[0])).toBeLessThan(1); expect(Math.abs(F.height - max(ys) - half[1])).toBeLessThan(1);
    const wide = { small: [4450, 4533], medium: [6650, 6784], large: [8850, 9036] }[size]; expect([F.width, F.height]).toEqual(L.flat ? wide.reverse() : wide);
    for (const h of hexes.filter((_, i) => i % 97 === 0)) expect(L.hexAt(...F.from(...F.to(...L.hexCentre(...h))))).toEqual(h);
  });
  it('numbers its hexes, from 0000 in the north-west corner where it is not large', () => {
    for (const h of hexes) expect(L.hexOf(L.num(...h))).toEqual(h); if (size === 'large') return;
    const F = flatOf(L), first = hexes.reduce((a, b) => { const [x, y] = F.to(...L.hexCentre(...a)), [u, v] = F.to(...L.hexCentre(...b)); return u + v < x + y ? b : a; }); expect(L.num(...first)).toBe('0000'); expect(hexes.some(h => L.num(...h).includes('-'))).toBe(false);
    expect(hexes.map(h => L.num(...h)).sort().at(-1)).toBe(String((L.flat ? n * ROWS : n * COLS) - 1).padStart(2, '0') + ((L.flat ? n * COLS : n * ROWS) - 1));
  });
});

it('asks for a map as large as the continent', () => { expect(SIZES.map(s => mapOf(s))).toEqual([{ width: 514, height: 524 }, { width: 768, height: 784 }, { width: 1022, height: 1044 }]); });
it('has as much weather over a hex in any size', async () => {
  const much = async (size: Size) => { const C = await laid('1', size, 'pointy'), L = latticeOf(C), { x0, y0, x1, y1 } = L.frame, S = sheetsOf(C); let n = 0; for (let sky = 1; sky < 13; sky++) { const at = frontsOver(S, { sky, wild: 77 }); for (let t = 200; t < 1400; t += 60) n += at(t).filter(f => f.kind !== 'cloud' && f.kind !== 'ash' && L.onContinent(...sheetOf(...L.hexAt(f.x, f.z)))).length; } return n / ((x1 - x0 + 1) * (y1 - y0 + 1)); };
  const [small, medium, large] = [await much('small'), await much('medium'), await much('large')]; for (const v of [small, medium]) { expect(v / large).toBeGreaterThan(.7); expect(v / large).toBeLessThan(1.4); }
});

describe('worlds of different sizes', () => {
  it('can be had in turn without mixing anything up', async () => {
    const seen = async (size: Size, tops: Tops) => { const C = await laid('31', size, tops), S = sheetsOf(C), F = flatOf(C); return JSON.stringify([C, S, F.width, F.height, F.to(5, 9), latticeOf(C).num(...homeOf(C)), frontsOver(S, { sky: 5, wild: 9 })(300)]); };
    const once: string[] = []; for (const a of all) once.push(await seen(...a)); for (const [i, a] of [...all.entries()].reverse()) expect(await seen(...a) === once[i]).toBe(true); expect(new Set(once).size).toBe(all.length);
  });
  it('have ids of their own, and a large one keeps the id it had', () => {
    const of = all.map(([size, tops]) => ({ seed: 5, ...(size !== 'large' && { size }), ...(tops === 'flat' && { tops }) })), ids = ['5-small', '5-small-flat', '5-medium', '5-medium-flat', '5', '5-flat'];
    expect(of.map(worldKey)).toEqual(ids); expect(of.map(o => idOf(o as Parameters<typeof idOf>[0]))).toEqual(ids); expect(of.map(o => 5 + endingOf(o))).toEqual(ids);
  });
  it('are large where nothing is said of it', () => { expect(latticeOf({})).toBe(POINTY); expect(latticeOf({ tops: 'flat' })).toBe(FLATTOP); expect(latticeOf({ size: 'vast' as Size })).toBe(POINTY); expect(POINTY.size).toBe('large'); });
});
it('makes the same large world as before there was a choice', async () => {
  const mark = async (t: Tops) => createHash('md5').update(JSON.stringify(await laid('1', 'large', t))).digest('hex').slice(0, 12); expect([await mark('pointy'), await mark('flat')]).toEqual(['951255d15d48', '2b1a842be8b1']); expect(key(...homeOf(await laid('1', 'large', 'pointy')))).toBe('-3,-15');
});
