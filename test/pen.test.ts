// The hex grid as Atlas has it: read as Atlas reads it, and written back without touching anything else.
import { describe, expect, it } from 'vitest';
import { SCALE } from '../src/map/bridge';
import { ARM, DASH, gridOf, penOf, type Pen } from '../src/map/pen';

describe('the pen of the hex grid', () => {
  it('is what Atlas has set', () => {
    expect(penOf({ visible: false, color: '#ff8800', opacity: .35, lineWidth: 3, lineType: 'dashed' })).toEqual({ on: false, color: '#ff8800', opacity: .35, width: 3, line: 'dashed' });
  });
  it('is Atlas\'s default where nothing sensible is set', () => {
    const plain: Pen = { on: true, color: null, opacity: .5, width: 1, line: 'solid' };
    expect(penOf()).toEqual(plain); expect(penOf({ color: 'red', opacity: NaN, lineType: 'wavy' })).toEqual(plain); expect(penOf({ opacity: 4 }).opacity).toBe(1);
  });
  it('gives back only what was changed', () => {
    expect(gridOf({ on: false })).toEqual({ visible: false }); expect(gridOf({ opacity: 0 })).toEqual({ opacity: 0 });
    expect(gridOf(penOf({ visible: true, color: '#102030', opacity: .2, lineWidth: 2, lineType: 'dotted' }))).toEqual({ visible: true, color: '#102030', opacity: .2, lineWidth: 2, lineType: 'dotted' });
  });
  it('has Atlas\'s dashes and arms', () => { // dashPattern(57.735) and gridMarkerArmLength(100) in Atlas
    expect(DASH.half * 2 * SCALE).toBeCloseTo(18.294, 2); expect(DASH.middle * SCALE).toBeCloseTo((18.294 + 7.049) / 2, 2); expect(ARM * SCALE).toBeCloseTo(8, 5);
  });
});
