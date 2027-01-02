// The map appears in rings round the party. Which land is made when decides how soon, and must not change what land it is.
import { describe, expect, it } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { sheetsOf } from '../src/generator/chart';
import { COLS, FLATTOP, POINTY, ROWS, sheetOf } from '../src/generator/hex';
import type { Spot } from '../src/generator/types';
import { growSheet, newWorld } from '../src/generator/world';
import * as rings from '../src/map/rings';
import { ringsReady, ringsTo, sheetsIn } from '../src/map/rings';

// The large continent, whose coasts are the same for both kinds of hexes.
const SHEETS = sheetsIn(POINTY), { onContinent } = POINTY, isCoast = (k: string) => rings.isCoast(POINTY, k), coastsBefore = (k: string, saved: string[]) => rings.coastsBefore(POINTY, k, saved);
const inOrder = (...a: [string[], string[], boolean, (k: string) => number]) => rings.inOrder(POINTY, ...a);
const spot = (k: string) => k.split(',').map(Number) as Spot, hexesOf = (k: string) => { const [x, y] = spot(k), out: Spot[] = []; for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) out.push([x * COLS + q, y * ROWS + r]); return out; };
const MIDDLE: Spot = [-11, -13], CORNER: Spot = [0, 0], WEST: Spot = [-42, -13], starts = [MIDDLE, CORNER, WEST];
const beside = (k: string) => SHEETS.filter(o => !isCoast(o) && Math.abs(spot(o)[0] - spot(k)[0]) < 2 && Math.abs(spot(o)[1] - spot(k)[1]) < 2);

describe('the sheets of the whole map', () => {
  it('are the continent and one more all round it', () => { expect(SHEETS).toHaveLength(36); expect(new Set(SHEETS).size).toBe(36); expect(SHEETS.filter(k => onContinent(...spot(k)))).toHaveLength(16); });
});

describe.each([POINTY, FLATTOP])('rings of hexes with $tops tops', L => {
  it('can be shown as far as no hex of them is still to come, and no farther', () => {
    for (const at of starts) {
      const rings = ringsTo(L, at), order = inOrder(SHEETS, [], true, rings), made = new Set<string>(); let last = -1;
      for (const [i, k] of order.entries()) {
        made.add(k); const ready = ringsReady(order.slice(i + 1), rings); expect(ready).toBeGreaterThanOrEqual(last); last = ready; if (i > 8 && i < 35) continue;
        const left = order.slice(i + 1).flatMap(hexesOf).map(h => L.apart(h, at)); expect(left.every(n => n > ready)).toBe(true); if (left.length) expect(left.some(n => n === ready + 1)).toBe(true);
      }
      expect(last).toBe(Infinity); expect(order[0]).toBe(sheetOf(...at).join());
    }
  });
});

describe('the order of the sheets', () => {
  const orders = starts.map(at => inOrder(SHEETS, [], true, ringsTo(POINTY, at)));
  it('has each of them once', () => { for (const o of orders) { expect(o).toHaveLength(36); expect(new Set(o)).toEqual(new Set(SHEETS)); } });
  it('has the continent beside a coast before it', () => { for (const o of orders) for (const k of o.filter(k => isCoast(k))) for (const b of beside(k)) expect(o.indexOf(b), `${b} before ${k}`).toBeLessThan(o.indexOf(k)); });
  it('does not leave a coast close by for last', () => { expect(orders[2].findIndex(isCoast)).toBeLessThan(8); });
  it('keeps the saved coasts of a planned world in their order, wherever the party is by now', () => {
    const saved = orders[1], coasts = saved.filter(k => isCoast(k)); for (const at of starts) expect(inOrder(SHEETS, saved, true, ringsTo(POINTY, at)).filter(k => isCoast(k))).toEqual(coasts);
    const some = coasts.slice(0, 5), again = inOrder(SHEETS, some, true, ringsTo(POINTY, WEST)).filter(k => isCoast(k)); expect(again.slice(0, 5)).toEqual(some); expect(again).toHaveLength(20);
  });
  it('makes the continent of a planned world from the party outward, whatever was saved first', () => {
    const o = inOrder(SHEETS, orders[1], true, ringsTo(POINTY, WEST)); expect(o[0]).toBe(sheetOf(...WEST).join()); expect(o.slice(0, 4).every(k => !isCoast(k))).toBe(true);
  });
  it('makes all that is saved of other land first, as it was saved', () => {
    const saved = ['-1,0', '1,-3', '-3,0', '0,-1'], o = inOrder(SHEETS, saved, false, ringsTo(POINTY, MIDDLE)); expect(o.slice(0, 4)).toEqual(saved); expect(new Set(o).size).toBe(36);
  });
  it('makes no more than is wanted, but for saved coasts that must come first', () => {
    const few = ['-1,-1', '0,-1'], rings = ringsTo(POINTY, MIDDLE); expect(inOrder(few, orders[1], true, rings)).toEqual(few);
    expect(coastsBefore('2,0', ['0,0', '2,1', '1,0', '2,0', '2,-1'])).toEqual(['2,1']); expect(coastsBefore('2,-2', ['0,0', '2,1'])).toEqual(['2,1']); expect(coastsBefore('0,-1', ['2,1', '0,-1'])).toEqual([]);
  });
});

it('gives a planned world the same coasts, in whatever order its continent is made', async () => {
  const S = sheetsOf((await makeWorld('1')).chart), coasts = ['-3,-1', '-3,-2', '2,0', '0,1'];
  const grow = (order: string[]) => { const W = newWorld(S, 7), out: string[] = []; for (const k of order) { const [x, y] = spot(k), p = W.plan(x, y) || growSheet(x, y, W); W.learn(p); if (isCoast(k)) out.push(JSON.stringify(p)); } return out; };
  const land = SHEETS.filter(k => !isCoast(k)), was = grow([...land, ...coasts]); expect(grow([...land.slice().reverse(), ...coasts])).toEqual(was); expect(grow([...coasts, ...land])).toEqual(was);
}, 60_000);
