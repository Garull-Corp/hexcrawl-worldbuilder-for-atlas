// The party's clock over the flat map, for the GM: day and hour, stamina, rests, waits and Undo in a bar beside "2D" and "3D", and the card of an encounter. They look as they do on the 3D map, and take their styles from it.
// It lies in Atlas's overlay, which only the GM has.
import type { Lattice } from '../generator/hex';
import type { Shards } from '../generator/shards';
import { clock, hours } from '../map/clock';
import { esc, fill } from '../map/markup';
import { askWay } from '../map/rose';
import type { Rules } from '../map/rules';
import type { Encounters } from '../party/encounters';
import { meetPanel } from '../party/encounters-panel';
import type { MeetDesk } from '../party/encounters-panel';
import type { FlatMap } from './flat';

/** The fewest and the most hours to wait, as on the 3D map. */
const WAIT = { least: .5, most: 240 };
const TENT = 'M3 20L14 3M21 20L10 3M15.500 20L12 14.500 8.500 20M2 20h20', MORE = 'M12 2l8.500 5v10L12 22l-8.500-5V7zM12 8v8M8 12h8', BACK = 'M9 14L4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11';
const sign = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const markup = (r: Rules, shards: boolean) => `<div class="mapcard hexcrawl-clock" role="group" aria-label="The party's clock">
  <p role="status"><b></b><span></span></p>
  <div class="tire" role="meter" aria-label="Stamina" aria-valuemin="0" aria-valuemax="100"><span></span><i class="gauge"></i></div>
  <div class="pick"><button type="button" class="hexbtn camp" aria-expanded="false">${sign(TENT)}Rest</button>
    <div class="mapcard menu" role="group" aria-label="Rest or wait" hidden><button type="button" class="short" title="${esc(hours(r.short))}">${esc(r.shortName)}</button><button type="button" class="long">${esc(r.longName)}</button>
      <form><input type="number" aria-label="Hours to wait" value="4" min="${WAIT.least}" max="${WAIT.most}" step="0.5" required inputmode="decimal"><span>hours</span><button type="submit" class="hexbtn">Wait</button></form></div></div>
  <button type="button" class="hexbtn back" aria-label="Undo" title="Undo">${sign(BACK)}</button>${shards ? `
  <div class="pick"><button type="button" class="hexbtn shard" aria-expanded="false" title="Opens one more piece of this world">${sign(MORE)}Add shard</button><div class="mapcard menu asks" hidden></div></div>` : ''}
</div><section id="met" class="mapcard" aria-label="Encounter" aria-live="polite" hidden></section>`;

export class ClockBar {
  readonly el: HTMLElement;
  private map: FlatMap | null = null; private desk: MeetDesk | null = null; private gone = new AbortController();
  /** moved: hears when the bar comes, goes or changes its width. */
  constructor(stage: HTMLElement, private moved: () => void) { this.el = stage.createDiv({ cls: 'hexcrawl hexcrawl-over' }); this.el.hide(); }
  private find<E extends HTMLElement = HTMLElement>(q: string) { return this.el.querySelector<E>(q); }
  /** The bar itself, while it is there. */
  get bar() { return this.map && this.find('.hexcrawl-clock'); }

  /** Shows the clock of this party, or none. */
  show(map: FlatMap | null, L?: Lattice, rules?: Rules, encounters?: Encounters, shards?: Shards) {
    if (map !== this.map) {
      this.gone.abort(); this.gone = new AbortController(); this.map = map; this.desk = null; this.el.empty(); this.el.toggle(!!map); if (!map) { this.moved(); return; }
      fill(this.el, markup(rules, !!shards)); this.wire(map); if (shards) this.adds(map, shards); this.desk = meetPanel(this.el, L, encounters, this.gone.signal); Object.assign(this.desk, { onclose: () => map.part(), onagain: () => map.reroll(), ongo: () => void map.goOn() } satisfies Partial<MeetDesk>);
    }
    if (map) this.draw(map);
  }
  private wire(map: FlatMap) {
    const camp = this.find<HTMLButtonElement>('.camp'), menu = this.find('.menu'), form = this.find<HTMLFormElement>('form'), on = (q: string, job: () => void) => { this.find<HTMLButtonElement>(q).onclick = job; }, doc = this.el.ownerDocument;
    const fold = (back: boolean) => { if (menu.hidden) return; menu.hidden = true; camp.ariaExpanded = 'false'; if (back) camp.focus(); }, spend = (how: Parameters<FlatMap['rest']>[0]) => { fold(true); void map.rest(how).catch(e => console.error(e)); };
    camp.onclick = () => { if (!menu.hidden) { fold(true); return; } menu.hidden = false; camp.ariaExpanded = 'true'; menu.querySelector('button').focus(); };
    on('.short', () => spend('short')); on('.long', () => spend('long')); on('.back', () => map.undo()); form.onsubmit = e => { e.preventDefault(); spend(form.querySelector('input').valueAsNumber); };
    doc.addEventListener('pointerdown', e => { if (!camp.parentElement.contains(e.target as Node)) fold(false); }, { capture: true, signal: this.gone.signal });
    // What is typed here is no key of Atlas's: Delete would take away the token that is selected.
    for (const kind of ['keydown', 'keyup'] as const) this.el.addEventListener(kind, e => { if (kind === 'keydown' && e.key === 'Escape' && !menu.hidden) { e.preventDefault(); fold(true); } e.stopPropagation(); }, { signal: this.gone.signal });
  }
  /** The button that adds a shard, and its compass. */
  private adds(map: FlatMap, shards: Shards) {
    const b = this.find<HTMLButtonElement>('.shard'), box = this.find('.asks'), shut = (back: boolean) => { if (box.hidden) return; box.hidden = true; b.ariaExpanded = 'false'; if (back) b.focus(); };
    b.onclick = () => { if (!box.hidden) { shut(true); return; } box.hidden = false; b.ariaExpanded = 'true'; askWay(box, shards, map.at(), () => shut(true)); };
    this.el.ownerDocument.addEventListener('pointerdown', e => { if (!b.parentElement.contains(e.target as Node)) shut(false); }, { capture: true, signal: this.gone.signal });
    this.el.addEventListener('keydown', e => { if (e.key === 'Escape') shut(true); }, { signal: this.gone.signal });
  }
  private draw(map: FlatMap) {
    const s = map.told(), { day, time } = clock(s.t), put = (q: string, text: string) => { const el = this.find(q); if (el.textContent !== text) el.setText(text); }, tire = this.find('.tire'), full = s.stamina ?? 1;
    put('p b', `Day ${day}`); put('p span', `${time}, ${s.night ? 'night' : 'day'}`); tire.toggle(s.stamina != null); put('.tire span', s.worn ? 'Worn out' : 'Stamina'); tire.ariaValueNow = String(Math.round(full * 100)); tire.title = `${Math.round(full * 100)}%`;
    this.el.style.setProperty('--stamina', full.toFixed(4)); this.el.toggleClass('fresh', full > .995); this.el.toggleClass('worn', s.worn); this.find('.long').title = s.long; this.find<HTMLButtonElement>('.back').disabled = !s.undo; this.desk.tell(s.met); this.moved();
  }
}
