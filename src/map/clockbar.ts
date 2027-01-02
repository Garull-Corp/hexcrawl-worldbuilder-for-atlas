// What the GM has over the flat map, in Atlas and on the website: the sky dial with its ribbon and the stamina strip, a bar with rests, supplies, places, Undo and shards, the card that offers to count the time of a move, and that of an encounter.
// They look as they do on the 3D map, have the same names in the markup, and take their styles and drawings from it. In Atlas it lies in the overlay, which only the GM has.
import type { Lattice } from '../generator/hex';
import type { Shards } from '../generator/shards';
import { clock, daylight, hours, spell } from './clock';
import { SHEET, almanacMenu } from './almanac';
import { artOf } from './art';
import type { ArtStyle } from './art';
import { lightOf } from './daylight';
import { delves, delvesTold } from './dungeons';
import type { Delve, Dungeons } from './dungeons';
import { skyDial } from './dial';
import { POUCH, larder } from './larder';
import { esc, fill } from './markup';
import type { Omen } from './omen';
import { placesMenu } from './places';
import { banner } from './ribbon';
import { askWay } from './rose';
import { many, mid } from './rules';
import type { Rules } from './rules';
import { staminaBar } from './strip';
import { byNow, effectsOf, nextIn, tellNames, toldNow, unfolded, waysOf } from './travelbar';
import { aboutDay, dayNamed, inUse } from '../party/calendar';
import type { Almanac } from '../party/calendar';
import type { Encounters } from '../party/encounters';
import { meetPanel } from '../party/encounters-panel';
import type { MeetDesk } from '../party/encounters-panel';
import { mouthsOf } from '../party/supplies';
import type { Roster } from '../party/roster';
import type { FlatMap, Way } from './flatmap';

/** The fewest and the most hours to wait, as on the 3D map. */
const WAIT = { least: .5, most: 240 };
const TENT = 'M3 20L14 3M21 20L10 3M15.500 20L12 14.500 8.500 20M2 20h20', MORE = 'M12 2l8.500 5v10L12 22l-8.500-5V7zM12 8v8M8 12h8', BACK = 'M9 14L4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11', PIN = 'M12 22C7.500 17.500 4 14 4 10a8 8 0 0 1 16 0c0 4-3.500 7.500-8 12zM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0z';
const sign = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, opens = '<svg class="to" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 8l4-4 4 4"/></svg>';
/** A button of the bar that opens a menu above it. */
const opener = (id: string, name: string, icon: string, menu: string, more = '') => `<div class="pick" data-tip="${name}"><button type="button" class="hexbtn" id="${id}" aria-label="${name}" aria-expanded="false">${sign(icon)}${more}${opens}</button>${menu}</div>`;
const markup = (r: Rules, shards: boolean) => `<div id="tails"></div><button type="button" id="dial"></button><span class="sr" role="status"></span>
<div id="stamina" role="meter" aria-label="Stamina" aria-valuemin="0" aria-valuemax="100" data-tip="Stamina"><svg aria-hidden="true"><path class="bed"/><path class="left"/><path class="marks"/><path class="end"/><path class="rim"/></svg><span>Worn out</span></div>
<div id="ribbon"><h1></h1></div>
<div id="bar" class="mapcard${shards ? ' full' : ''}" role="group" aria-label="The party">
  ${opener('rest', 'Rest', TENT, `<div id="rests" class="mapcard menu" role="group" aria-label="Rest or wait" hidden><button type="button" id="short" title="${esc(hours(r.short))}">${esc(r.shortName)}</button><button type="button" id="long">${esc(r.longName)}</button>
    <form><input type="number" aria-label="Hours to wait" value="4" min="${WAIT.least}" max="${WAIT.most}" step="0.5" required inputmode="decimal"><span>hours</span><button type="submit" class="hexbtn">Wait</button></form></div>`)}
  ${opener('supply', 'Supplies', POUCH, '<div id="stores" class="mapcard menu" role="group" aria-label="Supplies" hidden></div>', '<b hidden></b>')}
  ${opener('calendar', 'Calendar', SHEET, '<div id="dates" class="mapcard menu" role="group" aria-label="Calendar" hidden></div>')}
  ${opener('places', 'Places', PIN, '<div id="groups" class="mapcard menu" role="group" aria-label="Places" hidden></div>')}
  <div class="pick" data-tip="Undo"><button type="button" class="hexbtn" id="undo" aria-label="Undo">${sign(BACK)}</button></div>
  ${shards ? opener('shard', 'Add shard', MORE, '<div id="rose" class="mapcard menu asks" hidden></div>') : ''}
</div><div class="cards"><section id="site" class="mapcard way-card" aria-label="Dungeon" hidden></section><section id="way" class="mapcard way-card" aria-label="Journey" aria-live="polite" hidden></section><section id="met" class="mapcard" aria-label="Encounter" aria-live="polite" hidden></section></div>`;
const SHUT = '<button type="button" class="shut" aria-label="Close">×</button>', DOWN = '<svg class="to" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>';
/** The card of a journey: the offer to count the last move, the saves it waits for, or why it stopped. */
export function wayCard(way: Way, r: Rules): string {
  if ('note' in way) return `${SHUT}<p class="told">${way.note}</p>`;
  if ('saves' in way) return `${SHUT}<h2>The party is worn out</h2>${way.saves}<div class="act"><button type="button" class="hexbtn main on">Everyone rolled, go on</button><button type="button" class="hexbtn instead">${esc(r.longName)}</button></div>`;
  const { means, pace, trip, noWay, leap } = way.offer, told = toldNow(means, pace);
  return `${SHUT}<p class="told">${trip ? `<b>${trip.hexes} hex${trip.hexes > 1 ? 'es' : ''}, ${spell(trip.hours)}</b>${trip.more.trim().replace(/^(?!<br>)/, '<br>')}` : leap ? '<b>At once</b><br>No time goes by.' : `<b>No journey</b><br>${noWay}`}</p>
    <button type="button" class="hexbtn by" aria-expanded="false" aria-label="${esc(told)}"><span>${byNow(means, pace)}</span>${DOWN}</button><div class="ways" role="group" aria-label="How the party travels" hidden>${waysOf(r, means.id, pace)}${effectsOf(r, means, pace)}</div>
    ${trip ? `<div class="act"><button type="button" class="hexbtn main count">Count the time</button>${trip.far ? `<button type="button" class="hexbtn camps">Count it with ${esc(many(mid(r.longName)))}</button>` : ''}</div>` : ''}`;
}

