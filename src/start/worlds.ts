// The generated worlds kept in this browser, each with a journey of its own.
import { dropWorld, worldKey } from '../generator/book';
import type { Chart } from '../generator/chart';
import { artOf, type ArtStyle } from '../map/art';
import { calendarOf } from '../party/calendar';
import type { Calendar } from '../party/calendar';
import { keptAs, recall, remember } from '../party/journey';

const LIST = 'hexcrawl-worlds', AT = (id: string) => 'hexcrawl-world:' + id, TRIP = (id: string) => 'hexcrawl-journey:' + id, DATES = (id: string) => 'hexcrawl-calendar:' + id, FLAT = (id: string, player: boolean) => `hexcrawl-flat:${id}${player ? ':player' : ''}`;
/** stays: it is not deleted here. */
export interface Kept { id: string; name: string; made: number; stays?: boolean; art?: ArtStyle }

/** The newest first. */
export const worlds = (): Kept[] => (recall<Kept[]>(LIST) || []).filter(w => w?.id && w.name);
/** The world, or null if this browser has none by that name or it was saved by a version that drew it otherwise. */
export const worldOf = (id: string): Chart | null => { const c = recall<Chart>(AT(id)); return c?.v === 1 ? c : null; };
/** The art style a kept world is drawn in. */
export const artOfWorld = (id: string): ArtStyle => artOf(worlds().find(w => w.id === id)?.art);
/** Changes the art style of a kept world without touching its land or journey. */
export const setWorldArt = (id: string, art: ArtStyle) => { const list = worlds(), entry = list.find(w => w.id === id); if (!entry) return; if (art === 'classic') delete entry.art; else entry.art = art; remember(LIST, list); };
/** False if the browser has no room for it, or keeps nothing at all. */
export function keep(id: string, chart: Chart): boolean {
  remember(AT(id), chart); if (!worldOf(id)) return false;
  const w = { id, name: chart.name, made: Date.now() }; remember(LIST, [w, ...worlds().filter(w => w.id !== id)]);
  if (worlds()[0]?.id === id) return true; remember(AT(id), null); return false;
}
/** A world that is kept already has changed: another shard of it is open. */
export const change = (id: string, chart: Chart) => remember(AT(id), chart);
export function forget(id: string) { const c = worldOf(id); if (c) dropWorld(worldKey(c)).catch(e => console.error(e)); remember(LIST, worlds().filter(w => w.id !== id)); remember(AT(id), null); remember(TRIP(id), null); remember(DATES(id), null); for (const player of [false, true]) remember(FLAT(id, player), null); }
/** Whether this world was last seen in 2D. The players' screen has a choice of its own. */
export const flatIn = (id: string, player: boolean) => recall<boolean>(FLAT(id, player)) === true;
export const seeFlat = (id: string, player: boolean, flat: boolean) => remember(FLAT(id, player), flat || null);
/** The calendar of this world, if it has one. */
export const calendarIn = (id: string) => calendarOf(recall(DATES(id))), setCalendar = (id: string, c: Calendar) => remember(DATES(id), c);
/** What of this world a change of the browser's store is about, if anything. */
export const changedIn = (id: string, key: string | null) => key === AT(id) ? 'world' : key === TRIP(id) ? 'journey' : key === DATES(id) ? 'calendar' : null;
/** All of it together, for the start page. */
export const shelf = { list: worlds, keep, forget };
export const journeyIn = (id: string) => keptAs(TRIP(id));
