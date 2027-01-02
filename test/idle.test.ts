// At rest the map is drawn about 20 times a second, and at the first touch as often as the screen shows a picture.
import { describe, expect, it } from 'vitest';
import { Idle, arrived } from '../src/map/idle';

/** How many frames are drawn from one moment to another on a screen of so many pictures a second. */
const frames = (i: Idle, hz: number, from: number, to: number, falling = false) => { let n = 0; for (let k = 0; from + k * 1000 / hz < to; k++) if (i.due(from + k * 1000 / hz, falling)) n++; return n; };

describe('the map at rest', () => {
  it.each([60, 75, 120, 144, 165, 240])('is drawn about 20 times a second on a screen of %i', hz => { const n = frames(new Idle(), hz, 5000, 15000) / 10; expect(n).toBeGreaterThan(17); expect(n).toBeLessThan(21); });
  it.each([60, 75, 120, 144, 165, 240])('is drawn about 30 times a second while rain falls close by, on a screen of %i', hz => { const n = frames(new Idle(), hz, 5000, 15000, true) / 10; expect(n).toBeGreaterThan(24); expect(n).toBeLessThan(32); });
  it('draws every frame of a screen or device slower than that', () => { expect(frames(new Idle(), 15, 5000, 15000)).toBe(150); });
  it('draws at the very next refresh once something moves', () => { const i = new Idle(); expect(i.due(5000)).toBe(true); expect(i.due(5006)).toBe(false); i.wake(5007); expect(i.due(5012)).toBe(true); expect(i.due(5018)).toBe(true); });
  it('keeps to full speed for a second after the last movement', () => { const i = new Idle(); i.wake(5000); i.wake(5500); expect(i.resting(6499)).toBe(false); expect(i.resting(6500)).toBe(true); });
});

describe('the camera', () => {
  const goal = { x: 100, z: -50, d: 500, yaw: .3, tilt: .7 };
  it('has arrived where it was going', () => { expect(arrived({ ...goal, x: 100.01 }, goal)).toBe(true); });
  it.each(['x', 'z', 'd', 'yaw', 'tilt'] as const)('has not while its %s is still on the way', k => { expect(arrived({ ...goal, [k]: goal[k] + (k === 'yaw' || k === 'tilt' ? .01 : 1) }, goal)).toBe(false); });
  it('always gets there', () => { const cam = { ...goal, x: 9000, d: 130 }; let t = 0; for (; !arrived(cam, goal) && t < 10; t += 1 / 60) for (const k of ['x', 'd'] as const) cam[k] += (goal[k] - cam[k]) * (1 - Math.exp(-7 / 60)); expect(t).toBeLessThan(2); });
});
