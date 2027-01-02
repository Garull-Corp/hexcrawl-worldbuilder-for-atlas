import { describe, expect, it } from 'vitest';
import { RULES, SYSTEMS, type Means } from '../src/map/rules';
import { byNow, effectsOf, signOf, stepTo, toldNow, waysOf } from '../src/map/travelbar';

const [FOOT, SHIP, FLY] = RULES.means, turtle: Means = { id: 'x1', name: 'Riding a <giant> turtle', miles: 6, hours: 8, where: 'land', paces: true, tires: true };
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
describe('what the paces do, under the menu', () => {
  const named = (html: string) => [...html.matchAll(/<p( class="is")? id="does-(\d)"><b>(\w+)/g)].map(m => m[3] + (m[1] ? '!' : ''));
  it('is told for each, with the one in use marked', () => { expect([0, 1, 2].map(p => named(effectsOf(RULES, FOOT, p)))).toEqual([['Slow!', 'Normal', 'Fast'], ['Slow', 'Normal!', 'Fast'], ['Slow', 'Normal', 'Fast!']]); });
  it('marks none for what has one speed', () => { expect(named(effectsOf(RULES, SHIP, 2))).toEqual(['Slow', 'Normal', 'Fast']); });
  it('leaves out what has no text, and is not there where nothing is told', () => {
    expect(named(effectsOf(SYSTEMS.dnd2014.rules, FOOT, 1))).toEqual(['Slow', 'Fast']); for (const r of [SYSTEMS.generic.rules, { ...RULES, paceEffects: false }, { ...RULES, free: true }, { ...RULES, means: [SHIP] }, { ...SYSTEMS.generic.rules, paceEffects: true }]) expect(effectsOf(r, r.means[0], 1)).toBe('');
  });
  it('takes a text for a text', () => { expect(effectsOf({ ...RULES, paceTexts: { slow: '<i>x', normal: '', fast: '' } }, FOOT, 1)).not.toContain('<i>'); });
});
describe('the arrow keys in a menu', () => {
  const rows = [[0, 1, 2], [1], [0, 1, 2]];
  it('go across a row and stop at its ends', () => { expect(stepTo('ArrowRight', { row: 0, at: 1 }, rows)).toEqual({ row: 0, at: 2 }); expect(stepTo('ArrowRight', { row: 0, at: 2 }, rows)).toEqual({ row: 0, at: 2 }); expect(stepTo('ArrowLeft', { row: 1, at: 1 }, rows)).toEqual({ row: 1, at: 1 }); });
  it('go from row to row, by the name where there is no pace', () => { expect(stepTo('ArrowDown', { row: 0, at: 2 }, rows)).toEqual({ row: 1, at: 1 }); expect(stepTo('ArrowDown', { row: 1, at: 1 }, rows)).toEqual({ row: 2, at: 1 }); expect(stepTo('ArrowDown', { row: 2, at: 0 }, rows)).toEqual({ row: 2, at: 0 }); expect(stepTo('ArrowUp', { row: 0, at: 0 }, rows)).toEqual({ row: 0, at: 0 }); });
  it('leave every other key alone', () => { for (const k of ['Enter', 'Tab', 'a', ' ']) expect(stepTo(k, { row: 0, at: 1 }, rows)).toBeUndefined(); });
});