/** The card of a dungeon: the choice between Atlas's generator and Watabou's map. Nothing where there is neither. */
export function siteCard(d: Delve, dungeons?: Dungeons): string { const ways = delves(d, dungeons); return ways && `${SHUT}<h2>${esc(d.name)}</h2><p>${esc(delvesTold(d, dungeons))}</p><div class="act">${ways}</div>`; }

/** What the bar needs of the world it is for. encounters: none where nothing is met. look: brings a spot of it into view. roster: knows who is in the party. almanac: keeps the calendar of this world. */
export interface Ground { grid: Lattice; rules: Rules; encounters?: Encounters; shards: Shards | undefined; look: (x: number, z: number) => void; dungeons?: Dungeons; art?: ArtStyle; roster?: Pick<Roster, 'followed'>; almanac: Almanac }

export class ClockBar {
  readonly el: HTMLElement;
  private map: FlatMap | null = null; private desk: MeetDesk | null = null; private gone = new AbortController(); private way: Way | null = null; private rules: Rules | null = null;
  private omened: Omen | null = null; private sky: { dial: ReturnType<typeof skyDial>; hours: ReturnType<typeof daylight>; art: ArtStyle; light: ReturnType<typeof lightOf>; stamina: ReturnType<typeof staminaBar>; cloth: ReturnType<typeof banner>; named: string } | null = null; private listed = ''; private stores = () => {}; private dates = () => {}; private almanac: Almanac | undefined;
  /** moved: hears when the dial and the bar come or go. */
  constructor(stage: HTMLElement, private moved: () => void) { this.el = createDiv(); this.el.className = 'hexcrawl hexcrawl-over'; this.el.hidden = true; stage.append(this.el); }
  private find<E extends HTMLElement = HTMLElement>(q: string) { return this.el.querySelector<E>(q); }
  private get small() { return this.el.classList.contains('phone'); }
  /** Whether the dial is there. */
  get on() { return !!this.map; }

