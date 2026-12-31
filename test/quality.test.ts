// A slow device gets a less sharp map, a fast one keeps it sharp, and neither sees it swing to and fro.
import { describe, expect, it } from 'vitest';
import { Quality, STEPS } from '../src/map/quality';

/** Lets the map run for some seconds on a device where a frame takes as long as cost says, given the scale. Returns every step taken. */
const run = (q: Quality, seconds: number, cost: (scale: number) => number) => { const steps = [q.step]; for (let t = 0; t < seconds * 1000;) { const ms = cost(q.scale); t += ms; if (q.feed(ms)) steps.push(q.step); } return steps; };
/** A graphics card that takes this long for the whole picture and shows a frame every 16.7 ms at best. */
const card = (full: number) => (scale: number) => Math.max(16.7, full * scale * scale);

describe('the automatic quality', () => {
  it('leaves a fast device alone', () => { expect(run(new Quality(), 600, card(9))).toEqual([0]); });
  it('leaves a device alone that is only a little slow', () => { expect(run(new Quality(), 600, () => 22)).toEqual([0]); });
  it('goes down until the map is smooth, and no further', () => {
    const q = new Quality(); expect(run(q, 12, card(48))).toEqual([0, 1, 2]); expect(card(48)(q.scale)).toBeLessThan(26);
  });
  it('comes back up when the view gets lighter', () => {
    const q = new Quality(); run(q, 30, card(60)); expect(q.step).toBeGreaterThan(1); run(q, 120, card(10)); expect(q.step).toBe(0);
  });
  it('tries a step up less and less often where it is too much each time', () => {
    const q = new Quality(), cost = (s: number) => s > .8 ? 40 : 16.7; run(q, 20, cost); const early = run(q, 200, cost).length, late = run(q, 200, cost).length; expect(late).toBeLessThan(early); expect(late).toBeLessThan(5);
  });
  it('makes the map sharp again if less sharpness does not help', () => {
    const q = new Quality(), steps = run(q, 30, () => 33.4); expect(Math.max(...steps)).toBe(STEPS.length - 1); expect(q.step).toBe(0); // a screen or a browser that shows 30 frames a second
    const more = run(q, 1200, () => 33.4).filter(s => s === 1).length; expect(more).toBeLessThan(6); expect(q.step).toBe(0);
  });
  it('stays low where that helps, though it is not enough', () => { const q = new Quality(); run(q, 120, card(200)); expect(q.step).toBe(STEPS.length - 1); });
  it('works on a device so slow that a frame takes a third of a second', () => { const q = new Quality(); run(q, 60, card(330)); expect(q.step).toBe(STEPS.length - 1); });
  it('is not misled by a hitch now and then, nor by the map having been hidden', () => {
    const q = new Quality(); let n = 0; expect(run(q, 300, () => ++n % 50 ? 16.7 : 180)).toEqual([0]); for (let i = 0; i < 20; i++) { expect(q.feed(60_000)).toBe(false); expect(run(q, 1.5, card(9))).toEqual([0]); }
  });
  it('goes no lower than it may', () => { const q = new Quality(2); run(q, 60, card(200)); expect(q.step).toBe(2); });
  it('starts sharp again when it is switched off and on', () => { const q = new Quality(); run(q, 30, card(200)); q.reset(); expect(q.scale).toBe(1); });
});
