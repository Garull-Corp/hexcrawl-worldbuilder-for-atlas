import { describe, expect, it } from 'vitest';
import { aboutDay, calendarOf, dateOf, dayNamed, dayTold, inUse, litPath, longDate, phaseName, phaseOf, plainCalendar, seasonOf, shaped, shortDate, weekOf, withValue } from '../src/party/calendar';
import type { Calendar, Moon } from '../src/party/calendar';

const cal = (more: Partial<Calendar> = {}): Calendar => ({ ...plainCalendar(), ...more });

describe('dates', () => {
  it('begin with that of day 1 and go on through months and years', () => {
    const c = cal({ first: { day: 27, month: 11, year: 1492, weekday: 5 }, era: 'DR' });
    expect([1, 2, 3, 30].map(n => longDate(c, n))).toEqual(['Saturday, 27 December 1492 DR', 'Sunday, 28 December 1492 DR', 'Monday, 1 January 1493 DR', 'Sunday, 28 January 1493 DR']);
    expect(shortDate(c, 31)).toBe('1 February');
  });
  it('follow months of any length, and years far away', () => {
    const c = cal({ weekdays: ['A', 'B', 'C'], months: [{ name: 'Long', days: 31 }, { name: 'Feast', days: 1 }, { name: 'Short', days: 5 }], first: { day: 1, month: 0, year: -1, weekday: 2 } });
    expect(dateOf(c, 32)).toEqual({ day: 1, month: 1, year: -1, weekday: 0, week: 0 }); expect(shortDate(c, 33)).toBe('1 Short'); expect(dateOf(c, 38)).toMatchObject({ day: 1, month: 0, year: 0 });
    expect(dateOf(c, 37 * 5000 + 1)).toMatchObject({ day: 1, month: 0, year: 4999 });
    let was = dateOf(c, 1); for (let n = 2; n < 200; n++) { const now = dateOf(c, n); expect(now.weekday).toBe((was.weekday + 1) % 3); expect(now.day === was.day + 1 || now.day === 1 && was.day === c.months[was.month].days).toBe(true); was = now; }
  });
  it('are told as the number of the day without a calendar', () => {
    expect(dayTold(undefined, 5)).toBe('day 5'); expect(dayNamed(undefined, 5)).toBe('Day 5'); expect(dayTold(cal(), 5)).toBe('5 January'); expect(inUse({ now: cal({ on: false }), set() {} })).toBeUndefined(); expect(inUse(undefined)).toBeUndefined();
  });
  it('have the week of the month and the season, also that of the year before', () => {
    const c = cal({ weeks: ['First', '', 'Third', 'Last'] }); expect([1, 7, 8, 15, 28].map(n => weekOf(c, n))).toEqual(['First', 'First', '', 'Third', 'Last']);
    expect([1, 57, 28 * 5 + 1, 28 * 11 + 1].map(n => seasonOf(c, n))).toEqual(['Winter', 'Spring', 'Summer', 'Winter']); expect(seasonOf(cal({ seasons: [] }), 1)).toBe('');
    expect(weekOf(withValue(c, ['months', 0, 'days'], '31'), 30)).toBe(''); expect(aboutDay(c, 1)).toEqual(['First, Winter', 'Moon: full moon']);
  });
});

describe('the shape of the year', () => {
  it('lays out the months, but for those with a length of their own', () => {
    const c = shaped(withValue(cal(), ['months', 1, 'days'], '31'), 'weekdays', 10); expect(c.weekdays.slice(6)).toEqual(['Sunday', 'Day 8', 'Day 9', 'Day 10']); expect(c.months.slice(0, 3).map(m => m.days)).toEqual([40, 31, 40]);
    expect(shaped(c, 'weeks', 3).months[0].days).toBe(30); expect(shaped(c, 'months', 13).months.at(-1)).toEqual({ name: 'Month 13', days: 40 });
  });
  it('leaves no date that is not there', () => {
    const c = cal({ first: { day: 28, month: 11, year: 1, weekday: 6 } }), less = shaped(shaped(c, 'months', 3), 'weekdays', 2); expect(less.first).toEqual({ day: 8, month: 2, year: 1, weekday: 1 }); expect(less.seasons.every(s => s.month < 3)).toBe(true);
    expect(shaped(c, 'months', 0).months.length).toBe(1); expect(shaped(c, 'months', NaN)).toBe(c);
  });
});

