// The menu with the world's calendar, which is the same over the 2D map and the 3D one: a switch, and once that is on, what day it is and everything the GM can change about the calendar.
import { LIMITS, LONGEST, aboutDay, inUse, litPath, longDate, newMoon, phaseOf, plainCalendar, shaped, withValue } from '../party/calendar';
import type { Almanac, Calendar, Moon } from '../party/calendar';
import { esc, fill } from './markup';

/** A sheet of a calendar. */
export const SHEET = 'M4 6h16v15H4zM4 10.500h16M8.500 3v5M15.500 3v5M8 14.500h2M14 14.500h2M8 18h2M14 18h2';
const PHASE = [['New', 0], ['Waxing crescent', .125], ['First quarter', .25], ['Waxing gibbous', .375], ['Full', .5], ['Waning gibbous', .625], ['Last quarter', .75], ['Waning crescent', .875]] as const;
/** A small drawing of a moon, whose dark part shows too. */
export const moonIcon = (m: Moon, n: number) => `<svg class="luna" viewBox="-11 -11 22 22" aria-hidden="true"><circle r="10" fill="#3b4760"/><path d="${litPath(phaseOf(m, n), 10)}" fill="${esc(m.color)}"/><circle r="10" fill="none" stroke="#36110d" stroke-width="1.5"/></svg>`;

const text = (at: string, name: string, hint = '') => `<input type="text" data-at="${at}" aria-label="${name}" maxlength="${LONGEST}" autocomplete="off"${hint && ` placeholder="${hint}"`}>`;
const number = (at: string, name: string, [least, most]: readonly [number, number], step = '1') => `<input type="number" data-at="${at}" aria-label="${name}" min="${least}" max="${most}" step="${step}" required>`;
const pick = (at: string, name: string, of: string) => `<select data-at="${at}" data-of="${of}" aria-label="${name}"></select>`;
const size = (what: 'weekdays' | 'weeks' | 'months', name: string) => `<label class="line"><span>${name}</span><input type="number" data-size="${what}" min="${LIMITS[what][0]}" max="${LIMITS[what][1]}" step="1" required></label>`;
const part = (name: string, inside: string) => `<details><summary>${name}</summary>${inside}</details>`, list = (of: string) => `<div data-list="${of}"></div>`, drop = (of: string, i: number, name: string) => `<button type="button" class="drop" data-drop="${of}.${i}" aria-label="Remove this ${name}">×</button>`;
const MARKUP = `<label class="use"><input type="checkbox">Use a calendar</label><div class="all" hidden><div class="today" aria-live="polite"></div>
  ${part('Day 1 of the journey', `<div class="first">${number('first.day', 'Day', LIMITS.days)}${pick('first.month', 'Month', 'months')}${number('first.year', 'Year', LIMITS.year)}</div><label class="line"><span>Weekday</span>${pick('first.weekday', 'Weekday', 'weekdays')}</label><label class="line"><span>After the year</span>${text('era', 'After the year', 'such as DR')}</label>`)}
  ${part('Shape of the year', `${size('weekdays', 'Days in a week')}${size('weeks', 'Weeks in a month')}${size('months', 'Months in a year')}<p>Months take their length from this. One that you give a length of its own keeps it.</p>`)}
  ${part('Names of the days', list('weekdays'))}${part('Names of the weeks', `${list('weeks')}<p>Counted from the first of each month. Leave them empty if weeks have no names.</p>`)}${part('Months', list('months'))}
  ${part('Moons', `${list('moons')}<button type="button" class="hexbtn" data-add="moons">Add a moon</button><p>The dial shows the first one. A cycle runs from one full moon to the next, in days.</p>`)}
  ${part('Seasons', `${list('seasons')}<button type="button" class="hexbtn" data-add="seasons">Add a season</button><p>Each lasts until the next begins. They change neither light nor weather.</p>`)}
  <p>One calendar for this world and all its parties. Undo leaves it as it is.</p></div>`;
/** What stands in each list, line by line. */
const ROWS: Record<string, (i: number) => string> = {
  weekdays: i => `<label class="line"><span>${i + 1}</span>${text(`weekdays.${i}`, `Name of day ${i + 1}`)}</label>`, weeks: i => `<label class="line"><span>${i + 1}</span>${text(`weeks.${i}`, `Name of week ${i + 1}`, 'no name')}</label>`,
  months: i => `<div class="line"><span>${i + 1}</span>${text(`months.${i}.name`, `Name of month ${i + 1}`)}${number(`months.${i}.days`, `Days in month ${i + 1}`, LIMITS.days)}<small>days</small></div>`,
  moons: i => `<div class="thing"><div class="line">${text(`moons.${i}.name`, `Name of moon ${i + 1}`)}<input type="color" data-at="moons.${i}.color" aria-label="Color of moon ${i + 1}">${drop('moons', i, 'moon')}</div><label class="line"><span>Cycle in days</span>${number(`moons.${i}.cycle`, `Cycle of moon ${i + 1} in days`, LIMITS.cycle, 'any')}</label><label class="line"><span>On day 1</span>${pick(`moons.${i}.phase`, `Phase of moon ${i + 1} on day 1`, 'phase')}</label></div>`,
  seasons: i => `<div class="thing"><div class="line">${text(`seasons.${i}.name`, `Name of season ${i + 1}`)}${drop('seasons', i, 'season')}</div><div class="line"><span>Begins on</span>${number(`seasons.${i}.day`, `First day of season ${i + 1}`, LIMITS.days)}${pick(`seasons.${i}.month`, `First month of season ${i + 1}`, 'months')}</div></div>`,
};
const LISTS = ['weekdays', 'weeks', 'months', 'moons', 'seasons'] as const;

