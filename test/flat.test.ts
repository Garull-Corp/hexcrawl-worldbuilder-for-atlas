// A generated world as a flat map: the fog Atlas lays over it, and the party that travels on it without any 3D land.
import { describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { chartOf, charted, homeOf, sheetsOf } from '../src/generator/chart';
import { FLATTOP, POINTY, key } from '../src/generator/hex';
import type { Lattice } from '../src/generator/hex';
import { kindOf } from '../src/generator/world';
import { camped, daylight, idled, longTold, spanAt } from '../src/map/clock';
import { flatOf } from '../src/map/bridge';
import { flatMap } from '../src/map/flatmap';
import { fogFor, fogOver, strips } from '../src/map/fog';
import type { Fog } from '../src/map/fog';
import { RULES } from '../src/map/rules';
import { ROUND, type Front } from '../src/map/weather';
import type { Checks } from '../src/party/encounters';
import { setOut } from '../src/party/journey';
import type { State } from '../src/party/journey';

vi.setConfig({ testTimeout: 60_000 }); // a whole world takes a second or two, and longer on a busy computer
const inside = (points: { x: number; y: number }[], x: number, y: number) => { let on = false; points.forEach((a, i) => { const b = points[(i || points.length) - 1]; if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) on = !on; }); return on; };
/** Whether there is fog in the middle of this hex, once all of it is laid and lifted in turn. */
const foggyOn = (L: Lattice, fog: Fog[], q: number, r: number) => { const [x, y] = flatOf(L).to(...L.hexCentre(q, r)); return fog.reduce((on, f) => (f.type === 'rectangle' ? x >= f.x && x <= f.x + f.width && y >= f.y && y <= f.y + f.height : inside(f.points, x, y)) ? !f.isErasing : on, false); };
const aroundOn = (L: Lattice, q: number, r: number) => [[q, r], ...L.neighbours(q, r)].map(([a, b]) => key(a, b));

const both = [POINTY, FLATTOP].map(L => [L.tops, L] as const);

describe.each(both)('fog over hexes with tops that are %s', (_, L) => {
  const around = (q: number, r: number) => aroundOn(L, q, r), foggy = (fog: Fog[], q: number, r: number) => foggyOn(L, fog, q, r);
  it('lies over the whole land but for what is explored', () => {
    const seen = new Set([...around(7, 13), ...around(9, 13), ...around(-4, 2)]), fog = fogOver(L, seen);
    for (let q = -10; q < 20; q++) for (let r = -5; r < 20; r++) expect(foggy(fog, q, r), `${q},${r}`).toBe(!seen.has(key(q, r)));
  });
  it('takes one outline for hexes side by side, and one for each piece', () => { expect(strips(L, ['3,5', '1,5', '2,5'])).toHaveLength(1); expect(strips(L, ['1,5', '3,5'])).toHaveLength(2); expect(strips(L, ['1,5', '1,6'])).toHaveLength(2); expect(strips(L, [])).toEqual([]); });
  it('leaves no gap between two rows', () => { const cut = strips(L, around(7, 13)), [x, y] = flatOf(L).to(...L.hexCentre(7, 13)); for (let a = 0; a < 6.28; a += .05) for (const d of [40, 50, 56, 60]) expect(cut.some(p => inside(p, x + Math.cos(a) * d, y + Math.sin(a) * d)), `${a} ${d}`).toBe(true); });
  it('changes only where something is new, and comes back over what is no longer explored', () => {
    const was = new Set(around(7, 13)), now = new Set([...was, ...around(8, 13)]), more = fogFor(L, was, now); expect(fogFor(L, was, was)).toEqual([]); expect(more.every(f => f.isErasing)).toBe(true); expect(foggy([...fogOver(L, was), ...more], 9, 13)).toBe(false);
    const back = fogFor(L, now, was); expect(back.every(f => !f.isErasing)).toBe(true); const all = [...fogOver(L, now), ...back]; expect(foggy(all, 9, 13)).toBe(true); expect(foggy(all, 7, 13)).toBe(false);
  });
});

