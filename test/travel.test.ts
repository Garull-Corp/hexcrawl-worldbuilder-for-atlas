// A journey by the rules: how long it takes, what stops it, and that the flat map counts it as the 3D map does.
import { describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { charted, sheetsOf } from '../src/generator/chart';
import { POINTY, key } from '../src/generator/hex';
import type { Hex, Spot } from '../src/generator/types';
import { camped, walk } from '../src/map/clock';
import { LEAP, RULES, SLOW, type Means, type Rules } from '../src/map/rules';
import { MET, pairsOf, travels, type Country, type Guide } from '../src/map/travel';
import { ROUND, type Front } from '../src/map/weather';
import { flatMap } from '../src/obsidian/flat';
import { wayCard } from '../src/obsidian/clockbar';
import { setOut, type State } from '../src/party/journey';

vi.mock('obsidian', () => ({}));
vi.setConfig({ testTimeout: 15_000 });
const L = POINTY;
/** A strip of land along one row: a letter for each hex. */
const KINDS = { p: 'plains', m: 'mountain', w: 'water', s: 'swamp' } as const;
const strip = (row: string) => new Map([...row].map((c, q): [string, Hex] => [key(q, 0), { q, r: 0, t: KINDS[c as keyof typeof KINDS] } as Hex]));
const front = (at: Spot, more: Partial<Front> = {}): Front => { const [x, z] = L.hexCentre(...at); return { id: 'f', kin: 'f', kind: 'storm', x, z, r: 50, shape: ROUND, power: 1, vx: 0, vz: 0, wanders: false, seed: 0, cold: 0, dry: 0, ...more }; };
const land = (row: string, more: Partial<State> = {}, rules: Partial<Rules> = {}, rest: Partial<Country> = {}) => { const S = { ...setOut([0, 0]), ...more }, hexes = strip(row); return { S, way: travels({ S, rules: { ...RULES, ...rules }, L, hex: k => hexes.get(k), pairs: new Set(), icy: () => false, fronts: () => [], ...rest }) }; };
const guide = (more: Partial<Guide> = {}): Guide => ({ gone: () => false, checks: () => null, entered() {}, camp: vi.fn(async () => false), meet: vi.fn(async () => {}), saves: vi.fn(async () => 'on' as const), ...more });

describe('a journey', () => {
  it('takes 2 hours for 6 miles of open ground, and more over hard ground', () => { const { way } = land('ppm'); expect(way.tripOf(way.findRoute([2, 0])!)).toMatchObject({ hexes: 2, hours: 2 + 2 / .75, far: false, soon: 'Arrive on day 1' }); });
  it('goes as the sums of the clock say, leg by leg', async () => { const { S, way } = land('pppp'), path = way.findRoute([3, 0])!, goal = walk(S, [2, 2, 2], false); expect(await way.journey(path, false, guide())).toEqual({ halted: '', delay: 0 }); expect(S).toMatchObject({ ...goal, q: 3, r: 0, miles: 18 }); });
  it('takes no time in free travel, over anything', async () => { const { S, way } = land('pwwp', {}, { free: true }); await way.journey(way.findRoute([3, 0])!, false, guide()); expect(S).toMatchObject({ t: 8, walked: 0, q: 3 }); });
  it('tells why there is no way', () => { expect(land('pwwp').way.findRoute([3, 0])).toBeNull(); expect(land('pwwp').way.noWay([3, 0])).toBe('No way there over land.'); expect(land('pw').way.noWay([1, 0])).toMatch(/^Open water\..*By ship, Flying/); });
  it('goes by road as if the pace were fast', () => { const pairs = pairsOf([[[0, 0], [1, 0], [2, 0]]]); expect(pairs.has('1,0|0,0')).toBe(true); const { way } = land('ppp', {}, {}, { pairs }); expect(way.tripOf(way.findRoute([2, 0])!).hours).toBeCloseTo(4 / 1.25); });

  it('asks a worn out party for its saves before each hex, and stops where they are not rolled', async () => {
    const on = guide(), a = land('pppppp'); expect(a.way.tripOf(a.way.findRoute([5, 0])!)).toMatchObject({ far: true, soon: 'Too far for one day' }); await a.way.journey(a.way.findRoute([5, 0])!, false, on); expect(on.saves).toHaveBeenCalledExactlyOnceWith(2); expect(a.S).toMatchObject({ q: 5, pushed: 2, t: 18 });
    const b = land('pppppp'); expect(await b.way.journey(b.way.findRoute([5, 0])!, false, guide({ saves: async () => '' }))).toEqual({ halted: '', delay: 0 }); expect(b.S).toMatchObject({ q: 4, t: 16 });
  });
  it('costs stamina only by what tires the party, over land, water and through the air', async () => {
    const go = async (where: Means['where'], tires: boolean, rested: Partial<State> = {}, rules: Partial<Rules> = {}) => { const on = guide(), { S, way } = land(where === 'water' ? 'wwwwww' : 'pppppp', { mode: 'x', ...rested }, { means: [{ ...RULES.means[0], id: 'x', where, tires }], ...rules }), path = way.findRoute([5, 0])!, { far } = way.tripOf(path); await way.journey(path, false, on); return { S, far, saves: vi.mocked(on.saves).mock.calls.length }; };
    for (const where of ['land', 'both', 'water', 'air'] as const) { const a = await go(where, true); expect(a, where).toMatchObject({ far: true, saves: 1, S: { q: 5, t: 18, walked: 10, pushed: 2, still: 18 } }); }
    for (const where of ['land', 'both', 'air'] as const) { const a = await go(where, false, { walked: 8, pushed: 1 }); expect(a, where).toMatchObject({ far: false, saves: 0, S: { q: 5, t: 18, walked: 8, pushed: 1, rested: 8, still: 18 } }); }
    expect((await go('land', false, { walked: 8 }, { gap: 0 })).S).toMatchObject({ walked: 8, still: 18 }); // 10 hours in a cart are no long rest
    expect((await go('water', false, { walked: 8 }, { gap: 0 })).S).toMatchObject({ walked: 0, rested: 16 }); // aboard a ship with a crew they are
    expect((await go('water', false, { walked: 8, crew: false }, { gap: 0 })).S).toMatchObject({ walked: 8, still: 18 });
    expect((await go('land', false, { walked: 8 }, { tired: 'rest' })).S.q).toBe(5);
  });
  it('goes free and slow over anything, for days, with no rest, no save, no storm and no delay', async () => {
    const on = guide(), fronts = () => [front([3, 0])], toll = { spent: vi.fn(), saved: vi.fn(), stopped: vi.fn(), undone: vi.fn() } as any, { S, way } = land('pmwws' + 'p'.repeat(20), { mode: SLOW.id, walked: 8, pushed: 1, pace: 2 }, { weatherSlows: true, gap: 0 }, { fronts, toll }), path = way.findRoute([24, 0])!;
    expect(way.tripOf(path)).toMatchObject({ hexes: 24, hours: 48, far: false, soon: 'Arrive on day 3' }); expect(await way.journey(path, false, on)).toEqual({ halted: '', delay: 0 }); expect(S).toMatchObject({ q: 24, t: 56, walked: 8, rested: 8, pushed: 1, still: 56, miles: 144, pace: 2 }); expect(on.saves).not.toHaveBeenCalled(); expect(on.camp).not.toHaveBeenCalled(); expect(toll.saved).not.toHaveBeenCalled();
  });
  it('can meet something while it goes free and slow', async () => { const { S, way } = land('www', { mode: SLOW.id }); expect((await way.journey(way.findRoute([2, 0])!, false, guide({ checks: () => ({ on: true, by: 'hex', every: 4, chance: 100 }) })))!.halted).toBe(MET); expect(S).toMatchObject({ q: 1, t: 10 }); });
  it('makes camp on the way when told to, and goes no farther where the rules ask for that', async () => {
    const a = land('pppppp'), camp = vi.fn(async (goal: object) => { Object.assign(a.S, goal); return false; }); await a.way.journey(a.way.findRoute([5, 0])!, true, guide({ camp })); expect(camp).toHaveBeenCalledOnce(); expect(a.S).toMatchObject({ q: 5, t: camped({ t: 16, walked: 8, rested: 8, pushed: 0 }).t + 2, walked: 2 });
    const b = land('pppppp', {}, { tired: 'rest' }); expect((await b.way.journey(b.way.findRoute([5, 0])!, false, guide()))!.halted).toMatch(/worn out, and goes no farther without a long rest/); expect(b.S.q).toBe(4);
  });
  it('stops at a storm once, and is slowed by it where the rules say so', async () => {
    const fronts = () => [front([2, 0])], { S, way } = land('pppp', {}, { weatherSlows: true }, { fronts }), path = way.findRoute([3, 0])!; expect(way.tripOf(path)).toMatchObject({ hours: 8 }); expect(way.tripOf(path).more).toContain('2 h of it is due to the weather');
    expect(await way.journey(path, false, guide())).toEqual({ halted: 'A storm has reached the party, and it has stopped.', delay: 2 }); expect(S).toMatchObject({ q: 2, t: 14, braved: ['f'] }); expect(await way.journey(way.findRoute([3, 0])!, false, guide())).toEqual({ halted: '', delay: 0 });
  });
  it('stops for an encounter, with the rest of the way to go on with', async () => {
    const meet = vi.fn(async () => {}), checks = () => ({ on: true, by: 'hex', every: 4, chance: 100 }) as const, { S, way } = land('ppp'); expect((await way.journey(way.findRoute([2, 0])!, true, guide({ meet, checks })))!.halted).toBe(MET); expect(meet).toHaveBeenLastCalledWith({ to: [2, 0], rests: true }); expect(S.q).toBe(1);
    await way.journey(way.findRoute([2, 0])!, true, guide({ meet, checks })); expect(meet).toHaveBeenLastCalledWith(null);
  });
  it('stops before ice that will not hold', async () => { const icy = (q: number, _r: number, t = S.t) => q === 2 && t < 11, { S, way } = land('ppwp', {}, {}, { icy: (...at) => icy(...at) }); expect((await way.journey([[0, 0], [1, 0], [2, 0], [3, 0]], false, guide()))!.halted).toMatch(/ice ahead is cracking/); expect(S.q).toBe(1); });
  it('ends without a word when the map is closed', async () => { const { way } = land('pppppp'); expect(await way.journey(way.findRoute([5, 0])!, false, guide({ gone: () => true }))).toBeNull(); });
});

describe('a move counted on the flat map', async () => {
  const { chart } = await makeWorld('1'), hexes = charted(chart), sheets = sheetsOf(chart), home = hexes[chart.home], grown = new Map(sheets.flatMap(s => s.plan.hexes).map(h => [key(h.q, h.r), h])), roads = pairsOf(sheets.flatMap(s => s.plan.roadPaths));
  const first: State = { ...setOut([home.q, home.r]), sky: 7, wild: 7, fog: true }, kept = (state: State) => { const box = { state }; return { box, journey: { read: () => structuredClone({ state: box.state, view: {} }), write: (s: State) => { box.state = structuredClone(s); } } }; };
  const open = (more: Partial<State> = {}, rules = RULES, meets?: any, fronts?: () => Front[]) => { const { box, journey } = kept({ ...first, ...more }), heard = vi.fn(); return { box, heard, map: flatMap(chart, journey, null, rules, meets, heard, fronts) }; };
  /** The same land as the 3D map has it once all of it is charted. */
  const solid = (S: State) => travels({ S, rules: RULES, L, hex: k => grown.get(k), pairs: roads, icy: () => false, fronts: () => [] });
  const reach = (from: State, n: number) => hexes.filter(h => h.t !== 'water' && L.apart([h.q, h.r], [from.q, from.r]) === n).map((h): Spot => [h.q, h.r]).filter(at => solid({ ...from }).findRoute(at));
  const offer = (map: ReturnType<typeof flatMap>) => { const { way } = map.told(); if (!way || !('offer' in way)) throw Error('no offer'); return way.offer; }, near = reach(first, 2)[0], far = reach(first, 9)[0];

  const asks = (map: ReturnType<typeof flatMap>) => vi.waitFor(() => { const { way } = map.told(); if (!way || !('saves' in way)) throw Error('no saves'); return way.saves; }, { interval: 1 });

  it('has the roads of the 3D map', () => { const own = pairsOf(chart.roads.map(p => p.map((i): Spot => [hexes[i].q, hexes[i].r]))); expect(own.size).toBeGreaterThan(100); expect([...own].sort()).toEqual([...roads].sort()); });
  it('offers the hours the 3D map gives, for each pace and means of travel', () => {
    const goals = [4, 8, 14].flatMap(n => reach(first, n).filter((_, i) => i % 9 === 0).slice(0, 4)); expect(goals.length).toBeGreaterThan(5);
    for (const to of goals) for (const [mode, pace] of [['foot', 0], ['foot', 1], ['foot', 2], ['fly', 1]] as const) { const { map } = open(); map.go(...to); map.choose(mode, pace); const S = { ...first, mode, pace }, way = solid(S); expect(offer(map).trip, `${to} ${mode} ${pace}`).toEqual(way.tripOf(way.findRoute(to)!)); }
  });
  it('takes no time until the GM agrees, and then that of the journey, explored all the way', async () => {
    const { map, box, heard } = open(); map.go(...near); expect(box.state.t).toBe(8); const { trip } = offer(map); expect(map.told().way).toBe(map.told().way); await map.count(false);
    const way = solid({ ...first }), path = way.findRoute(near)!; expect(box.state).toMatchObject({ q: near[0], r: near[1], t: 8 + trip!.hours, walked: trip!.hours, miles: 6 * trip!.hexes }); for (const at of path) expect(box.state.seen).toContain(key(...at)); expect(map.told().way).toBeNull(); expect(heard).toHaveBeenCalledOnce();
    map.undo(); expect(box.state).toMatchObject({ q: first.q, r: first.r, t: 8, walked: 0 }); expect(map.told().undo).toBe(false);
  });
  it('comes to the same end as on the 3D map with long rests', async () => {
    const { map, box } = open(); map.go(...far); expect(offer(map).trip!.far).toBe(true); await map.count(true); const S = { ...first }, way = solid(S); await way.journey(way.findRoute(far)!, true, guide({ camp: async goal => { Object.assign(S, goal); return false; } }));
    for (const k of ['q', 'r', 't', 'walked', 'rested', 'pushed', 'still', 'miles'] as const) expect(box.state[k], k).toBe(S[k]); expect(S.t).toBeGreaterThan(24);
  });
  it('offers the last move only, and nothing once something else happened', async () => {
    const { map } = open(); map.go(...far); map.go(...near); const S = { ...first, q: far[0], r: far[1] }, way = solid(S); expect(offer(map).trip).toEqual(way.tripOf(way.findRoute(near)!)); await map.rest('short'); expect(map.told().way).toBeNull(); map.go(...far); map.undo(); expect(map.told().way).toBeNull(); map.go(...far); map.leave(); expect(map.told().way).toBeNull(); await map.count(false); expect(map.told().t).toBe(9);
    const free = open({}, { ...RULES, free: true }); free.map.go(...far); expect(free.map.told().way).toBeNull();
  });
  it('waits for the saves, holds the party there, and covers again what it did not reach', async () => {
    const { map, box } = open(); map.go(...far); const goal = key(...far), job = map.count(false); expect(await asks(map)).toContain('Constitution save'); expect(box.state.walked).toBeGreaterThanOrEqual(7.99); expect(map.go(...near)).toMatch(/worn out/); const { t } = box.state; map.undo(); await map.rest(3); expect(map.told().t).toBe(t);
    map.answer(''); await job; expect(box.state.t).toBe(t); expect(box.state.seen).not.toContain(goal); expect(map.told().way).toBeNull(); map.undo(); expect(box.state.t).toBe(8);
  });
  it('rests in place of the saves, or goes on with them', async () => {
    const a = open(); a.map.go(...far); const job = a.map.count(false); await asks(a.map); a.map.answer('rest'); await job; expect(a.box.state).toMatchObject({ walked: 0, pushed: 0 }); expect(a.box.state.t).toBe(32);
    const b = open(); b.map.go(...far); let there = false; const on = b.map.count(false).then(() => { there = true; }); while (!there) { b.map.answer('on'); await new Promise(f => setTimeout(f)); } await on; expect(b.box.state).toMatchObject({ q: far[0], r: far[1] }); expect(b.box.state.pushed).toBeGreaterThan(0);
  });
  it('stops for an encounter, and goes on from there, also where the 3D map stopped', async () => {
    const meets = { checks: { on: true, by: 'hex', every: 4, chance: 100 }, roll: vi.fn(async () => ({ text: 'Wolves' })) }, { map, box } = open({}, RULES, meets); map.go(...near); await map.count(false); expect(box.state.met).toMatchObject({ text: 'Wolves', on: { to: near, rests: false } }); expect(map.told()).toMatchObject({ met: { on: { to: near } }, way: null }); const { t } = box.state;
    meets.checks.chance = 0; await map.goOn(); expect(box.state).toMatchObject({ q: near[0], r: near[1] }); expect(box.state.t).toBeGreaterThan(t); expect(map.told().met).toBeNull(); map.undo(); expect(map.told()).toMatchObject({ t, met: { text: 'Wolves' } });
    const sea = hexes.find(h => h.t === 'water')!, met = { text: 'Bears', kind: 'plains', night: false, at: [home.q, home.r], t: 8, on: { to: [sea.q, sea.r], rests: true } } as any, lost = open({ met }, RULES, meets); await lost.map.goOn(); expect(lost.map.told()).toMatchObject({ met: null, t: 8, way: { note: expect.stringMatching(/^Open water/) } });
  });
  it('tells which storm stopped it, until that is read', async () => {
    const path = solid({ ...first }).findRoute(near)!, { map, box } = open({}, RULES, undefined, () => [front(path[1])]); map.go(...near); await map.count(false); expect([box.state.q, box.state.r]).toEqual(path[1]); expect(map.told().way).toEqual({ note: '<strong>A storm has reached the party, and it has stopped.</strong>' }); map.leave(); expect(map.told().way).toBeNull();
  });
  it('tells why a move is no journey, and counts it once the means is another', async () => {
    const sea = hexes.filter(h => h.t === 'water').sort((a, b) => L.apart([a.q, a.r], [home.q, home.r]) - L.apart([b.q, b.r], [home.q, home.r])).at(-1)!, { map, box } = open(); map.go(sea.q, sea.r); const said = offer(map); if (!said.trip) { expect(said.noWay).toBeTruthy(); await map.count(false); expect(box.state.t).toBe(8); }
    map.choose('fly', 2); expect(offer(map)).toMatchObject({ means: { id: 'fly' }, pace: 2, noWay: '' }); await map.count(true); expect(box.state).toMatchObject({ q: sea.q, r: sea.r, mode: 'fly', pace: 2 }); map.undo(); expect(box.state.mode).toBe('foot');
  });
  it('is there at once by Free and Fast, also on water, and the card says so', () => {
    const sea = hexes.find(h => h.t === 'water')!, { map, box } = open({ mode: LEAP.id }); map.go(sea.q, sea.r); expect(box.state).toMatchObject({ q: sea.q, r: sea.r, t: 8, walked: 0, miles: 0, mode: LEAP.id }); expect(box.state.seen.every(k => { const at = k.split(',').map(Number) as Spot; return Math.min(L.apart(at, [home.q, home.r]), L.apart(at, [sea.q, sea.r])) < 2; })).toBe(true);
    expect(offer(map)).toMatchObject({ trip: null, noWay: '', leap: true }); const card = wayCard(map.told().way!, RULES); expect(card).toContain('No time goes by'); expect(card).not.toContain('Count'); expect(card).toContain('data-way="foot"'); map.undo(); expect(box.state).toMatchObject({ q: home.q, r: home.r, mode: LEAP.id }); expect(map.told().undo).toBe(false);
  });
  it('can be chosen for the last move, and leaves the pace of the others as it was', async () => {
    const { map, box } = open({ pace: 2 }); map.go(...far); map.choose(LEAP.id, 2); expect(box.state.mode).toBe(LEAP.id); await map.count(false); expect(box.state.t).toBe(8); map.choose(SLOW.id, 0); const { trip } = offer(map); expect(trip).toMatchObject({ hexes: 9, hours: 18, far: false }); expect(wayCard(map.told().way!, RULES)).not.toContain('camps');
    await map.count(false); expect(box.state).toMatchObject({ q: far[0], r: far[1], t: 26, walked: 0, rested: 8, pushed: 0, mode: SLOW.id, pace: 2 }); map.undo(); expect(box.state).toMatchObject({ q: home.q, r: home.r, t: 8, mode: 'foot', pace: 2 }); expect(map.told().undo).toBe(false);
  });
  it('asks nothing of the character sheets after days of it', async () => {
    const { box, journey } = kept({ ...first, mode: SLOW.id }), asks = vi.fn(async () => {}), map = flatMap(chart, journey, null, RULES, undefined, undefined, undefined, false, asks as any), goal = hexes.reduce((a, b) => L.apart([a.q, a.r], [home.q, home.r]) > L.apart([b.q, b.r], [home.q, home.r]) ? a : b); map.go(goal.q, goal.r); await map.count(false); expect(box.state.t).toBeGreaterThan(48); expect(asks).not.toHaveBeenCalled();
  });
  it('goes on at once after an encounter, when Free and Fast is chosen by then', async () => {
    const on = { to: far, rests: false }, met = { text: 'Bears', kind: 'plains', night: false, at: [home.q, home.r], t: 8, on } as any, { map, box } = open({ met, mode: LEAP.id }, RULES, { checks: { on: true, by: 'hex', every: 4, chance: 100 }, roll: vi.fn() }); await map.goOn(); expect(box.state).toMatchObject({ q: far[0], r: far[1], t: 8 }); expect(map.told().met).toBeNull();
  });
  it('writes nothing more once the party is followed elsewhere', async () => { const { map, box } = open(); map.go(...far); const job = map.count(false); await asks(map); const { t } = box.state; map.end(); await job; map.leave(); expect(box.state.t).toBe(t); });

  it('has a card for each of them, with long rests only where the way is too long', () => {
    const { map } = open(); map.go(...near); const short = wayCard(map.told().way!, RULES); expect(short).toMatch(/<b>\d hex(es)?, [\dhmin ]+<\/b><br>Arrive on day 1\./); expect(short).toContain('Count the time'); expect(short).not.toContain('camps'); map.go(...far); expect(wayCard(map.told().way!, RULES)).toContain('Count it with long rests');
    expect(wayCard({ note: 'Stopped.' }, RULES)).toContain('Stopped.'); expect(wayCard({ saves: '<p>Roll</p>' }, { ...RULES, longName: '<Camp>' })).not.toContain('<Camp>');
  });
});
