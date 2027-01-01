// A generated world as a flat map: the fog Atlas lays over it, and the party that travels on it without any 3D land.
import { describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { charted, homeOf } from '../src/generator/chart';
import { hexCentre, key, neighbours } from '../src/generator/hex';
import { FLAT } from '../src/map/bridge';
import { flatMap } from '../src/obsidian/flat';
import { fogFor, fogOver, strips } from '../src/obsidian/fog';
import type { Fog } from '../src/obsidian/fog';
import { RULES } from '../src/map/rules';
import { setOut } from '../src/party/journey';
import type { State } from '../src/party/journey';

vi.setConfig({ testTimeout: 60_000 }); // a whole world takes a second or two, and longer on a busy computer
const inside = (points: { x: number; y: number }[], x: number, y: number) => { let on = false; points.forEach((a, i) => { const b = points[(i || points.length) - 1]; if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) on = !on; }); return on; };
/** Whether there is fog in the middle of this hex, once all of it is laid and lifted in turn. */
const foggy = (fog: Fog[], q: number, r: number) => { const [x, y] = FLAT.to(...hexCentre(q, r)); return fog.reduce((on, f) => (f.type === 'rectangle' ? x >= f.x && x <= f.x + f.width && y >= f.y && y <= f.y + f.height : inside(f.points, x, y)) ? !f.isErasing : on, false); };
const around = (q: number, r: number) => [[q, r], ...neighbours(q, r)].map(([a, b]) => key(a, b));

describe('fog', () => {
  it('lies over the whole land but for what is explored', () => {
    const seen = new Set([...around(7, 13), ...around(9, 13), ...around(-4, 2)]), fog = fogOver(seen);
    for (let q = -10; q < 20; q++) for (let r = -5; r < 20; r++) expect(foggy(fog, q, r), `${q},${r}`).toBe(!seen.has(key(q, r)));
  });
  it('takes one outline for hexes side by side, and one for each piece', () => { expect(strips(['3,5', '1,5', '2,5'])).toHaveLength(1); expect(strips(['1,5', '3,5'])).toHaveLength(2); expect(strips(['1,5', '1,6'])).toHaveLength(2); expect(strips([])).toEqual([]); });
  it('leaves no gap between two rows', () => { const cut = strips(around(7, 13)), [x, y] = FLAT.to(...hexCentre(7, 13)); for (let a = 0; a < 6.28; a += .05) for (const d of [40, 50, 56, 60]) expect(cut.some(p => inside(p, x + Math.cos(a) * d, y + Math.sin(a) * d)), `${a} ${d}`).toBe(true); });
  it('changes only where something is new, and comes back over what is no longer explored', () => {
    const was = new Set(around(7, 13)), now = new Set([...was, ...around(8, 13)]), more = fogFor(was, now); expect(fogFor(was, was)).toEqual([]); expect(more.every(f => f.isErasing)).toBe(true); expect(foggy([...fogOver(was), ...more], 9, 13)).toBe(false);
    const back = fogFor(now, was); expect(back.every(f => !f.isErasing)).toBe(true); const all = [...fogOver(now), ...back]; expect(foggy(all, 9, 13)).toBe(true); expect(foggy(all, 7, 13)).toBe(false);
  });
});

describe('the party on the flat map', async () => {
  const { chart } = await makeWorld('1'), hexes = charted(chart), sea = hexes.find(h => h.t === 'water')!, land = hexes.findLast(h => h.t !== 'water')!;
  const kept = (state: State | null) => { const box = { state, view: {} as any }; return { box, journey: { read: () => structuredClone(box), write: (s: any) => { box.state = structuredClone(s); } } }; };
  it('sets out from home, and what lies around it is explored', () => { const { box, journey } = kept(null), map = flatMap(chart, journey, null, RULES); expect(map.at()).toEqual(homeOf(chart)); expect(new Set(box.state!.seen)).toEqual(new Set(around(...homeOf(chart)))); });
  it('goes on from where it was, and that is written down', () => {
    const { box, journey } = kept({ ...setOut([land.q, land.r]), t: 90, miles: 40 }), map = flatMap(chart, journey, { id: 'g', name: 'Gulls' }, RULES); expect(map.at()).toEqual([land.q, land.r]); expect(map.party?.name).toBe('Gulls');
    expect(map.go(sea.q, sea.r)).toBeNull(); expect(box.state).toMatchObject({ q: sea.q, r: sea.r, mode: 'ship', t: 90, miles: 40 }); expect(box.state!.seen).toEqual(expect.arrayContaining(around(sea.q, sea.r)));
    expect(map.go(land.q, land.r)).toBeNull(); expect(box.state!.mode).toBe('foot');
  });
  it('reaches every hex of the world, and none beyond it', () => {
    const { box, journey } = kept(null), map = flatMap(chart, journey, null, RULES); for (const h of [hexes[0], hexes.at(-1)!]) expect(map.go(h.q, h.r)).toBeNull(); const was = box.state; expect(map.go(500, 500)).toMatch(/no land/); expect(box.state).toEqual(was);
  });
  it('keeps its way of travelling where there are no rules', () => { const { box, journey } = kept(null), map = flatMap(chart, journey, null, { ...RULES, free: true }); map.go(sea.q, sea.r); expect(box.state!.mode).toBe('foot'); });
  it('goes on by the first that can, when its means of travel is off the list, and that is written down', () => {
    for (const [at, mode] of [[land, 'foot'], [sea, 'ship']] as const) { const { box, journey } = kept({ ...setOut([at.q, at.r]), mode: 'gone' }); flatMap(chart, journey, null, RULES); expect(box.state!.mode).toBe(mode); }
  });
  it('knows the towns by name', () => { const h = hexes[chart.towns[0][0]], map = flatMap(chart, kept(null).journey, null, RULES); expect(map.where(h.q, h.r)).toBe(h.town!.name); });
});
