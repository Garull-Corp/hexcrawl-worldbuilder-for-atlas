// What someone wants to see of a world before they agree on it: its realms and their capitals, by name and place, and how much there is of the rest.
import { chartedOpen, type AzgaarWorld, type Chart } from '../generator/chart';

/** x and y: how far along the map, 0 to 1. */
export interface Spotted { name: string; x: number; y: number }
export interface Overview { realms: Spotted[]; capitals: Spotted[]; towns: number; rivers: number; dangers: number }

/** The largest realm first, each named at the piece of its own land that is nearest its middle. open: whether a point of the map is to be seen; in a world of shards the rest is not told of. */
export function overview(A: AzgaarWorld, C: Chart, open: (x: number, y: number) => boolean = () => true): Overview {
  const land = new Map<number, number[]>(), { p, h, state } = A.cells, at = (name: string, x: number, y: number) => ({ name, x: x / A.width, y: y / A.height });
  state.forEach((s, c) => { if (s && h[c] >= 20 && open(...p[c]) && (!C.open || C.open.includes(String.fromCharCode(96 + s)))) { const of = land.get(s); if (of) of.push(c); else land.set(s, [c]); } });
  const realms = [...land].sort((a, b) => b[1].length - a[1].length).map(([s, own]) => {
    const x = own.reduce((n, c) => n + p[c][0], 0) / own.length, y = own.reduce((n, c) => n + p[c][1], 0) / own.length, off = (c: number) => Math.hypot(p[c][0] - x, p[c][1] - y), mid = own.reduce((a, b) => off(b) < off(a) ? b : a);
    return at(A.states.find(o => o.i === s).name, ...p[mid]);
  });
  return { realms, capitals: A.burgs.filter(b => b.capital && open(b.x, b.y)).map(b => at(b.name, b.x, b.y)), ...chartedOpen(C) };
}
