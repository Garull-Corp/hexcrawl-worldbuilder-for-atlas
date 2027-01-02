import { describe, expect, it } from 'vitest';
import { LEAP, RULES, SLOW, SYSTEMS, type Means } from '../src/map/rules';
import { byNow, effectNow, effectsOf, signOf, stepTo, toldNow, waysOf } from '../src/map/travelbar';

const [FOOT, SHIP, FLY] = RULES.means, turtle: Means = { id: 'x1', name: 'Riding a <giant> turtle', miles: 6, hours: 8, where: 'land', paces: true, tires: true };
const ways = (means: Means[], mode: string, pace: number, free = false) => waysOf({ free, means }, mode, pace), pressed = (html: string) => [...html.matchAll(/aria-pressed="true" aria-label="([^"]*)"/g)].map(m => m[1]);

describe('the button of the travel bar', () => {
  it('has an icon for each means of travel that every game system begins with', () => { for (const m of RULES.means) expect(signOf(m), m.name).toMatch(/^<svg.*<path d="M/); });
  it('has the name alone for one of the GM\'s own, or one under another name', () => { expect(signOf(turtle)).toBe(''); expect(signOf({ ...FLY, name: 'By griffon' })).toBe(''); expect(signOf({ ...turtle, name: 'On foot' })).toBe(''); });
  it('names the pace where there is one to choose', () => { expect(byNow(FOOT, 2)).toContain('<small>Fast</small>'); expect(byNow(SHIP, 2)).not.toContain('<small>'); });
  it('says it in words, and the pace only when it is not Normal', () => { expect([toldNow(FOOT, 1), toldNow(FOOT, 0), toldNow(FLY, 2), toldNow(SHIP, 2)]).toEqual(['Travel: on foot', 'Travel: on foot, slow', 'Travel: flying, fast', 'Travel: by ship']); });
  it('takes a name for a name', () => { expect(byNow(turtle, 1) + ways([turtle], 'x1', 1)).not.toContain('<giant>'); });
});
describe('its menu', () => {
  const all = [FOOT, SHIP, turtle];
  it('has a row for each, with Slow before the name and Fast after it', () => {
    const rows = ways(all, 'foot', 1).split('<div class="way').slice(2); expect(rows).toHaveLength(3);
    expect(rows.map(r => [...r.matchAll(/data-way="(\w+)" data-at="(\d)"/g)].map(m => m[1] + m[2]))).toEqual([['foot0', 'foot1', 'foot2'], ['ship1'], ['x10', 'x11', 'x12']]);
  });
  it('marks one choice, and a ship\'s whatever the pace was', () => { expect([0, 1, 2].map(p => pressed(ways(all, 'foot', p)))).toEqual([['On foot, Slow'], ['On foot, Normal'], ['On foot, Fast']]); expect([0, 1, 2].map(p => pressed(ways(all, 'ship', p)))).toEqual([['By ship'], ['By ship'], ['By ship']]); });
});
describe('Free, in the menu', () => {
  const first = (html: string) => html.split('<div class="way')[1];
  it('comes first in every game system, and a click on its name is Fast', () => { for (const { rules } of Object.values(SYSTEMS)) expect([...first(waysOf(rules, 'foot', 1)).matchAll(/data-way="([^"]+)" data-at="(\d)"/g)].map(m => m[1] + m[2])).toEqual(['free:slow0', 'free:fast1', 'free:fast2']); });
  it('marks one choice, whatever the pace of the others is', () => { for (const p of [0, 1, 2]) expect([SLOW, LEAP].map(m => pressed(ways([FOOT, SHIP], m.id, p)))).toEqual([['Free, Slow'], ['Free, Fast']]); expect(first(ways([FOOT], 'foot', 1))).not.toContain('aria-pressed="true"'); });
  it('has no row where all travel is free', () => { expect(ways([FOOT], 'foot', 1, true)).not.toContain('free:'); });
  it('is named with its pace and an icon', () => { expect([toldNow(SLOW, 2), toldNow(LEAP, 0)]).toEqual(['Travel: free, slow', 'Travel: free, fast']); expect(byNow(SLOW, 2)).toMatch(/<svg.*<small>Slow</); });
  it('tells what its own two paces do, and not what those of the rules do', () => { const told = effectsOf(RULES, LEAP, 1); expect([...told.matchAll(/<p( class="is")?><b>(\w+)/g)].map(m => m[2] + (m[1] ? '!' : ''))).toEqual(['Slow', 'Fast!']); expect(told).not.toMatch(/Stealth|Perception/); expect(effectNow(RULES, LEAP, 1)).toContain('at once'); expect(effectNow(RULES, SHIP, 2)).toBe(''); });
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
