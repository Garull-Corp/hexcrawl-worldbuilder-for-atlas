// The calendar of a world: its weekdays, weeks, months, moons and seasons, and which date a day of the journey is. It belongs to the world and not to a journey, so all parties share it and Undo leaves it alone. No DOM.

/** days: how many the month has. */
export interface Month { name: string; days: number }
/** cycle: the days from one full moon to the next. phase: where in that it is on day 1, from 0 (new) by .5 (full) to 1. */
export interface Moon { name: string; color: string; cycle: number; phase: number }
/** month, day: when it begins, with months counted from 0 and days from 1. */
export interface Season { name: string; month: number; day: number }
/** on: whether dates are shown at all. weeks: the names of the weeks in a month, each of which may be empty. era: what stands after the year. first: the date of day 1, with months and weekdays counted from 0. */
export interface Calendar { on: boolean; weekdays: string[]; weeks: string[]; months: Month[]; era: string; first: { day: number; month: number; year: number; weekday: number }; moons: Moon[]; seasons: Season[] }
/** Where the calendar of the world on screen is kept. now: also one that is switched off. */
export interface Almanac { readonly now: Calendar | undefined; set(c: Calendar): void }
/** One that is forgotten with the map. */
export const looseAlmanac = (): Almanac => { let now: Calendar | undefined; return { get now() { return now; }, set(c) { now = c; } }; };

/** The least and the most there can be of each. */
export const LIMITS = { weekdays: [1, 20], weeks: [1, 12], months: [1, 30], days: [1, 400], year: [-999_999, 999_999], cycle: [1, 1000], moons: [0, 4], seasons: [0, 8] } as const;
export const LONGEST = 30;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], COLORS = ['#f7f0d2', '#c9d8ee', '#e8b0a0', '#b9d8b0'];

const held = (n: number, [least, most]: readonly [number, number]) => Math.min(most, Math.max(least, n)), whole = (n: number, within: readonly [number, number]) => held(Math.round(n), within), mod = (a: number, n: number) => ((a % n) + n) % n;
export const weekdayName = (i: number) => `Day ${i + 1}`, monthName = (i: number) => `Month ${i + 1}`;
export const newMoon = (i: number): Moon => ({ name: i ? `Moon ${i + 1}` : 'Moon', color: COLORS[i % COLORS.length], cycle: 28, phase: .5 });

/** What a GM begins with: 12 months of 4 weeks of 7 days, one moon and four seasons. */
export const plainCalendar = (): Calendar => ({
  on: true, weekdays: [...WEEKDAYS], weeks: ['', '', '', ''], months: MONTHS.map(name => ({ name, days: 28 })), era: '', first: { day: 1, month: 0, year: 1, weekday: 0 }, moons: [newMoon(0)],
  seasons: [['Spring', 2], ['Summer', 5], ['Autumn', 8], ['Winter', 11]].map(([name, month]) => ({ name: name as string, month: month as number, day: 1 })),
});

/** The same calendar with every date in it one that exists. */
function sound(c: Calendar): Calendar {
  const on = <T extends { month: number; day: number }>(d: T): T => { const month = whole(d.month, [0, c.months.length - 1]); return { ...d, month, day: whole(d.day, [1, c.months[month].days]) }; };
  return { ...c, first: { ...on(c.first), weekday: whole(c.first.weekday, [0, c.weekdays.length - 1]) }, seasons: c.seasons.map(on) };
}
const sized = <T>(list: T[], n: number, more: (i: number) => T) => list.length >= n ? list.slice(0, n) : [...list, ...Array.from({ length: n - list.length }, (_, i) => more(list.length + i))];
/** The shape of the year is another one. Months as long as their weeks made them stay so; one that was given a length of its own keeps it. */
export function shaped(c: Calendar, what: 'weekdays' | 'weeks' | 'months', n: number): Calendar {
  if (!Number.isFinite(n)) return c; n = whole(n, LIMITS[what]); const was = c.weekdays.length * c.weeks.length; let next = c;
  if (what === 'weekdays') next = { ...c, weekdays: sized(c.weekdays, n, weekdayName) }; else if (what === 'weeks') next = { ...c, weeks: sized(c.weeks, n, () => '') };
  const long = next.weekdays.length * next.weeks.length; next = { ...next, months: next.months.map(m => m.days === was ? { ...m, days: long } : m) };
  return sound(what === 'months' ? { ...next, months: sized(next.months, n, i => ({ name: monthName(i), days: long })) } : next);
}

type Path = (string | number)[];
/** One value of it is another, as somebody typed it. What cannot be is left as it was, and a number is brought within its limits. */
export function withValue(c: Calendar, path: Path, value: string): Calendar {
  const next = structuredClone(c), last = path.at(-1), at = path.slice(0, -1).reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], next) as Record<string, unknown> | undefined; if (!at || !(last in at)) return c;
  if (typeof at[last] === 'number') {
    const n = value.trim() ? Number(value.trim().replace(',', '.').replace('−', '-')) : NaN; if (!Number.isFinite(n)) return c;
    at[last] = last === 'cycle' ? held(Math.round(n * 1000) / 1000, LIMITS.cycle) : last === 'phase' ? mod(n, 1) : last === 'year' ? whole(n, LIMITS.year) : last === 'days' ? whole(n, LIMITS.days) : Math.round(n);
  } else {
    const text = value.replace(/\s+/g, ' ').trim().slice(0, LONGEST); if (!text && path[0] !== 'weeks' && path[0] !== 'era') return c; if (last === 'color' && !/^#[0-9a-f]{6}$/i.test(text)) return c; at[last] = text;
  }
  return sound(next);
}

