// The list of places the party knows, as the button with the pin opens it on both maps. No DOM.
import type { Lattice } from '../generator/hex';
import type { Spot } from '../generator/types';
import { esc } from './markup';

const GROUPS = { Cities: 'City', Towns: 'Town', Villages: 'Village', 'Points of interest': 'Dungeon', Regions: 'Region', Maps: 'Map' };
/** i: what its button carries, to tell which one was pressed. */
export interface Listing { name: string; kind: string; i: number }
/** The places by their kind, in the order they come in. open: the groups that are unfolded. Nothing where no place is known. */
export const placesMenu = (places: Listing[], open: ReadonlySet<string>) => Object.entries(GROUPS).map(([name, kind]) => {
  const own = places.filter(p => p.kind === kind);
  return own.length ? `<details data-group="${name}" ${open.has(name) ? 'open' : ''}><summary>${name}<span>${own.length}</span></summary><ul>${own.map(p => `<li><button data-i="${p.i}">${esc(p.name)}${kind === 'Dungeon' ? `<span>${kind}</span>` : ''}</button></li>`).join('')}</ul></details>` : '';
}).join('');

/** The hex of a region that lies nearest to its middle, in the world. */
export function middle({ hexCentre }: Pick<Lattice, 'hexCentre'>, hexes: Spot[]): [number, number] {
  const p = hexes.map(h => hexCentre(...h)), mean = (j: 0 | 1) => p.reduce((s, v) => s + v[j], 0) / p.length, x = mean(0), z = mean(1), far = (v: [number, number]) => Math.hypot(v[0] - x, v[1] - z);
  return p.reduce((a, b) => far(b) < far(a) ? b : a);
}
