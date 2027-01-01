// A party's note is written by the plugin and by hand alike, so both must read the same.
import { describe, expect, it } from 'vitest';
import { POINTY } from '../src/generator/hex';
import { partyOf, same, stepOf, type State } from '../src/party/journey';
import { afresh, company, entryOf, lineOf } from '../src/party/roster';

const { hexOf, num } = POINTY;
describe('the number of a hex', () => {
  it('names the hex it was printed on, also west and north of the first map', () => { for (const h of [[0, 0], [15, 3], [-4, 12], [43, 51], [-66, -104], [5, -78]] as [number, number][]) expect(hexOf(num(...h))).toEqual(h); });
  it('is read when the note holds a plain number, which has lost its first zeros', () => { expect(hexOf(1503)).toEqual([15, 3]); expect(hexOf(312)).toEqual([3, 12]); });
  it('is the same with and without quotes when it is negative', () => { for (const [plain, quoted, hex] of [[-412, '-0412', [-4, 12]], [-103, '-0103', [-1, 3]], [-900, '-0900', [-9, 0]], [-4104, '-4104', [-41, 4]]] as const) { expect(hexOf(plain)).toEqual(hex); expect(hexOf(quoted)).toEqual(hex); } });
  it('is nothing for anything else', () => { for (const t of ['', null, undefined, '15', 'north', '9999', '15,03', -9999, -4.12, NaN]) expect(hexOf(t)).toBeNull(); });
});

describe('skis', () => {
  const S = { q: 1, r: 2, t: 9, pace: 2, mode: 'foot', wild: 7 } as State;
  it('are kept with the party, and Undo leaves them alone', () => { expect(partyOf({ ...S, skis: true }).skis).toBe(true); expect(stepOf({ ...S, skis: true })).not.toHaveProperty('skis'); expect(same(S, { ...S, skis: true })).toBe(false); });
  it('leave a journey saved before there were any as it was', () => { expect(same(S, { ...S, skis: undefined })).toBe(true); });
  it('are not handed on to another party', () => { expect(partyOf(afresh({ ...S, skis: true }, [3, 4]))).not.toHaveProperty('skis'); });
});

describe('a ship without a crew', () => {
  const S = { q: 1, r: 2, t: 30, still: 12, mode: 'ship', wild: 7 } as State;
  it('is kept with the party, and Undo leaves it alone', () => { expect(partyOf({ ...S, crew: false }).crew).toBe(false); expect(stepOf({ ...S, crew: false })).not.toHaveProperty('crew'); expect(same(S, { ...S, crew: false })).toBe(false); });
  it('is not handed on to another party, nor are the hours it has rested', () => { const p = partyOf(afresh({ ...S, crew: false }, [3, 4])); expect(p).not.toHaveProperty('crew'); expect(p.still).toBe(30); });
});

describe('a member in a note', () => {
  it('is a link, with a number when there are more', () => {
    expect(entryOf('[[characters/Gibbs|Gibbs]]')).toEqual({ link: 'characters/Gibbs', name: 'Gibbs', count: 1 });
    expect(entryOf('[[goblin-warrior|Goblin Warrior ×3]]')).toEqual({ link: 'goblin-warrior', name: 'Goblin Warrior', count: 3 });
  });
  it('may be written in other ways by hand', () => {
    expect(entryOf('[[goblin-warrior]] x4')).toEqual({ link: 'goblin-warrior', name: 'goblin-warrior', count: 4 }); expect(entryOf('[[characters/Gibbs#Sheet]]')).toEqual({ link: 'characters/Gibbs', name: 'Gibbs', count: 1 });
    expect(entryOf('A lost dog')).toEqual({ link: '', name: 'A lost dog', count: 1 }); expect(entryOf('Max 3')).toEqual({ link: '', name: 'Max 3', count: 1 }); expect(entryOf(null)).toBeNull();
  });
  it('is written as it is read', () => { for (const e of [{ link: 'a/B', name: 'B', count: 1 }, { link: 'orc', name: 'Orc', count: 12 }, { link: '', name: 'A lost dog', count: 2 }]) expect(entryOf(lineOf(e))).toEqual(e); });
  it('is named with the others in a few words', () => {
    const m = (name: string, count = 1) => ({ name, count }); expect(company([])).toBe('Nobody yet'); expect(company([m('Gibbs')])).toBe('Gibbs'); expect(company([m('Orc', 3), m('Ogre')])).toBe('3 × Orc and Ogre'); expect(company([m('A'), m('B'), m('C'), m('D')])).toBe('A, B and 2 more');
  });
});
