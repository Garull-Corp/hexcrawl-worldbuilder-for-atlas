// The weather on the flat map: the drawings Atlas gets for it, what players are kept from, and what is left alone of the GM's.
import { describe, expect, it } from 'vitest';
import { FLATTOP, POINTY, key } from '../src/generator/hex';
import type { Lattice } from '../src/generator/hex';
import { flatOf } from '../src/map/bridge';
import { footing, frontsOver, omenOf } from '../src/map/omen';
import { ROUND, markOf, reach, type Front } from '../src/map/weather';
import { ATLAS } from '../src/maps';
import { Skies, aired, redrawn } from '../src/obsidian/skies';
import type { SkyStore } from '../src/obsidian/skies';
import { ICE, sceneWeather, tints, veiled } from '../src/obsidian/tint';
import type { Drawing, Mark, SceneWeather } from '../src/obsidian/tint';
import { RULES } from '../src/map/rules';
import { setOut } from '../src/party/journey';

const RED = '#c0261c', BLUE = '#1f63b8', front = (f: Partial<Front>): Front => ({ id: 'a', kin: 'a', kind: 'storm', x: 0, z: 0, r: 200, shape: ROUND, power: 1, vx: 0, vz: 0, wanders: false, seed: .5, cold: 0, dry: 0, ...f });
type P = { x: number; y: number };
const inside = (p: P[], x: number, y: number) => { let on = false; p.forEach((a, i) => { const b = p[(i || p.length) - 1]; if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) on = !on; }); return on; };
const aroundOn = (L: Lattice, q: number, r: number) => [[q, r], ...L.neighbours(q, r)].map(([a, b]) => key(a, b)), marks = (keys: Iterable<string>, color = RED): Mark[] => [...keys].map(k => { const [q, r] = k.split(',').map(Number); return { q, r, color }; });
const fills = (d: Drawing[]) => d.filter(d => d.fill), lines = (d: Drawing[]) => d.filter(d => !d.fill);
/** The fills over the middle of a hex. */
const overOn = (L: Lattice, d: Drawing[], q: number, r: number) => { const [x, y] = flatOf(L).to(...L.hexCentre(q, r)); return fills(d).filter(f => inside(f.points, x, y) && !f.holes?.some(h => inside(h, x, y))); };
const around = (q: number, r: number) => aroundOn(POINTY, q, r), { hexAt, hexCentre } = POINTY;