describe('what the GM types', () => {
  it('is taken within its limits, or not at all', () => {
    const c = cal(); expect(withValue(c, ['weekdays', 0], '  Moon  day ').weekdays[0]).toBe('Moon day'); expect(withValue(c, ['weekdays', 0], ' ')).toBe(c); expect(withValue(c, ['era'], '').era).toBe('');
    expect(withValue(c, ['first', 'day'], '99').first.day).toBe(28); expect(withValue(c, ['first', 'year'], '-40').first.year).toBe(-40); expect(withValue(c, ['first', 'year'], 'x')).toBe(c); expect(withValue(c, ['moons', 0, 'cycle'], '29,53').moons[0].cycle).toBe(29.53);
    expect(withValue(c, ['moons', 3, 'name'], 'None')).toBe(c); expect(c).toEqual(plainCalendar());
  });
  it('is read again as it was kept, and mended where it is broken', () => {
    const c = cal({ era: 'DR' }); expect(calendarOf(JSON.parse(JSON.stringify(c)))).toEqual(c); expect(calendarOf(null)).toBeUndefined(); expect(calendarOf('x')).toBeUndefined();
    const odd = calendarOf({ on: true, weekdays: [], months: [{ name: 7, days: -3 }, null], first: { month: 9, day: 'x' }, moons: [{ cycle: 0, color: 'red' }], seasons: 3 }); expect(odd.weekdays.length).toBe(7); expect(odd.months).toEqual([{ name: 'Month 1', days: 1 }, { name: 'Month 2', days: 28 }]);
    expect(odd.first).toEqual({ day: 1, month: 1, year: 1, weekday: 0 }); expect(odd.moons[0]).toMatchObject({ cycle: 1, color: '#f7f0d2' }); expect(longDate(odd, 3)).toBe('Wednesday, 3 Month 2 1');
  });
});

describe('moons', () => {
  const moon = (cycle: number, phase = 0): Moon => ({ name: 'M', color: '#ffffff', cycle, phase });
  it('go through their phases, with one day each for new, full and the quarters', () => {
    const names = Array.from({ length: 28 }, (_, i) => phaseName(moon(28), i + 1)); expect([0, 7, 14, 21].map(i => names[i])).toEqual(['New moon', 'First quarter', 'Full moon', 'Last quarter']); expect(names[1]).toBe('Waxing crescent'); expect(names[27]).toBe('Waning crescent');
    for (const cycle of [28, 29.53, 17.3]) for (let k = 0; k < 6; k++) { const days = Array.from({ length: Math.ceil(cycle) }, (_, i) => phaseName(moon(cycle), Math.round(k * cycle) + 1 + i)); expect(days.filter(d => d === 'Full moon').length).toBe(1); }
  });
  it('come round again', () => { expect(phaseOf(moon(28, .5), 29)).toBeCloseTo(.5); expect(phaseOf(moon(1000, .9), 201)).toBeCloseTo(.1); });
  it('are lit from the right while they wax', () => {
    expect(litPath(.5, 10)).toBe('M0-10A10 10 0 0 0 0 10A10 10 0 0 0 0-10z'); // all of it
    expect(litPath(0, 10)).toBe('M0-10A10 10 0 0 1 0 10A10 10 0 0 0 0-10z'); // nothing
    expect(litPath(.125, 10)).toBe('M0-10A10 10 0 0 1 0 10A7.07 10 0 0 0 0-10z'); expect(litPath(.375, 10)).toBe('M0-10A10 10 0 0 1 0 10A7.07 10 0 0 1 0-10z'); expect(litPath(.875, 10)).toBe('M0-10A10 10 0 0 0 0 10A7.07 10 0 0 1 0-10z');
  });
});
