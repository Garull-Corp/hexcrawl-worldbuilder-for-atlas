// The card of an encounter: what the party has met, for the GM alone. It is no window, so the GM can look things up beside it.
import { esc, fill } from '../map/markup';
import { dayNamed, inUse } from './calendar';
import type { Almanac } from './calendar';
import type { Lattice } from '../generator/hex';
import { clock } from '../map/clock';
import { LANDS } from '../map/rules';
import type { Checks, Encounters, Met, Rolled } from './encounters';

/** What the map and the card tell each other. */
export interface MeetDesk {
  readonly checks: Checks;
  roll: Encounters['roll'];
  /** Shows this one, or none. */
  tell(met: Met | null): void;
  /** The dates are others now. */
  dated(): void;
  /** Set by the map: what its buttons do. again gives once another has been rolled. */
  ongo?(): void; onagain?(): Promise<void>; onclose?(): void;
}

export function meetPanel(root: HTMLElement, L: Lattice, all: Encounters, end: AbortSignal, almanac?: Almanac): MeetDesk {
  const el = root.querySelector<HTMLElement>('#met'), doc = root.ownerDocument; let now: Met | null = null, round = 0, clear = () => {}; end.addEventListener('abort', () => { round++; clear(); });
  async function draw(met: Met) {
    const mine = ++round, body = createDiv(); body.className = 'hexnotes'; let ends = () => {};
    const say = (text: string) => { const p = createEl('p'); p.className = 'err'; p.textContent = text; body.append(p); };
    if (met.text) try { ends = await all.render(met, body); } catch (e) { console.error(e); say(`The encounter could not be shown. ${(e as Error).message}`); }
    if (met.fault) say(met.fault); if (mine !== round || end.aborted) { ends(); return; }
    const { day, time } = clock(met.t), focus = (doc.activeElement as HTMLElement)?.closest?.('#met .hexbtn')?.className;
    fill(el, `<button class="shut" aria-label="Close">×</button><h2>An encounter</h2><p class="where">Hex ${L.num(...met.at)}, ${LANDS[met.kind].toLowerCase()}, by ${met.night ? 'night' : 'day'}. <span class="when">${esc(dayNamed(inUse(almanac), day))}</span>, ${time}</p><div class="act">${met.on ? '<button class="hexbtn main on">Go on</button>' : ''}<button class="hexbtn again">Roll again</button>${all.shows(met) ? '<button class="hexbtn atlas">Show in Atlas</button>' : ''}</div>`);
    clear(); clear = ends; el.querySelector('.act').before(body); el.hidden = false; const on = (q: string, f: (b: HTMLButtonElement) => void) => { const b = el.querySelector<HTMLButtonElement>(q); if (b) b.onclick = () => f(b); };
    on('.shut', () => desk.onclose?.()); on('.on', () => desk.ongo?.()); on('.atlas', () => all.show(met)); on('.again', b => { b.disabled = true; void desk.onagain?.().finally(() => { b.disabled = false; }); });
    // A link and no button: the plugin Atlas VTT - Books follows links to its books itself, and opens them in Atlas.
    void all.book(met).then(b => { if (!b || mine !== round || end.aborted) return; const a = createEl('a'); a.className = 'hexbtn book internal-link'; a.href = a.dataset.href = b.link; a.title = b.name; a.textContent = `Book, p. ${b.page}`; a.onclick = e => { e.preventDefault(); all.open(b.link); }; el.querySelector('.act').append(a); }).catch(e => console.error(e));
    if (focus) el.querySelector<HTMLElement>('.' + focus.split(' ').pop())?.focus({ preventScroll: true });
  }
  const desk: MeetDesk = {
    get checks() { return all.checks; }, roll: (kind, night): Promise<Rolled> => all.roll(kind, night),
    dated() { const at = el.querySelector('.when'); if (at && now) at.textContent = dayNamed(inUse(almanac), clock(now.t).day); },
    tell(met) { if (met === now) return; now = met; if (met) void draw(met); else { round++; clear(); clear = () => {}; el.hidden = true; el.replaceChildren(); } },
  };
  return desk;
}