  /** Shows all of it for this party, or nothing. */
  show(map: FlatMap | null, ground: Ground) {
    const art = artOf(ground.art);
    if (map !== this.map) {
      this.gone.abort(); this.gone = new AbortController(); this.map = map; this.desk = null; this.sky = null; this.way = null; this.listed = ''; this.rules = ground.rules; this.almanac = ground.almanac; this.el.replaceChildren(); this.el.hidden = !map; if (!map) { this.moved(); return; }
      fill(this.el, markup(ground.rules, !!ground.shards)); const light = daylight(map.state().sky); this.sky = { dial: skyDial(this.find('#dial'), light, () => inUse(ground.almanac)), hours: light, art, light: lightOf(light, art), stamina: staminaBar(this.el), cloth: banner(this.el), named: '' };
      this.wire(map, ground); if (ground.encounters) this.desk = Object.assign(meetPanel(this.el, ground.grid, ground.encounters, this.gone.signal, ground.almanac), { onclose: () => map.part(), onagain: () => map.reroll(), ongo: () => void map.goOn() } satisfies Partial<MeetDesk>); this.moved();
    } else if (this.sky && this.sky.art !== art) {
      this.sky.art = art; this.sky.light = lightOf(this.sky.hours, art);
    }
    if (map) this.draw(map);
  }
  /** What the party makes of the sky, or nothing while the weather is switched off. */
  omen(o: Omen | null) { this.omened = o; if (this.map) this.draw(this.map); }
  /** The map is a small one now, or no longer. */
  fit(small: boolean) { if (small === this.small) return; this.el.classList.toggle('phone', small); if (this.map) this.draw(this.map); }

