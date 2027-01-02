// The menu with the party's food and water, which is the same over the 2D map and the 3D one: a switch, and once that is on, the two supplies and how many people they feed.
import { STORES, begun, daysOf, daysTold, least, shownDays, typed, want, withA } from '../party/supplies';
import type { Supplies } from '../party/supplies';
import { fill } from './markup';

/** A pouch. */
export const POUCH = 'M9 3h6l-1.500 4.500h-3zM10.500 7.500C7 9.500 4.500 13 4.500 16.500c0 3 1.800 4.500 4.500 4.500h6c2.700 0 4.500-1.500 4.500-4.500 0-3.500-2.500-7-6-9';
const ROWS = [['food', 'Food'], ['water', 'Water'], ['mouths', 'People to feed']] as const;
const row = ([id, name]: typeof ROWS[number]) => `<div class="store" data-of="${id}"><span>${name}<small></small></span><button type="button" data-by="-1" aria-label="${name}: one less">−</button><input type="text" inputmode="${id === 'mouths' ? 'numeric' : 'text'}" autocomplete="off" maxlength="8" aria-label="${name}"><button type="button" data-by="1" aria-label="${name}: one more">+</button></div>`;
const MARKUP = `<label><input type="checkbox">Track food and water</label><div class="all" hidden>${ROWS.map(row).join('')}<p>A ration feeds one person for a day: 1 lb of food, or 1 gallon of water. Type +7 to add 7. Each midnight takes a day’s worth.</p></div>`;

/** What the menu asks of the map. mouths: how many people a new count is for. set: the GM has changed something. */
export interface Larder { now: () => Supplies | undefined; mouths: () => number; set: (s: Supplies) => void }
/** Fills the menu and looks after its button. What comes back draws both anew: to be called whenever the supplies may have changed. */
export function larder(button: HTMLButtonElement, menu: HTMLElement, { now, mouths, set }: Larder): () => void {
  fill(menu, MARKUP); const tick = menu.querySelector<HTMLInputElement>('label input'), all = menu.querySelector<HTMLElement>('.all'), tip = button.parentElement, doc = menu.ownerDocument;
  const rows = ROWS.map(([id]) => { const el = menu.querySelector<HTMLElement>(`[data-of=${id}]`); return { id, field: el.querySelector('input'), days: el.querySelector('small'), less: el.querySelector<HTMLButtonElement>('[data-by="-1"]'), el }; });
  const draw = () => {
    const s = now(), on = !!s?.on; tick.checked = on; all.hidden = !on; const bad = on ? least(s) : null, left = button.querySelector('b'), short = bad ? bad.want === 2 ? 'Out' : bad.days < 1 ? '<1 d' : `${shownDays(bad.days)} d` : '';
    if (left.textContent !== short) left.textContent = short; left.hidden = !on; button.classList.toggle('low', !!bad?.want);
    const told = on ? `Supplies: ${STORES.map(w => `${w}, ${daysTold(daysOf(s, w))}`).join('; ')}` : 'Supplies'; if (button.ariaLabel !== told) { button.ariaLabel = told; tip.dataset.tip = told; } if (!on) return;
    for (const { id, field, days, less, el } of rows) {
      if (field !== doc.activeElement || !field.dataset.typing) field.value = String(s[id]); less.disabled = s[id] <= (id === 'mouths' ? 1 : 0);
      if (id !== 'mouths') { days.textContent = daysTold(daysOf(s, id)); el.classList.toggle('low', !!want(s, id)); }
    }
  };
  tick.onchange = () => { const s = now(); set(tick.checked ? begun(s, mouths()) : { ...s, on: false }); draw(); };
  for (const { id, field, el } of rows) {
    const put = () => { delete field.dataset.typing; const s = now(), n = s && typed(field.value, s[id]); if (n != null && withA(s, id, n)[id] !== s[id]) set(withA(s, id, n)); draw(); };
    field.onfocus = () => field.select(); field.oninput = () => { field.dataset.typing = '1'; }; field.onblur = () => { if (field.dataset.typing) put(); }; field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); put(); field.select(); } else if (e.key === 'Escape') { delete field.dataset.typing; draw(); } };
    el.onclick = e => { const b = (e.target as Element).closest('button'), s = now(); if (b && s) { set(withA(s, id, s[id] + Number(b.dataset.by))); draw(); if (b.disabled) field.focus(); } };
  }
  draw(); return draw;
}
