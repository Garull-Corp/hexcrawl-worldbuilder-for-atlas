import { describe, expect, it } from 'vitest';
import { camped, clock, idled, owed, sailed, saveDC, spanAt, stamina, walk, worn, type Walk } from '../src/map/clock';
import { RULES } from '../src/map/rules';

// Light from 05:30 on even days and 05:00 on odd ones, dark from 21:00 and 21:30.
const hours = { sunup: (d: number) => d % 2 ? 5 : 5.5, sundown: (d: number) => d % 2 ? 21.5 : 21 };

describe('the day and the night', () => {
  it('finds the day the clock is in', () => { expect(spanAt(24 + 13.25, hours)).toEqual({ night: false, from: 29, to: 45.5, gone: .5 }); });
  it('keeps one night whole across midnight', () => {
    const late = spanAt(23, hours), early = spanAt(24 + 3, hours); expect(late).toMatchObject({ night: true, from: 21, to: 29 }); expect(early).toMatchObject({ night: true, from: 21, to: 29 });
    expect(late.gone).toBeCloseTo(.25); expect(early.gone).toBeCloseTo(.75);
  });
  it('turns at the very minute of sunrise and sunset', () => {
    expect(spanAt(5.5, hours)).toMatchObject({ night: false, gone: 0 }); expect(spanAt(5.49, hours).night).toBe(true);
    expect(spanAt(21, hours)).toMatchObject({ night: true, gone: 0 }); expect(spanAt(20.99, hours).night).toBe(false);
  });
  it('has a night before the first morning', () => { expect(spanAt(2, hours)).toMatchObject({ night: true, to: 5.5 }); });
  it('leaves no gap between one span and the next', () => { let t = 8; for (let i = 0; i < 20; i++) { const s = spanAt(t, hours), n = spanAt(s.to, hours); expect(n.from).toBeCloseTo(s.to); expect(n.night).toBe(!s.night); t = s.to; } });
  it('rounds the last seconds of a day into the next', () => { expect(clock(23.999)).toEqual({ day: 2, time: '00:00' }); });
});

describe('a long walk', () => {
  const dawn = { t: 8, walked: 0, rested: 8, pushed: 0 }, legs = [2, 2, 2, 2, 2, 2];
  it('goes straight on through the evening, with a save for every hour once worn out', () => { const w = walk(dawn, legs, false); expect(w).toEqual({ t: 20, walked: 12, rested: 8, pushed: 4, still: 20 }); expect(saveDC(w)).toBe(15); });
  it('rests when worn out if asked to, and only once a long rest is allowed again', () => { expect(walk(dawn, legs, true)).toEqual({ t: 36, walked: 4, rested: 32, pushed: 0, still: 36 }); });
  it('rests at once when 16 hours have gone by', () => { expect(camped({ t: 30, walked: 20, rested: 8, pushed: 4 })).toEqual({ t: 38, walked: 0, rested: 38, pushed: 0, still: 38 }); });
  it('empties the stamina bar in eight hours, and never past the end', () => { expect([0, 2, 4, 8, 11].map(walked => stamina({ walked }))).toEqual([1, .75, .5, 0, 0]); });
  it('is worn out at the eighth hour, whatever the pace that led there', () => { for (const [h, n] of [[8 / 3, 3], [2, 4], [1.6, 5]]) { const a = Array(n).fill(h); expect(worn(walk(dawn, a.slice(1), false))).toBe(false); expect(worn(walk(dawn, a, false))).toBe(true); } });
  it('finishes a leg it has begun without a save, and makes up for it before the next', () => { const w = walk({ ...dawn, walked: 7 }, [2], false); expect(w).toMatchObject({ walked: 9, pushed: 0 }); expect(owed(w, 2)).toBe(3); expect(walk(w, [2], false).pushed).toBe(3); });
  it('asks for DC 11 first, and 1 more for each hour', () => { let w = walk(dawn, [2, 2, 2, 2], false); const asked = []; for (let i = 0; i < 3; i++) { asked.push([saveDC(w), owed(w, 8 / 3)]); w = walk(w, [8 / 3], false); } expect(asked).toEqual([[11, 2], [13, 3], [16, 3]]); });
  it('asks for as many saves in the same hours, whatever the size of a hex', () => { // 12 hours at a normal pace, in hexes of 1, 2, 3, 6 and 12 miles
    for (const mi of [1, 2, 3, 6, 12]) { const w = walk(dawn, Array(36 / mi).fill(mi / 3), false); expect(w.walked).toBeCloseTo(12); expect([mi, w.pushed, saveDC(w) - 1]).toEqual([mi, 4, 14]); }
  });
  it('asks for no save where an hour is not yet full', () => { const w = walk(dawn, Array(24).fill(1 / 3), false), asked = []; let v = w; for (let i = 0; i < 6; i++) { asked.push(owed(v, 1 / 3)); v = walk(v, [1 / 3], false); } expect(asked).toEqual([0, 0, 1, 0, 0, 1]); });
});