  private wire(map: FlatMap, { shards, look, dungeons, roster, almanac }: Ground) {
    const { signal } = this.gone, doc = this.el.ownerDocument, button = (q: string) => this.find<HTMLButtonElement>(q), form = this.find<HTMLFormElement>('form'), groups = this.find('#groups'), rose = this.find('#rose');
    const menus = [[button('#rest'), this.find('#rests')], [button('#supply'), this.find('#stores')], [button('#calendar'), this.find('#dates')], [button('#places'), groups], ...rose ? [[button('#shard'), rose]] : []] as [HTMLButtonElement, HTMLElement][];
    tellNames(this.find('#bar'));
    /** back: whether the button it came from takes the keyboard again. */
    const fold = (back: boolean) => { for (const [b, menu] of menus) { if (menu.hidden) continue; menu.hidden = true; unfolded(b, false); if (back) b.focus(); } };
    for (const [b, menu] of menus) b.onclick = () => {
      const open = !menu.hidden; fold(open); if (open) return; menu.hidden = false; unfolded(b, true); if (menu === rose) { askWay(rose, shards, map.at(), () => fold(true)); return; }
      if (menu === groups) this.list(map); menu.querySelector<HTMLElement>('input, button, summary')?.focus();
    };
    this.stores = larder(button('#supply'), this.find('#stores'), { now: () => map.told().supplies, mouths: () => mouthsOf(roster), set: s => map.supply(s) });
    this.dates = almanacMenu(this.find('#dates'), { almanac, day: () => clock(map.told().t).day, changed: () => { this.desk?.dated(); map.dated(); this.draw(map); } });
    const spend = (how: Parameters<FlatMap['rest']>[0]) => { fold(true); void map.rest(how).catch(e => console.error(e)); };
    button('#short').onclick = () => spend('short'); button('#long').onclick = () => spend('long'); button('#undo').onclick = () => map.undo(); form.onsubmit = e => { e.preventDefault(); spend(form.querySelector('input').valueAsNumber); };
    groups.onclick = e => { const b = (e.target as Element).closest('button'); if (!b) return; const at = map.places()[Number(b.dataset.i)]; fold(true); if (!at) return; look(at.x, at.z); this.site(at.kind === 'Dungeon' ? at : null, dungeons); };
    button('#dial').onclick = () => { const f = this.omened?.front; if (f) look(f.x, f.z); };
    doc.addEventListener('pointerdown', e => { const at = e.target as Node; if (!menus.some(([b]) => b.parentElement.contains(at))) fold(false); }, { capture: true, signal });
    // What is typed here is no key of Atlas's: Delete would take away the token that is selected.
    for (const kind of ['keydown', 'keyup'] as const) this.el.addEventListener(kind, e => { if (kind === 'keydown' && e.key === 'Escape' && menus.some(([, menu]) => !menu.hidden)) { e.preventDefault(); fold(true); } e.stopPropagation(); }, { signal });
  }
  /** Shows the card of a dungeon, or puts it away. */
  private site(d: Delve | null, dungeons?: Dungeons) {
    const card = this.find('#site'), text = d ? siteCard(d, dungeons) : ''; if (!card) return; card.hidden = !text; fill(card, text); if (!text) return;
    card.querySelector<HTMLElement>('.shut').onclick = () => { this.site(null); this.find('#places').focus(); };
    const b = card.querySelector<HTMLButtonElement>('#delve'), { signal } = this.gone; if (b) b.onclick = () => void dungeons.open(d).then(() => { if (!signal.aborted && !card.hidden) this.site(d, dungeons); });
  }
  /** Lists the places there are to go to. Groups that are unfolded stay so. */
  private list(map: FlatMap) {
    const all = map.places(), is = all.map(p => p.name).join('|'), el = this.find('#groups'); if (is === this.listed) return; this.listed = is;
    fill(el, placesMenu(all.map(({ name, kind }, i) => ({ name, kind, i })), new Set([...el.querySelectorAll<HTMLElement>('details[open]')].map(d => d.dataset.group))));
  }
  private journey(map: FlatMap, way: Way | null, busy: boolean) {
    for (const q of ['#rest', '#supply']) this.find<HTMLButtonElement>(q).disabled = busy; if (busy) this.find<HTMLButtonElement>('#undo').disabled = true;
    if (way === this.way) return; this.way = way; const card = this.find('#way'), held = card.contains(this.el.ownerDocument.activeElement); card.hidden = !way; if (!way) { card.replaceChildren(); return; }
    fill(card, wayCard(way, this.rules)); const on = (q: string, job: () => void) => { const b = card.querySelector<HTMLButtonElement>(q); if (b) b.onclick = job; }, go = (job: Promise<void>) => { void job.catch(e => console.error(e)); };
    on('.shut', () => map.leave()); on('.count', () => go(map.count(false))); on('.camps', () => go(map.count(true))); on('.on', () => map.answer('on')); on('.instead', () => map.answer('rest'));
    const by = card.querySelector<HTMLButtonElement>('.by'), ways = card.querySelector<HTMLElement>('.ways'); if (held) (by ?? card.querySelector<HTMLElement>('.shut')).focus({ preventScroll: true }); if (!by) return;
    const fold = (shut: boolean) => { ways.hidden = shut; by.ariaExpanded = String(!shut); (shut ? by : ways.querySelector<HTMLElement>('[aria-pressed=true]') ?? ways.querySelector('button')).focus({ preventScroll: true }); };
    by.onclick = () => fold(!ways.hidden); ways.onclick = e => { const b = (e.target as Element).closest('button'); if (!b) return; fold(true); map.choose(b.dataset.way, Number(b.dataset.at)); };
    ways.onkeydown = e => { if (e.key === 'Escape') { fold(true); e.preventDefault(); return; } const next = nextIn(ways, e.target as HTMLElement, e.key); if (next) { next.focus(); e.preventDefault(); } };
  }
  private draw(map: FlatMap) {
    const s = map.told(), { day, time } = clock(s.t), { small, sky, omened: o } = this, by = s.night ? 'night' : 'day', c = inUse(this.almanac), date = dayNamed(c, day), about = c ? [date, ...aboutDay(c, day)] : [], dial = this.find<HTMLButtonElement>('#dial'), words = o ? `${o.words} ${o.effect}`.trim() : '', put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
    sky.dial.weather(o?.looks ?? 'Clear', small); sky.dial.time(s.t, sky.light(s.t));
    // The dial itself tells only roughly how late it is. The GM reads the hour by pointing at it.
    dial.title = [...about, `${time}, ${by}`, words].filter(Boolean).join('\n'); dial.ariaLabel = `${date}, ${time}, ${by}`; dial.setAttribute('aria-description', words); dial.setAttribute('aria-disabled', String(!o?.front)); put(this.find('.sr'), `${date}, ${time}, ${by}. ${words}`.trim());
    this.el.classList.toggle('untiring', s.stamina == null); sky.stamina(s.worn ? 0 : s.stamina ?? 1, s.worn, small);
    const named = `${s.place}/${small}`; if (sky.named !== named) { sky.named = named; this.el.style.setProperty('--grow', `${sky.cloth(s.place, small)}px`); }
    this.find('#long').title = s.long; this.find<HTMLButtonElement>('#undo').disabled = !s.undo; if (!this.find('#groups').hidden) this.list(map); this.stores(); this.dates(); this.desk?.tell(s.met); this.journey(map, s.way, !!s.way && 'saves' in s.way);
  }
}
