// A world on the website, in 2D or in 3D (sides.ts). The 3D map, and three.js with it, is fetched when somebody first asks for it.
import { sheetsOf } from '../generator/chart';
import type { Chart } from '../generator/chart';
import { openIn, shardsOf } from '../generator/shards';
import type { ArtStyle } from '../map/art';
import { mountSides } from '../map/sides';
import { mountFlat } from '../map/viewer';
import type { Almanac } from '../party/calendar';
import type { Journey } from '../party/journey';

/** flat: whether it begins in 2D. flipped: the other map was chosen. changed: the world has one more shard. keeps: the world is kept in this browser. art: the style it is drawn in; styled: another was chosen on the map. almanac: keeps the calendar of this world. */
export interface Shown { own: Journey; almanac: Almanac; flat: boolean; player: boolean; perf: boolean; keeps: boolean; art: ArtStyle; styled: (art: ArtStyle) => void; worlds?: () => void; flipped: (flat: boolean) => void; changed: (chart: Chart) => void }
export interface Both { /** The world or its journey was changed in another window. */ heed(chart?: Chart): void; /** Another art style was chosen there. */ restyle(art: ArtStyle): void; /** Its calendar was changed there. */ dated(): void; dispose(): void }

export function mountBoth(element: HTMLElement, chart: Chart, { own, almanac, flat, player, perf, keeps, art, styled, worlds, flipped, changed }: Shown): Both {
  const shards = () => shardsOf(chart, more => { chart = more; changed(more); both.again(); }), onArt = (next: ArtStyle) => { art = next; styled(next); };
  const both = mountSides(element, {
    flat, flipped, sheet: (place, near) => mountFlat(place, chart, { player, own, almanac, shards: shards(), near, worlds, art, onArt }), fault: 'The 3D map could not be loaded. Reload the page to try again.',
    async solid() { const { mountHexcrawl } = await import('../index'); return place => mountHexcrawl(place, { maps: sheetsOf(chart), almanac, art, onArt, village: () => undefined, city: () => undefined, lies: openIn(chart), shards: shards() }, { player, perf, worlds, keeps, own }); },
  });
  return { heed(more) { if (more) { chart = more; both.again(); } else both.view?.heed(); }, restyle(next) { if (next === art) return; art = next; both.again(); }, dated() { if (!both.view) both.again(); }, dispose() { both.dispose(); } };
}