describe.each([POINTY, FLATTOP].map(L => [L.tops, L] as const))('the tint over hexes with tops that are %s', (_, L) => {
  const { neighbours } = L, around = (q: number, r: number) => aroundOn(L, q, r), over = (d: Drawing[], q: number, r: number) => overOn(L, d, q, r), hexUnder = (p: P) => key(...L.hexAt(...flatOf(L).from(p.x, p.y)));
  it('covers each hex once in its own colour, and no other', () => {
    const red = new Set([...around(4, 7), ...around(-3, -6), '9,9']), blue = new Set([...around(7, 7)].filter(k => !red.has(k))), seen = new Set(around(5, 7)), all = tints(L, [...marks(red), ...marks(blue, BLUE)], seen), as = (k: string, c: string) => seen.has(k) ? c : veiled(c);
    for (let q = -8; q < 13; q++) for (let r = -10; r < 13; r++) { const k = key(q, r); expect(over(all, q, r).map(d => d.color), k).toEqual(red.has(k) ? [as(k, RED)] : blue.has(k) ? [as(k, BLUE)] : []); }
  });
  it('leaves a hole where there is no weather, and tints what lies in the hole', () => {
    const ring = new Set(around(4, 7).flatMap(k => around(...k.split(',').map(Number) as [number, number]))); for (const k of around(4, 7)) ring.delete(k);
    const all = tints(L, marks([...ring, '4,7']), ring); expect(over(all, 4, 7)).toHaveLength(1); for (const [q, r] of neighbours(4, 7)) expect(over(all, q, r)).toEqual([]); for (const k of ring) expect(over(all, ...k.split(',').map(Number) as [number, number])).toHaveLength(1);
    expect(fills(all).map(d => d.holes?.length ?? 0).sort()).toEqual([0, 1]);
  });
  it('keeps from the players what they have not explored', () => {
    const seen = new Set(around(4, 7)), all = tints(L, marks(around(5, 7)), seen); for (const k of around(5, 7)) { const [d] = over(all, ...k.split(',').map(Number) as [number, number]); expect(!!d.hidden, k).toBe(!seen.has(k)); }
    for (const d of all.filter(d => !d.hidden)) for (const p of d.points) { const [x, y] = [p.x, p.y], near = [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5]].map(([a, b]) => hexUnder({ x: x + a, y: y + b })); expect(near.some(k => seen.has(k))).toBe(true); } // no corner of it beyond the explored hexes
  });
  it('has its line where the weather ends, not where the explored land does', () => {
    const storm = around(5, 7), all = lines(tints(L, marks(storm), new Set(around(4, 7)))), long = all.reduce((sum, d) => sum + d.points.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - d.points[i].x, p.y - d.points[i].y), 0), 0), whole = lines(tints(L, marks(storm), new Set())), alone = whole[0].points.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - whole[0].points[i].x, p.y - whole[0].points[i].y), 0);
    expect(whole).toHaveLength(1); expect(whole[0].points.at(-1)).toEqual(whole[0].points[0]); expect(long).toBeCloseTo(alone, 0); expect(new Set(all.map(d => !!d.hidden))).toEqual(new Set([true, false]));
  });
  it('hides the water where it is ice, without a line of its own', () => {
    const seen = new Set(around(4, 7)), all = tints(L, marks(around(5, 7), ICE), seen); expect(lines(all)).toEqual([]); for (const k of around(5, 7)) { const [d] = over(all, ...k.split(',').map(Number) as [number, number]); expect(d.color).toBe(ICE); expect(d.opacity).toBeGreaterThan(.5); expect(!!d.hidden).toBe(!seen.has(k)); }
  });
  it('is brighter under the fog, and no two kinds look alike there', () => { const all = ['#ff6a00', RED, '#7d3fc4', BLUE, '#2aa3cf', '#a8590c', '#5fe0e6'].map(veiled); expect(new Set(all).size).toBe(7); for (const c of all) expect(c).toMatch(/^#[0-9a-f]{6}$/); expect(veiled('#808080')).toMatch(/^#[0-9a-f]{6}$/); });
  it('lies on the floor, locked, and is nothing where there is no weather', () => { const all = tints(L, marks(['1,1']), new Set()); expect(all.every(d => d.layer === 'map' && d.locked && d.hidden)).toBe(true); expect(fills(all)[0]).toMatchObject({ width: 0, fill: 'solid' }); expect(tints(L, [], new Set(['1,1']))).toEqual([]); });
  it('takes a real sky in few drawings, hex for hex as 3D marks it', () => {
    const all = frontsOver([ATLAS[0]], { sky: 77, wild: 5 })(40), marked = reach(L, all), d = tints(L, [...marked.values()].map(({ q, r, front }) => ({ q, r, color: markOf(front) })), new Set(marked.keys())); expect(marked.size).toBeGreaterThan(100); expect(d.length).toBeLessThan(300);
    for (let q = -30; q < 30; q++) for (let r = -40; r < 30; r++) { const m = marked.get(key(q, r)); expect(over(d, q, r).map(f => f.color)).toEqual(m ? [markOf(m.front)] : []); }
  });
});

describe('the drawings of a scene', () => {
  const a = tints(POINTY, marks(around(4, 7)), new Set()), b = tints(POINTY, marks(around(5, 7)), new Set()), gm = { mine: { id: 'mine', color: '#fff' } };
  it('are changed only when the weather is, and the GM\'s own stay', () => {
    const one = redrawn(gm, a, 1)!; expect(one.mine).toBe(gm.mine); expect(Object.keys(one)).toHaveLength(1 + a.length); expect(Object.entries(one).every(([id, d]) => (d as { id: string }).id === id)).toBe(true); expect(redrawn(one, a, 2)).toBeNull();
    const two = redrawn(one, b)!; expect(two.mine).toBe(gm.mine); expect(Object.keys(two).filter(id => id in one)).toEqual(['mine']); expect(redrawn(two, [])).toEqual(gm); expect(redrawn(gm, [])).toBeNull();
  });
});

describe('Atlas\'s own weather', () => {
  it('looks like what the party stands in, and blows where it goes', () => {
    const felt = (f: Partial<Front>) => sceneWeather(POINTY, { front: front(f), amount: 1 }); expect([{}, { cold: 1 }, { dry: 1 }, { kind: 'rain' }, { kind: 'rain', cold: 1 }, { kind: 'rain', dry: 1 }, { kind: 'fog' }, { kind: 'ash' }].map(f => felt(f as Partial<Front>)!.kind)).toEqual(['rain', 'snow', 'sand', 'rain', 'snow', 'sand', 'mist', 'embers']);
    expect([[0, -50], [50, 0], [0, 50], [-50, 0]].map(([vx, vz]) => felt({ vx, vz })!.direction)).toEqual([0, 90, 180, 270]); expect([[-50, 0], [0, -50]].map(([vx, vz]) => sceneWeather(FLATTOP, { front: front({ vx, vz }), amount: 1 })!.direction)).toEqual([0, 90]); expect(felt({ vx: 95 })!.speed).toBe(1); expect(felt({})!.density).toBeGreaterThan(felt({ kind: 'rain' })!.density); expect(sceneWeather(POINTY, null)).toBeNull();
  });
  const rain: SceneWeather = { kind: 'rain', direction: 90, speed: .5, density: .5 }, snow: SceneWeather = { ...rain, kind: 'snow' }, ours = { set: rain, front: 'a' };
  it('comes, changes and goes', () => { expect(aired(null, undefined, rain, 'a')).toEqual({ set: rain, aired: ours }); expect(aired({ ...rain }, ours, snow, 'b')).toEqual({ set: snow, aired: { set: snow, front: 'b' } }); expect(aired({ ...rain }, ours, null, '')).toEqual({ set: null }); expect(aired({ ...rain }, ours, { ...rain }, 'a')).toEqual({ aired: ours }); });
  it('is remembered as the very same while nothing changes, so that nothing is saved', () => { expect(aired({ ...rain }, ours, { ...rain }, 'a').aired).toBe(ours); expect(aired({ ...rain }, ours, { ...rain }, 'b')).toEqual({ aired: { set: rain, front: 'b' } }); });
  it('leaves alone what the GM set or took away', () => { for (const wanted of [rain, null]) expect(aired(snow, ours, wanted, 'a').set).toBeUndefined(); expect(aired(null, ours, rain, 'a')).toEqual({ aired: ours }); expect(aired(null, ours, snow, 'b').set).toEqual(snow); });
});

describe('a scene', () => {
  const maps = [ATLAS[0]], S = { ...setOut([3, 3]), t: 40, sky: 77, wild: 5, seen: around(3, 3) };
  /** A scene of Atlas's, as far as the weather goes. */
  const scene = (lacks: string[] = []) => { const state = { objects: { drawings: { mine: { id: 'mine' } } as Record<string, unknown> }, weather: null as SceneWeather | null, setDrawings(all: Record<string, unknown>) { count.writes++; if (!quiet) count.steps++; state.objects.drawings = all; }, setSceneWeather(w: SceneWeather | null) { state.weather = w; } }, count = { writes: 0, steps: 0 }; let quiet = false; for (const k of lacks) delete (state as Record<string, unknown>)[k]; return { state, count, store: { temporal: { getState: () => lacks.includes('untracked') ? {} : { untracked: (job: () => void) => { quiet = true; job(); quiet = false; } } }, getState: () => state } as SkyStore }; };
  const skies = (moving = false) => new Skies({ land: () => maps, grid: POINTY, rules: RULES, moving, lies: () => true });
  it('follows the clock and comes back with it, in no step of Atlas\'s undo', () => {
    const { state, count, store } = scene(), sky = skies(); sky.show(S, store, {}); const then = Object.keys(state.objects.drawings); expect(then.length).toBeGreaterThan(5); sky.show(S, store, {}); expect(count.writes).toBe(1);
    sky.show({ ...S, t: 60 }, store, {}); expect(Object.keys(state.objects.drawings)).not.toEqual(then); sky.show(S, store, {}); expect(Object.keys(state.objects.drawings)).toEqual(then); expect(count).toEqual({ writes: 3, steps: 0 });
  });
  it('has none of it once the weather is switched off', () => { const { state, store } = scene(), sky = skies(); expect(sky.show(S, store, {})!.words).toBeTruthy(); expect(sky.show({ ...S, weather: false }, store, {})).toBeNull(); expect(Object.keys(state.objects.drawings)).toEqual(['mine']); });
  it('still says what the weather is where Atlas lacks a part', () => { for (const lacks of [['setDrawings'], ['untracked'], ['objects'], ['setSceneWeather', 'weather']]) { const { count, store } = scene(lacks); expect(skies(true).show(S, store, {})!.words).toBeTruthy(); expect(count.steps).toBe(0); } });
  it('gets moving weather only if the GM wants it', () => {
    const at = frontsOver(maps, S), f = at(40).find(f => f.kind === 'storm' && f.power > .6)!, [q, r] = hexAt(f.x, f.z), wet = { ...S, q, r }, a = scene(), b = scene(), k: { sky?: unknown } = {}; expect(omenOf(POINTY, at(40), ...hexCentre(q, r)).over).not.toBeNull();
    skies().show(wet, a.store, {}); expect(a.state.weather).toBeNull(); skies(true).show(wet, b.store, k as object); expect(b.state.weather).not.toBeNull(); expect(k.sky).toBeTruthy(); skies().show(wet, b.store, k as object); expect(b.state.weather).toBeNull(); expect(k.sky).toBeUndefined();
  });
});

describe('the words', () => {
  it('name what is over the party with what it does, and else what is coming', () => {
    const o = omenOf(POINTY, [front({})], 0, 0, RULES); expect(o.words).toBe('Storm over the party.'); expect(o.effect).toBe(RULES.skies.Storm); expect(omenOf(POINTY, [front({})], 0, 0, { ...RULES, effects: false }).effect).toBe('');
    expect(omenOf(POINTY, [front({ x: -560, vx: 50 })], 0, 0).words).toBe('Storm 5 hexes west. Coming this way, about 8 h off.'); expect(omenOf(POINTY, [front({ x: -560, vz: 50 })], 0, 0).words).toBe('Storm 5 hexes west. Heading south, passing by.'); expect(omenOf(POINTY, [], 0, 0)).toMatchObject({ front: null, words: 'No bad weather in sight.' });
  });
  it('say what the dial shows: the weather over the party, and not what is only coming', () => { expect(omenOf(POINTY, [front({})], 0, 0).looks).toBe('Storm'); expect(omenOf(POINTY, [front({ x: -560, vx: 50 })], 0, 0).looks).toBe('Clear'); expect(omenOf(POINTY, [], 0, 0).looks).toBe('Clear'); });
  it('give no hours and no way for one that wanders', () => { expect(omenOf(POINTY, [front({ x: -560, vx: 50, wanders: true })], 0, 0).words).toBe('Storm 5 hexes west. It wanders, and nobody can tell where to.'); });
  it('tell a party on the ice how long it holds', () => {
    const S = { q: 0, r: 0, t: 10, mode: 'foot', ice: true }, until = (h: number) => (_q: number, _r: number, t: number) => t < h; expect(footing(S, until(99))).toBe('The party stands on ice.'); expect(footing(S, until(15))).toMatch(/cracking/); expect(footing(S, until(5))).toMatch(/broken up/);
    expect(footing({ ...S, ice: undefined }, until(5))).toBe(''); expect(footing({ ...S, mode: 'ship' }, until(5))).toBe(''); expect(omenOf(POINTY, [], 0, 0, RULES, footing(S, until(99))).words).toBe('No bad weather in sight. The party stands on ice.');
  });
});