const made = makeWorld('1');
describe.each(both)('the party on the flat map, with tops that are %s', async (_, L) => {
  const around = (q: number, r: number) => aroundOn(L, q, r), { world, chart: first } = await made, chart = L.flat ? chartOf(world, 'flat') : first, hexes = charted(chart), sea = hexes.find(h => h.t === 'water')!, land = hexes.findLast(h => h.t !== 'water')!;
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
  it('lists the places it has explored, and a region once three of its hexes are', () => {
    const town = hexes.find(h => h.town)!, dark = hexes.find(h => h.danger)!, [name, own] = chart.regions.find(([, of]) => of.length > 5)!, keys = own.slice(0, 3).map(i => key(hexes[i].q, hexes[i].r)), at = (seen: string[]) => flatMap(chart, kept({ ...setOut([town.q, town.r]), seen }).journey, null, RULES).places();
    expect(at([key(town.q, town.r)])).toMatchObject([{ name: town.town!.name, kind: town.town!.type.replace(/^./, c => c.toUpperCase()), x: L.hexCentre(town.q, town.r)[0], z: L.hexCentre(town.q, town.r)[1] }]);
    expect(at([key(dark.q, dark.r)])).toMatchObject([{ name: dark.danger!.name, kind: 'Dungeon' }]);
    expect(at(keys.slice(0, 2)).some(p => p.kind === 'Region')).toBe(false); expect(at(keys).filter(p => p.kind === 'Region').map(p => p.name)).toEqual([name]);
  });
  it('names the place the party is in', () => { const town = hexes.find(h => h.town)!, map = flatMap(chart, kept(setOut([town.q, town.r])).journey, null, RULES); expect(map.told().place).toBe(town.town!.name); map.go(sea.q, sea.r); expect(map.told().place).toBe(map.where(sea.q, sea.r)); });
  it('keeps its way of travelling where there are no rules', () => { const { box, journey } = kept(null), map = flatMap(chart, journey, null, { ...RULES, free: true }); map.go(sea.q, sea.r); expect(box.state!.mode).toBe('foot'); });
  it('goes on by the first that can, when its means of travel is off the list, and that is written down', () => {
    for (const [at, mode] of [[land, 'foot'], [sea, 'ship']] as const) { const { box, journey } = kept({ ...setOut([at.q, at.r]), mode: 'gone' }); flatMap(chart, journey, null, RULES); expect(box.state!.mode).toBe(mode); }
  });
  it('walks onto ice, and stays on foot there when the map is opened again and when the ice is gone', async () => {
    const { box, journey } = kept(null), [x, z] = L.hexCentre(sea.q, sea.r), frost: Front = { id: 'f', kin: 'f', kind: 'frost', x, z, r: 300, shape: ROUND, power: 1, vx: 0, vz: 0, wanders: false, seed: 0, cold: 0, dry: 0 }, roll = vi.fn(async () => ({ text: 'Wolves' })), open = () => flatMap(chart, journey, null, RULES, { checks: { on: true, by: 'watch', every: 4, chance: 100 } as any, roll } as any, undefined, (_, t) => t < 14 ? [frost] : []);
    open().go(sea.q, sea.r); expect(box.state).toMatchObject({ mode: 'foot', ice: true }); const map = open(); expect(map.state().mode).toBe('foot'); await map.rest(4); expect(roll).toHaveBeenLastCalledWith('arctic', expect.anything()); await map.rest(8); expect(box.state!.t).toBeGreaterThan(14); expect(open().state()).toMatchObject({ mode: 'foot', ice: true });
    const wet = hexes.find(h => h.t === 'water' && !h.molten && h !== sea)!; map.go(wet.q, wet.r); expect(box.state!.mode).toBe('ship'); expect(box.state!.ice).toBeUndefined(); expect(map.water(sea.q, sea.r)).toBe(true); expect(map.water(land.q, land.r)).toBe(false);
  });
  it('sees what a party stands on that was set down while no map was there', () => {
    const [x, z] = L.hexCentre(sea.q, sea.r), frost: Front = { id: 'f', kin: 'f', kind: 'frost', x, z, r: 300, shape: ROUND, power: 1, vx: 0, vz: 0, wanders: false, seed: 0, cold: 0, dry: 0 };
    for (const [at, mode, cold, to, ice] of [[sea, 'foot', true, 'foot', true], [sea, 'foot', false, 'ship', undefined], [land, 'ship', false, 'foot', undefined]] as const) {
      const { box, journey } = kept({ ...setOut([at.q, at.r]), mode, placed: true }); flatMap(chart, journey, null, RULES, undefined, undefined, () => cold ? [frost] : []); expect(box.state!.mode).toBe(to); expect(box.state!.ice).toBe(ice); expect(box.state).not.toHaveProperty('placed');
    }
  });
  it('knows the towns by name', () => { const h = hexes[chart.towns[0][0]], map = flatMap(chart, kept(null).journey, null, RULES); expect(map.where(h.q, h.r)).toBe(h.town!.name); });
});

