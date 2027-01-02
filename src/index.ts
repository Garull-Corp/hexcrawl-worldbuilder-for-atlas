// The map as a part for any page: mountHexcrawl(element) fills the element with it.
import './map/hexcrawl.css';
import markup from './map/hexcrawl.html?raw';
import { LAND } from 'virtual:land';
import { worldKey } from './generator/book';
import { latticeOf } from './generator/hex';
import { runHexcrawl } from './map/hexcrawl';
import type { Land } from './map/hexcrawl';
import { esc, fill } from './map/markup';
import { RULES } from './map/rules';
import type { Bridge } from './map/bridge';
import { looseAlmanac } from './party/calendar';
import { local } from './party/journey';
import type { Journey } from './party/journey';
import { rosterPanel } from './party/roster-panel';
import { hexPanel } from './party/hexnotes-panel';
import { meetPanel } from './party/encounters-panel';

export interface Hexcrawl {
  /** Stops the map, frees the graphics card and empties the element. */
  dispose(): void;
}

export interface Options {
  player?: boolean; bridge?: Bridge;
  /** Opens with the performance readout, which Shift+P on the map shows and hides. */
  perf?: boolean;
  /** The journey of no party in particular, or else the one in this browser. */
  own?: Journey;
  /** Goes back to where a world is chosen. The settings have a button for it. */
  worlds?: () => void;
  /** Whether finished land may be kept on this device, once somebody has agreed to it. Not for a journey that is itself forgotten. */
  keeps?: boolean;
}

/** land: the maps, by which rules they are travelled, and what they are called together, which is the first one's name if nothing else is said. player: shows the short settings panel, without what only the GM needs. It hides those controls and guards nothing. bridge: hears from the map, and can move its party. */
export function mountHexcrawl(element: HTMLElement, land: Pick<Land, 'maps' | 'village' | 'city'> & Partial<Land>, { player = false, perf = false, bridge, own = local, worlds, keeps = true }: Options = {}): Hexcrawl {
  let end = new AbortController(); const whole: Land = { ...land, name: land.name || land.maps[0].name, rules: land.rules || RULES, almanac: land.almanac ?? looseAlmanac(), ...player && { shards: undefined, adds: undefined } }; // only the GM adds to the world
  const again = () => { if (end.signal.aborted) return; end.abort(); end = new AbortController(); start(); };
  const start = () => {
    const root = createDiv(), { signal } = end; signal.addEventListener('abort', () => bridge?.gone()); root.className = ['hexcrawl', player && 'player', perf && 'perf'].filter(Boolean).join(' '); fill(root, markup.replace(/\{name\}/g, () => esc(whole.name))); element.replaceChildren(root);
    const failed = (what: string) => (e: Error) => { if (signal.aborted) return; console.error(e); const s = root.querySelector('#load small'); if (s) s.textContent = `${what}: ${e.message}`; };
    if (worlds) { const b = root.querySelector<HTMLElement>('#worlds'); b.hidden = false; b.onclick = worlds; }
    const roster = player ? undefined : bridge?.roster, hexNotes = player ? undefined : bridge?.hexNotes, encounters = player ? undefined : bridge?.encounters; // the parties are the GM's alone, and so are the notes and what is met
    const party = roster?.followed() ?? null, journey = party ? roster.journey() : own;
    if (!roster) root.querySelector<HTMLElement>('#journey').hidden = true; // there is no party to choose
    const L = latticeOf(land.maps[0]), desk = roster && rosterPanel(root, L, roster, signal, again), pins = hexNotes && hexPanel(root, L, hexNotes, signal), meets = encounters && meetPanel(root, L, encounters, signal, whole.almanac);
    // A moment later, so that whoever put the map there has it in hand when it begins.
    void Promise.resolve().then(() => signal.aborted ? undefined : runHexcrawl(root, signal, again, journey, whole, bridge, party && { id: party.id, name: party.name }, desk, pins, meets, keeps ? { world: worldKey(land.maps[0]), party: party?.id ?? '', name: [whole.name, party?.name].filter(Boolean).join(', '), land: LAND } : undefined)).catch(failed('The map could not be drawn'));
  };
  start(); return { dispose() { end.abort(); element.replaceChildren(); } };
}