describe('hours without travel', () => {
  const spent = { t: 16, walked: 8, rested: 8, pushed: 0, still: 16 }, often = { ...RULES, gap: 0 }; // worn out by the first evening
  const voyage = (w: Walk, legs: number, crew = true, r = RULES) => Array(legs).fill(3).reduce((w, h) => sailed(w, h, crew, r), w);
  it('are a long rest when the party waits long enough', () => { const w = idled(spent, 48); expect(w).toMatchObject({ t: 64, walked: 0, pushed: 0 }); expect(worn(w)).toBe(false); });
  it('are a long rest at sea with a crew, counted from hex to hex', () => { expect(worn(voyage(spent, 5))).toBe(true); const w = voyage(spent, 6); expect(w).toMatchObject({ t: 34, walked: 0, rested: 32 }); expect(worn(w)).toBe(false); });
  it('are none at sea without a crew, however long, and cost no stamina either', () => { expect(voyage(spent, 20, false)).toEqual({ ...spent, t: 76, still: 76 }); });
  it('start again once the party has worked the ship, or walked', () => {
    const w = idled(spent, 7, often); expect(idled(sailed(w, 3, false, often), 7, often).walked).toBe(8); expect(idled(walk(w, [1], false, often), 7, often).walked).toBe(9); expect(idled(w, 1, often).walked).toBe(0);
  });
  it('add up, whether waited or sailed', () => { expect(idled(sailed(spent, 5, true, often), 3, often)).toMatchObject({ t: 24, walked: 0, rested: 24 }); });
  it('hold no long rest sooner than 16 hours after the last one, where one a day is asked for', () => { expect(idled(spent, 15.5).walked).toBe(8); expect(idled(spent, 16)).toMatchObject({ t: 32, walked: 0, rested: 32 }); expect(idled(spent, 8, often).walked).toBe(0); });
  it('hold a long rest a day over many days, and leave the next one due when it would be', () => { expect(idled(spent, 100)).toMatchObject({ t: 116, rested: 104 }); expect(idled(idled(spent, 40), 60)).toEqual(idled(spent, 100)); });
  it('are taken off a long rest that is asked for', () => { expect(camped(idled(spent, 5, often), often).t).toBe(24); expect(camped(idled(spent, 13)).t).toBe(32); expect(camped(spent).t).toBe(32); });
  it('take back the saves too, so that the next begins at the first DC', () => { expect(saveDC(idled({ ...spent, walked: 11, pushed: 3 }, 24))).toBe(11); });
  it('count from now for a party saved before they were counted', () => { const { still, ...old } = spent; expect(idled(old, 7, often).walked).toBe(8); expect(idled(old, 8, often).walked).toBe(0); });
  it('move the clock and nothing else when they are few', () => { expect(idled(spent, 1)).toEqual({ ...spent, t: 17 }); });
});
