import { describe, expect, it } from 'vitest';
import { stripOf } from '../src/map/strip';

const end = (k: number, small = false) => /^M(\S+) 0V(\S+)$/.exec(stripOf(k, small).end).slice(1).map(Number);

describe('the stamina bar under the banner of the sky dial', () => {
  it('has one outline, whatever is left', () => { expect(stripOf(.2, false).rim).toBe(stripOf(1, false).rim); expect(stripOf(.2, false)).toMatchObject({ width: 300, height: 31 }); });
  it('is filled from the left, with a line where that ends', () => { expect(end(.5)[0]).toBe(150); expect(end(.25)[0]).toBe(75); expect(stripOf(.25, false).left).toMatch(/^M0 0H75V/); });
  it('follows the lower edge of the banner, which rises in the middle', () => { expect(end(.5)[1]).toBeCloseTo(27.5, 1); expect(end(.01)[1]).toBeGreaterThan(30); expect(end(.25)[1]).toBeCloseTo(end(.75)[1], 1); });
  it('has no line when it is full, and no filling when the party is worn out', () => { expect(stripOf(1, false)).toMatchObject({ left: stripOf(1, false).rim, end: '' }); expect(stripOf(0, false)).toMatchObject({ left: '', end: '' }); });
  it('has a mark for every twentieth between its ends, and none on a phone', () => { expect(stripOf(.5, false).marks.match(/M/g)).toHaveLength(19); expect(stripOf(.5, false).marks.match(/v-11/g)).toHaveLength(3); expect(stripOf(.5, true).marks).toBe(''); });
  it('takes no level beyond its ends', () => { expect(stripOf(1.3, true)).toEqual(stripOf(1, true)); expect(stripOf(-1, true)).toEqual(stripOf(0, true)); });
});