describe('the clock on the flat map', async () => {
  const { chart } = await made, hexes = charted(chart), land = hexes.findLast(h => h.t === 'plains')!, far = hexes.find(h => h.t === 'mountain')!, tired = { ...setOut([land.q, land.r]), t: 15, walked: 6.5, sky: 7, wild: 7 };
  const kept = (state: State | null) => { const box = { state, view: { weather: true } as any, writes: 0 }; return { box, journey: { read: () => structuredClone({ state: box.state, view: box.view }), write: (s: any) => { box.state = structuredClone(s); box.writes++; } } }; };
  const meets = (checks: Partial<Checks> = {}) => ({ checks: { on: true, by: 'watch', every: 4, chance: 100, ...checks } as any, roll: vi.fn(async () => ({ text: 'Wolves' })) });
  const walk = ({ t, walked, rested, pushed, still }: State) => ({ t, walked, rested, pushed, still });

  it('rests and waits by the same sums as the 3D map, and writes it down', async () => {
    for (const [how, goal] of [['short', idled(tired, 1)], ['long', camped(tired)], [7.5, idled(tired, 7.5)], [60, idled(tired, 60)]] as const) {
      const { box, journey } = kept(tired), heard = vi.fn(), map = flatMap(chart, journey, null, RULES, undefined, heard); await map.rest(how); expect(walk(box.state!), String(how)).toEqual(goal); expect(map.told().t).toBe(goal.t); expect(heard).toHaveBeenCalledOnce();
    }
  });
  it('takes no time for a wait of nothing', async () => { const { box, journey } = kept(tired), map = flatMap(chart, journey, null, RULES); for (const h of [0, -3, NaN]) await map.rest(h); expect(box.writes).toBe(0); expect(map.told().undo).toBe(false); });
  it('switches the weather off and on, for the sky as for the journeys', () => {
    const storm: Front = { id: 'a', kin: 'a', kind: 'storm', x: 0, z: 0, r: 600, shape: ROUND, power: 1, vx: 0, vz: 0, wanders: false, seed: .5, cold: 0, dry: 0 }, { box, journey } = kept(tired), fronts = vi.fn((S: State) => S.weather === false ? [] : [storm]), heard = vi.fn(), map = flatMap(chart, journey, null, RULES, undefined, heard, fronts); map.go(far.q, far.r); map.told();
    fronts.mockClear(); map.weather(false); expect(map.state().weather).toBe(false); expect((box.state as any).weather).toBe(false); expect(heard).toHaveBeenCalled(); map.told(); expect(fronts).toHaveBeenCalled(); expect(fronts.mock.calls.every(([S]) => S.weather === false)).toBe(true); map.weather(true); expect(map.state().weather).toBe(true); expect(map.told().undo).toBe(true);
  });
  it('takes no time for a party that is moved', () => { const { box, journey } = kept(tired), map = flatMap(chart, journey, null, RULES); map.go(far.q, far.r); expect(walk(box.state!)).toEqual(walk(tired)); });
  it('tells stamina and day or night, and what a long rest would take', async () => {
    const { journey } = kept(tired), map = flatMap(chart, journey, null, RULES); expect(map.told()).toMatchObject({ t: 15, night: false, worn: false, undo: false, met: null, long: longTold(tired) }); expect(map.told().stamina).toBeCloseTo(1 - 6.5 / 8); expect(map.told().long).toMatch(/can begin 16 hours after/);
    await map.rest(8); expect(map.told().night).toBe(true); expect(flatMap(chart, kept({ ...tired, walked: 9 }).journey, null, RULES).told()).toMatchObject({ stamina: 0, worn: true });
  });
  it('shows no stamina where nobody tires, and still lets time go by', async () => { for (const r of [{ ...RULES, free: true }, { ...RULES, tired: 'never' as const }]) { const m = meets({ chance: r.free ? 100 : 0 }), { box, journey } = kept(tired), map = flatMap(chart, journey, null, r, m); expect(map.told().stamina).toBeNull(); await map.rest(5); expect(box.state!.t).toBe(20); expect(m.roll).not.toHaveBeenCalled(); } });

  it('takes back each rest and each move in turn, with all that came of them', async () => {
    const { box, journey } = kept(tired), heard = vi.fn(), map = flatMap(chart, journey, null, RULES, undefined, heard), first = structuredClone(map.state()); await map.rest('long'); const second = structuredClone(map.state()); map.go(far.q, far.r); expect(map.state().seen.length).toBeGreaterThan(second.seen.length);
    map.undo(); expect(map.state()).toEqual(second); map.undo(); expect(map.state()).toEqual(first); expect(box.state).toMatchObject(tired.seen.length ? tired : { q: land.q, t: 15 }); expect(map.told().undo).toBe(false); const { writes } = box; map.undo(); expect(box.writes).toBe(writes);
  });

  it('breaks a rest off at the hour of an encounter, and goes on with what is left', async () => {
    const m = meets(), { box, journey } = kept(tired), map = flatMap(chart, journey, null, RULES, m); await map.rest('long'); expect(box.state).toMatchObject({ ...idled(tired, 1), met: { text: 'Wolves', t: 16, at: [land.q, land.r], night: false, on: { long: true } } }); expect(m.roll).toHaveBeenCalledWith(kindOf(land), false); expect(map.told().met).toEqual(box.state!.met);
    m.checks.chance = 0; await map.goOn(); expect(walk(box.state!)).toEqual(camped(idled(tired, 1))); expect(map.told().met).toBeNull(); map.undo(); expect(map.told()).toMatchObject({ t: 16, met: { text: 'Wolves' } }); map.undo(); expect(map.told()).toMatchObject({ t: 15, met: null });
  });
  it('goes on waiting for the hours that are left', async () => { const m = meets(), { box, journey } = kept(tired), map = flatMap(chart, journey, null, RULES, m); await map.rest(3); expect(box.state!.met!.on).toEqual({ hours: 2 }); m.checks.chance = 0; await map.goOn(); expect(box.state!.t).toBe(18); });
  it('rolls an encounter anew at the same hour, and is done with it when told so or when the party moves', async () => {
    const m = meets(), { box, journey } = kept(tired), map = flatMap(chart, journey, null, RULES, m); await map.rest(3); m.roll.mockResolvedValue({ text: 'Bears' }); await map.reroll(); expect(box.state!.met).toMatchObject({ text: 'Bears', t: 16, on: { hours: 2 } }); map.part(); expect(map.told().met).toBeNull(); expect(box.state!.met!.gone).toBe(true);
    await map.rest(5); expect(map.told().met).not.toBeNull(); map.go(far.q, far.r); expect(map.told().met).toBeNull();
  });
  it('shows an encounter that stopped a journey, with what there is to go on with', () => {
    const met = { text: 'Wolves', kind: 'plains', night: false, at: [land.q, land.r], t: 15, on: { to: [far.q, far.r], rests: false } } as any, { journey } = kept({ ...tired, met }), map = flatMap(chart, journey, null, RULES, meets()); expect(map.told().met).toEqual(met); expect(map.told().met).toBe(map.told().met);
  });
  it('writes nothing more once the party is followed elsewhere, and is not moved while an encounter is rolled', async () => {
    const m = meets(); let say = (_: any) => {}; m.roll.mockImplementation(() => new Promise(f => { say = f; })); const { box, journey } = kept(tired), map = flatMap(chart, journey, null, RULES, m), job = map.rest(3); expect(box.state!.t).toBe(16); expect(map.go(far.q, far.r)).toMatch(/at rest/); map.undo(); expect(box.state!.t).toBe(16);
    map.end(); const { writes } = box; say({ text: 'Wolves' }); await job; await map.rest('long'); map.undo(); map.part(); expect(box.writes).toBe(writes);
  });
  it('stands on the same terrain as the 3D land', () => { const grown = new Map(sheetsOf(chart).flatMap(s => s.plan.hexes).map(h => [key(h.q, h.r), kindOf(h)])); for (const h of hexes) expect(grown.get(key(h.q, h.r)), key(h.q, h.r)).toBe(kindOf(h)); });
});

describe('the light of a day', () => {
  it('comes between 5 and 6 and goes between 21 and 22, and is the same for the same party', () => {
    const a = daylight(7), b = daylight(7), c = daylight(8); let other = 0; for (let d = 0; d < 60; d++) { expect(a.sunup(d)).toBe(b.sunup(d)); expect(a.sunup(d)).toBeGreaterThanOrEqual(5); expect(a.sunup(d)).toBeLessThan(6); expect(a.sundown(d)).toBeGreaterThanOrEqual(21); expect(a.sundown(d)).toBeLessThan(22); other += +(a.sunup(d) !== c.sunup(d)); } expect(other).toBeGreaterThan(30); expect(spanAt(12, a).night).toBe(false);
  });
});
