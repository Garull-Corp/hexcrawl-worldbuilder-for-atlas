// A world on the website, in 2D or in 3D (sides.ts). The 3D map, and three.js with it, is fetched when somebody first asks for it.
import { sheetsOf } from '../generator/chart';
import type { Chart } from '../generator/chart';
import { openIn, shardsOf } from '../generator/shards';
import { mountSides } from '../map/sides';
import { mountFlat } from '../map/viewer';
import type { Journey } from '../party/journey';

/** flat: whether it begins in 2D. flipped: the other map was chosen. changed: the world has one more shard. keeps: the world is kept in this browser. */
export interface Shown { own: Journey; flat: boolean; player: boolean; perf: boolean; keeps: boolean; worlds?: () => void; flipped: (flat: boolean) => void; changed: (chart: Chart) => void }
export interface Both { /** The world or its journey was changed in another window. */ heed(chart?: Chart): void; dispose(): void }

export function mountBoth(element: HTMLElement, chart: Chart, { own, flat, player, perf, keeps, worlds, flipped, changed }: Shown): Both {
  const shards = () => shardsOf(chart, more => { chart = more; changed(more); both.again(); });
  const both = mountSides(element, {
    flat, flipped, sheet: (place, near) => mountFlat(place, chart, { player, own, shards: shards(), near, worlds }), fault: 'The 3D map could not be loaded. Reload the page to try again.',
    async solid() { const { mountHexcrawl } = await import('../index'); return place => mountHexcrawl(place, { maps: sheetsOf(chart), village: () => undefined, city: () => undefined, lies: openIn(chart), shards: shards() }, { player, perf, worlds, keeps, own }); },
  });
  return { heed(more) { if (more) { chart = more; both.again(); } else both.view?.heed(); }, dispose() { both.dispose(); } };
}