/** What was kept, made whole again where somebody has changed it by hand. */
export function calendarOf(saved: unknown): Calendar | undefined {
  if (!saved || typeof saved !== 'object') return undefined; const s = saved as Record<string, unknown>, usual = plainCalendar();
  const list = (v: unknown, of: readonly [number, number]) => Array.isArray(v) && v.length >= of[0] ? v.slice(0, of[1]) as unknown[] : null, part = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const text = (v: unknown, or: string) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, LONGEST) || or : or, num = (v: unknown, or: number) => typeof v === 'number' && Number.isFinite(v) ? v : or;
  const first = part(s.first);
  return sound({
    on: s.on === true, era: text(s.era, ''), weekdays: list(s.weekdays, LIMITS.weekdays)?.map((v, i) => text(v, weekdayName(i))) ?? usual.weekdays, weeks: list(s.weeks, LIMITS.weeks)?.map(v => text(v, '')) ?? usual.weeks,
    months: list(s.months, LIMITS.months)?.map((v, i) => ({ name: text(part(v).name, monthName(i)), days: whole(num(part(v).days, 28), LIMITS.days) })) ?? usual.months,
    first: { day: num(first.day, 1), month: num(first.month, 0), year: whole(num(first.year, 1), LIMITS.year), weekday: num(first.weekday, 0) },
    moons: (list(s.moons, LIMITS.moons) ?? []).map((v, i) => { const m = part(v), or = newMoon(i), color = text(m.color, ''); return { name: text(m.name, or.name), color: /^#[0-9a-f]{6}$/i.test(color) ? color : or.color, cycle: held(num(m.cycle, 28), LIMITS.cycle), phase: mod(num(m.phase, .5), 1) }; }),
    seasons: (list(s.seasons, LIMITS.seasons) ?? []).map((v, i) => ({ name: text(part(v).name, `Season ${i + 1}`), month: num(part(v).month, 0), day: num(part(v).day, 1) })),
  });
}
/** The calendar dates are told by, or nothing while there is none or it is switched off. */
export const inUse = (a: Almanac | undefined) => { const c = a?.now; return c?.on ? c : undefined; };

/* ---------- dates ---------- */
/** month, weekday, week: counted from 0. */
export interface When { day: number; month: number; year: number; weekday: number; week: number }
/** n: the day of the journey, from 1, as the clock counts it. */
export function dateOf(c: Calendar, n: number): When {
  const long = c.months.reduce((all, m) => all + m.days, 0), from = c.months.slice(0, c.first.month).reduce((all, m) => all + m.days, 0) + c.first.day - 1 + n - 1;
  let left = mod(from, long), month = 0; while (left >= c.months[month].days) left -= c.months[month++].days;
  return { day: left + 1, month, year: c.first.year + Math.floor(from / long), weekday: mod(c.first.weekday + n - 1, c.weekdays.length), week: Math.floor(left / c.weekdays.length) };
}
/** "14 March" */
export const shortDate = (c: Calendar, n: number) => { const d = dateOf(c, n); return `${d.day} ${c.months[d.month].name}`; };
/** "Monday, 14 March 1492 DR" */
export const longDate = (c: Calendar, n: number) => { const d = dateOf(c, n); return `${c.weekdays[d.weekday]}, ${d.day} ${c.months[d.month].name} ${d.year}${c.era && ` ${c.era}`}`; };
/** A day within a sentence: its date, or else its number. */
export const dayTold = (c: Calendar | undefined, n: number) => c ? shortDate(c, n) : `day ${n}`;
/** The same where it stands for itself, and with all there is to it. */
export const dayNamed = (c: Calendar | undefined, n: number) => c ? longDate(c, n) : `Day ${n}`;
/** The name of the week in its month, where it has one. */
export const weekOf = (c: Calendar, n: number) => c.weeks[dateOf(c, n).week] ?? '';
/** The season of that day: the last one that has begun, be it in the year before. */
export function seasonOf(c: Calendar, n: number): string {
  const { month, day } = dateOf(c, n), all = [...c.seasons].sort((a, b) => a.month - b.month || a.day - b.day); return (all.findLast(s => s.month < month || s.month === month && s.day <= day) ?? all.at(-1))?.name ?? '';
}

/* ---------- moons ---------- */
export const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
/** Where a moon is in its cycle on that day, from 0 (new) by .5 (full) to 1. */
export const phaseOf = (m: Moon, n: number) => mod(m.phase + (n - 1) / m.cycle, 1);
/** What that is called. New, full and the quarters last a single day each, and the rest of the cycle lies between them. */
export function phaseName(m: Moon, n: number): string {
  const p = phaseOf(m, n) * 4, near = Math.round(p), off = (p - near) / 4, half = Math.min(.5 / m.cycle, .0625); return PHASES[off >= -half - 1e-9 && off < half - 1e-9 ? near % 4 * 2 : Math.floor(p) * 2 + 1];
}
/** The lit part of a moon of radius r around 0, as a path. It waxes from the right. */
export function litPath(p: number, r: number): string {
  const c = Math.cos(p * 2 * Math.PI), rx = +(Math.abs(c) * r).toFixed(2), waxing = p < .5; return `M0-${r}A${r} ${r} 0 0 ${waxing ? 1 : 0} 0 ${r}A${rx} ${r} 0 0 ${waxing === c > 0 ? 0 : 1} 0-${r}z`;
}
/** All there is to say of a day beside its date, line by line. */
export const aboutDay = (c: Calendar, n: number) => [[weekOf(c, n), seasonOf(c, n)].filter(Boolean).join(', '), ...c.moons.map(m => `${m.name}: ${phaseName(m, n).toLowerCase()}`)].filter(Boolean);
