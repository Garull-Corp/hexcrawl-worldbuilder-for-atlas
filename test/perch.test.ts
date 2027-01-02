import { describe, expect, it } from 'vitest';
import { perch, type Rect, type Side } from '../src/map/perch';

const room: Rect = { left: 8, top: 8, right: 1272, bottom: 712 }, hexAt = (x: number, y: number): Rect => ({ left: x - 30, right: x + 30, top: y - 20, bottom: y + 20 });
const TAG = { w: 264, h: 130 }, CARD = { w: 312, h: 420 }, up: Side[] = ['above', 'below', 'right', 'left'], aside: Side[] = ['right', 'left', 'above', 'below'];
const meets = (p: { x: number; y: number }, b: { w: number; h: number }, c: Rect) => p.x < c.right && p.x + b.w > c.left && p.y < c.bottom && p.y + b.h > c.top;

describe('the tag and the card of a hex', () => {
  it('stand where they would rather, with the pointer on their hex', () => {
    expect(perch(TAG, hexAt(640, 400), up, room, [])).toEqual({ x: 508, y: 236, side: 'above', tip: [640, 366] });
    expect(perch(CARD, hexAt(640, 360), aside, room, [])).toEqual({ x: 684, y: 150, side: 'right', tip: [684, 360] });
  });
  it('never leave the map, and take another side where there is no room', () => {
    expect(perch(TAG, hexAt(640, 60), up, room, []).side).toBe('below'); expect(perch(CARD, hexAt(1150, 360), aside, room, []).side).toBe('left');
    for (const [x, y] of [[-200, 300], [1500, 300], [600, -300], [600, 1000]]) for (const b of [TAG, CARD]) { const p = perch(b, hexAt(x, y), up, room, []); expect(p.x).toBeGreaterThanOrEqual(8); expect(p.y).toBeGreaterThanOrEqual(8); expect(p.x + b.w).toBeLessThanOrEqual(1272); expect(p.y + b.h).toBeLessThanOrEqual(712); }
  });
  it('slide just past what is in the way, and keep pointing at the hex', () => {
    const dial: Rect = { left: 43, right: 343, top: 16, bottom: 300 }, p = perch(TAG, hexAt(420, 330), up, room, [dial]); expect(p.side).toBe('above'); expect(p.x).toBe(351); expect(p.tip).toEqual([420, 296]); expect(meets(p, TAG, dial)).toBe(false);
  });
  it('cover nothing as long as there is another place', () => {
    const clear: Rect[] = [{ left: 43, right: 343, top: 16, bottom: 290 }, { left: 16, right: 260, top: 640, bottom: 704 }, { left: 970, right: 1206, top: 200, bottom: 704 }];
    for (let x = 60; x < 1230; x += 37) for (let y = 40; y < 700; y += 37) { const p = perch(TAG, hexAt(x, y), up, room, clear); for (const c of clear) expect(meets(p, TAG, c), `${x} ${y}`).toBe(false); }
    for (const [x, y] of [[-300, 300], [-900, 100], [20, 900], [1100, 300]]) { const p = perch({ w: 312, h: 300 }, hexAt(x, y), aside, room, clear); for (const c of clear) expect(meets(p, { w: 312, h: 300 }, c), `${x} ${y}`).toBe(false); }
  });
  it('would rather cover the party than a panel', () => {
    const hex = hexAt(522, 250), places: Rect = { left: 43, right: 343, top: 220, bottom: 286 }, party = { left: 634, right: 686, top: 300, bottom: 700, light: true }; for (const was of ['above', 'below', 'left', 'right'] as Side[]) expect(meets(perch({ w: 312, h: 398 }, hex, aside, room, [places, party], was), { w: 312, h: 398 }, places)).toBe(false);
  });
  it('have no pointer when their hex is out of reach', () => { expect(perch(CARD, hexAt(-400, 360), aside, room, []).tip).toBeNull(); });
  it('stay on their side until another is clearly better', () => {
    const at = (x: number, was?: Side) => perch(CARD, hexAt(x, 360), aside, room, [], was).side; let x = 640; while (at(x) === 'right') x++; expect(at(x, 'right')).toBe('right'); expect(at(x, 'left')).toBe('left'); expect(at(x + 60, 'right')).toBe('left');
  });
});
