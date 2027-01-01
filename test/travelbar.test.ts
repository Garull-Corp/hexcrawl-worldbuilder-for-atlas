import { describe, expect, it } from 'vitest';
import { RULES, type Means } from '../src/map/rules';
import { byNow, signOf, stepTo, toldNow, waysOf } from '../src/map/travelbar';

const [FOOT, SHIP, FLY] = RULES.means, turtle: Means = { id: 'x1', name: 'Riding a <giant> turtle', miles: 6, hours: 8, where: 'land', paces: true };
const pressed = (html: string) => [...html.matchAll(/aria-pressed="true" aria-label="([^"]*)"/g)].map(m => m[1]);

describe('the button of the travel bar', () => {
  it('has an icon for each means of travel that every game system begins with', () => { for (const m of RULES.means) expect(signOf(m), m.name).toMatch(/^<svg.*<path d="M/); });
  it('has the name alone for one of the GM\'s own, or one under another name', () => { expect(signOf(turtle)).toBe(''); expect(signOf({ ...FLY, name: 'By griffon' })).toBe(''); expect(signOf({ ...turtle, name: 'On foot' })).toBe(''); });
  it('names the pace where there is one to choose', () => { expect(byNow(FOOT, 2)).toContain('<small>Fast</small>'); expect(byNow(SHIP, 2)).not.toContain('<small>'); });
  it('says it in words, and the pace only when it is not Normal', () => { expect([toldNow(FOOT, 1), toldNow(FOOT, 0), toldNow(FLY, 2), toldNow(SHIP, 2)]).toEqual(['Travel: on foot', 'Travel: on foot, slow', 'Travel: flying, fast', 'Travel: by ship']); });
  it('takes a name for a name', () => { expect(byNow(turtle, 1) + waysOf([turtle], 'x1', 1)).not.toContain('<giant>'); });
});
describe('its menu', () => {
  const all = [FOOT, SHIP, turtle];
  it('has a row for each, with Slow before the name and Fast after it', () => {
    const rows = waysOf(all, 'foot', 1).split('<div class="way').slice(1); expect(rows).toHaveLength(3);
    expect(rows.map(r => [...r.matchAll(/data-way="(\d)" data-at="(\d)"/g)].map(m => m[1] + m[2]))).toEqual([['00', '01', '02'], ['11'], ['20', '21', '22']]);
  });
  it('marks one choice, and a ship\'s whatever the pace was', () => { expect([0, 1, 2].map(p => pressed(waysOf(all, 'foot', p)))).toEqual([['On foot, Slow'], ['On foot, Normal'], ['On foot, Fast']]); expect([0, 1, 2].map(p => pressed(waysOf(all, 'ship', p)))).toEqual([['By ship'], ['By ship'], ['By ship']]); });
});
describe('the arrow keys in a menu', () => {
  const rows = [[0, 1, 2], [1], [0, 1, 2]];
  it('go across a row and stop at its ends', () => { expect(stepTo('ArrowRight', { row: 0, at: 1 }, rows)).toEqual({ row: 0, at: 2 }); expect(stepTo('ArrowRight', { row: 0, at: 2 }, rows)).toEqual({ row: 0, at: 2 }); expect(stepTo('ArrowLeft', { row: 1, at: 1 }, rows)).toEqual({ row: 1, at: 1 }); });
  it('go from row to row, by the name where there is no pace', () => { expect(stepTo('ArrowDown', { row: 0, at: 2 }, rows)).toEqual({ row: 1, at: 1 }); expect(stepTo('ArrowDown', { row: 1, at: 1 }, rows)).toEqual({ row: 2, at: 1 }); expect(stepTo('ArrowDown', { row: 2, at: 0 }, rows)).toEqual({ row: 2, at: 0 }); expect(stepTo('ArrowUp', { row: 0, at: 0 }, rows)).toEqual({ row: 0, at: 0 }); });
  it('leave every other key alone', () => { for (const k of ['Enter', 'Tab', 'a', ' ']) expect(stepTo(k, { row: 0, at: 1 }, rows)).toBeUndefined(); });
});