/** What the menu asks of the map. day: of the journey, as the clock counts it. changed: the dates are others now, and whatever tells them is to be drawn anew. */
export interface Dated { almanac: Almanac; day: () => number; changed: () => void }
/** Fills the menu and looks after it. What comes back draws it anew: to be called whenever the day may have changed. */
export function almanacMenu(menu: HTMLElement, { almanac, day, changed }: Dated): () => void {
  fill(menu, MARKUP); const tick = menu.querySelector<HTMLInputElement>('.use input'), all = menu.querySelector<HTMLElement>('.all'), today = menu.querySelector('.today'); let drawn: Calendar | undefined, told = '';
  const value = (c: Calendar, at: string) => at.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], c) as string | number;
  const options = (c: Calendar, of: string): [string, number][] => of === 'phase' ? PHASE.map(([name, v]) => [name, v]) : of === 'months' ? c.months.map((m, i) => [m.name, i]) : c.weekdays.map((name, i) => [name, i]);
  const draw = () => {
    const c = inUse(almanac); tick.checked = !!c; all.hidden = !c; if (!c) { drawn = undefined; return; }
    const n = day(), now = `<b>${esc(longDate(c, n))}</b>${aboutDay({ ...c, moons: [] }, n).map(l => `<span>${esc(l)}</span>`).join('')}${c.moons.map(m => `<span>${moonIcon(m, n)}${esc(aboutDay({ ...c, weeks: [], seasons: [], moons: [m] }, n)[0])}</span>`).join('')}`; if (now !== told) { told = now; fill(today, now); }
    if (c === drawn) return; drawn = c;
    // A list is filled anew only when there are more or fewer lines in it. So whoever is typing or pressing something there keeps hold of it.
    for (const of of LISTS) { const el = menu.querySelector<HTMLElement>(`[data-list=${of}]`), many = c[of].length; if (el.childElementCount !== many) fill(el, c[of].map((_, i) => ROWS[of](i)).join('')); }
    for (const el of menu.querySelectorAll<HTMLInputElement>('[data-size]')) el.value = String(c[el.dataset.size as 'weeks'].length);
    for (const el of menu.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-at]')) {
      const now = value(c, el.dataset.at); if (el.localName !== 'select') { el.value = String(now); continue; }
      const offers = options(c, el.dataset.of), is = JSON.stringify(offers); if (el.dataset.is !== is) { el.dataset.is = is; fill(el, offers.map(([name, v]) => `<option value="${v}">${esc(name)}</option>`).join('')); }
      el.value = String(el.dataset.of === 'phase' ? PHASE.reduce((a, b) => Math.abs(b[1] - Number(now)) < Math.abs(a[1] - Number(now)) ? b : a)[1] : now);
    }
    for (const b of menu.querySelectorAll<HTMLButtonElement>('[data-add]')) { const of = b.dataset.add as 'moons' | 'seasons'; b.disabled = c[of].length >= LIMITS[of][1]; }
  };
  const put = (c: Calendar) => { almanac.set(c); drawn = undefined; draw(); changed(); };
  tick.onchange = () => { const was = almanac.now; put(tick.checked ? was ? { ...was, on: true } : plainCalendar() : { ...was, on: false }); };
  menu.onchange = e => {
    const el = e.target as HTMLInputElement, c = inUse(almanac), { size, at } = el.dataset; if (!c || !size && !at) return;
    put(size ? el.value.trim() ? shaped(c, size as 'weeks', Number(el.value)) : c : withValue(c, at.split('.').map(k => /^\d+$/.test(k) ? Number(k) : k), el.value));
  };
  menu.onclick = e => {
    const b = (e.target as Element).closest('button'), c = inUse(almanac); if (!b || !c) return;
    if (b.dataset.add === 'moons') put({ ...c, moons: [...c.moons, newMoon(c.moons.length)] }); else if (b.dataset.add) put({ ...c, seasons: [...c.seasons, { name: `Season ${c.seasons.length + 1}`, month: 0, day: 1 }] });
    else if (b.dataset.drop) { const [of, i] = b.dataset.drop.split('.') as ['moons' | 'seasons', string], less = { ...c, [of]: (c[of] as unknown[]).filter((_, k) => k !== Number(i)) }; put(less); menu.querySelector<HTMLElement>(`[data-add=${of}]`).focus(); return; } else return;
    menu.querySelector<HTMLElement>(`[data-list=${b.dataset.add}]`).lastElementChild.querySelector<HTMLInputElement>('input').select();
  };
  menu.addEventListener('keydown', e => { const el = e.target as HTMLElement; if (e.key === 'Enter' && el.localName === 'input' && el !== tick) { e.preventDefault(); el.blur(); el.focus(); } }); // as if the GM had gone on to the next field
  draw(); return draw;
}
