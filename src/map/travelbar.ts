// What the travel bar shows of how the party travels: the button, its menu, and the keys that move about in a menu. No three.js.
import { esc } from './markup';
import { RULES, mid, paceEffect, type Means, type Rules } from './rules';

/** The paces a party can choose from, by their number in a journey. */
export const PACE = ['Slow', 'Normal', 'Fast'];

const SIGNS: Record<string, string> = {
  foot: 'M4.500 3h7v7l5.500 2.500c1.700.8 2.500 2.300 2.500 4V20h-15zM4.500 16.500h15M8 7h3.500',
  ship: 'M2.500 15.500h19l-3 5H6zM9 6c-.5 2.500-2 4.500-4.500 6H9zM12 15.500V3c4 2 6.500 5.500 7 9h-7',
  fly: 'M12 13C10 8.500 6 6 1.500 6c0 3 1.300 5 3.500 5.800 0 2.200 1.800 3.700 4 3.700.5 1.700 1.700 2.700 3 2.700s2.500-1 3-2.700c2.200 0 4-1.500 4-3.700 2.200-.8 3.500-2.800 3.500-5.800-4.500 0-8.500 2.500-10.500 7z',
};
/** The icon of a means of travel. Only those every game system begins with have one, and only under the name they came with: a GM who makes "Flying" into "By griffon" reads that instead. */
export const signOf = (m: Means) => RULES.means.some(u => u.id === m.id && u.name === m.name) ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SIGNS[m.id]}"/></svg>` : '';

/** What goes in the button: the icon or else the name, and on a phone, which has room for it, both and the pace. */
export const byNow = (m: Means, pace: number) => `${signOf(m)}<b>${esc(m.name)}</b>${m.paces ? `<small>${PACE[pace]}</small>` : ''}`;
/** The same in words. */
export const toldNow = (m: Means, pace: number) => `Travel: ${mid(m.name)}${m.paces && pace !== 1 ? `, ${PACE[pace].toLowerCase()}` : ''}`;

/** What each pace does, under the rows of the menu: to read before one is chosen. The one in use is marked. Nothing where no pace can be chosen, or the rules tell nothing. */
export const effectsOf = (r: Rules, now: Means, pace: number) => {
  const told = !r.means.some(m => m.paces) ? '' : PACE.map((name, p) => (text => text && `<p${now.paces && p === pace ? ' class="is"' : ''} id="does-${p}"><b>${name}</b> ${esc(text)}</p>`)(paceEffect(r, p))).join('');
  return told && `<div class="does">${told}</div>`;
};

/** The menu: a row for each means of travel, its name between Slow and Fast. The name is Normal pace. What has one speed has its name alone. */
export const waysOf = (all: Means[], mode: string, pace: number) => all.map((m, i) => {
  const is = m.id === mode, now = m.paces ? pace : 1;
  const part = (p: number, inside: string) => `<button data-way="${i}" data-at="${p}" aria-pressed="${is && p === now}" aria-label="${esc(m.name)}${m.paces ? `, ${PACE[p]}` : ''}"${m.paces ? ` aria-describedby="does-${p}"` : ''}>${inside}</button>`;
  return `<div class="way${is ? ' is' : ''}">${m.paces ? part(0, PACE[0]) : ''}${part(1, `${signOf(m)}<b>${esc(m.name)}</b>`)}${m.paces ? part(2, PACE[2]) : ''}</div>`;
}).join('');

/** Says of a button whether the menu it opens is open. What tells its name when pointed at knows it too, and is silent meanwhile. */
export const unfolded = (b: HTMLElement, on: boolean) => { b.ariaExpanded = String(on); b.closest('[data-tip]')?.classList.toggle('opened', on); };
/** Has the names told to whoever moves about the bar with the keyboard, as they are to the mouse. */
export function tellNames(bar: HTMLElement) {
  const mark = (e: FocusEvent) => { const b = e.target as HTMLElement, tip = b.parentElement; if (tip?.dataset.tip) tip.classList.toggle('keyed', e.type === 'focusin' && b.matches(':focus-visible')); };
  bar.addEventListener('focusin', mark); bar.addEventListener('focusout', mark);
}

/** Where an arrow key leads from one button of a menu: across its row, or to the same place in the next row that has one there, and else to that row's middle. Undefined for any other key. */
export function stepTo(key: string, from: { row: number; at: number }, rows: number[][]): { row: number; at: number } | undefined {
  const across = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0, down = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
  if (!across && !down) return undefined;
  if (across) { const own = rows[from.row]; return { row: from.row, at: own[Math.min(Math.max(own.indexOf(from.at) + across, 0), own.length - 1)] }; }
  const row = Math.min(Math.max(from.row + down, 0), rows.length - 1); return { row, at: rows[row].includes(from.at) ? from.at : rows[row].includes(1) ? 1 : rows[row][0] };
}
/** The button of a menu that such a key leads to from this one. */
export function nextIn(menu: HTMLElement, from: HTMLElement, key: string): HTMLElement | undefined {
  const rows = [...menu.children].map(r => r.matches('button') ? [r as HTMLElement] : [...r.querySelectorAll('button')]), at = (x: HTMLElement) => Number(x.dataset.at ?? 1), row = rows.findIndex(r => r.includes(from)); if (row < 0) return undefined;
  const to = stepTo(key, { row, at: at(from) }, rows.map(r => r.map(at))); return to && rows[to.row].find(x => at(x) === to.at);
}
