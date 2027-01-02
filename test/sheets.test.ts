// What a journey writes to the character sheets: what is noted of it on the way, when the GM is asked, and how that goes to the plugin that keeps them, and back again.
import type { Plugin } from 'obsidian';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { charted } from '../src/generator/chart';
import type { Chart } from '../src/generator/chart';
import { latticeOf } from '../src/generator/hex';
import type { Spot } from '../src/generator/types';
import { camped, idled, slept, type Walk } from '../src/map/clock';
import { RULES, SYSTEMS, type Rules } from '../src/map/rules';
import { travels } from '../src/map/travel';
import { flatMap } from '../src/obsidian/flat';
import { CharacterSheets, sheetApi, usual, type Answer, type Asked, type SheetApi } from '../src/obsidian/sheets';
import { setOut, type State } from '../src/party/journey';
import { dies, ordersOf, tally, type Due } from '../src/party/sheets';

vi.mock('obsidian', () => ({ Modal: class {}, Notice: class {}, Setting: class {} }));
vi.setConfig({ testTimeout: 15_000, hookTimeout: 30_000 });
const dawn: Walk = { t: 8, walked: 0, rested: 8, pushed: 0 }, long = (n = 1): Due => ({ k: 'rest', long: true, n }), short = (n = 1): Due => ({ k: 'rest', long: false, n }), save = (dc: number): Due => ({ k: 'save', dc }), tick = () => new Promise(f => setTimeout(f));

describe('what is noted on the way', () => {
  it('counts every long rest in a wait, and none that is not done', () => {
    expect(slept(dawn, idled(dawn, 23))).toBe(0); expect(slept(dawn, idled(dawn, 24))).toBe(1); expect(slept(dawn, idled(dawn, 72))).toBe(3); expect(slept(dawn, camped(dawn))).toBe(1); // 16 hours after the last one, and 8 more
  });
  it('tells it once, in order, when the party stops', () => {
    const offer = vi.fn(async () => null), all = tally(offer, RULES); all.stopped(1); expect(offer).not.toHaveBeenCalled();
    all.spent(dawn, idled(dawn, 1), true); all.spent(dawn, idled(dawn, 1), true); all.saved(2, 1); all.spent(dawn, camped(dawn)); all.spent(dawn, idled(dawn, 5)); all.stopped(1); all.stopped(1);
    expect(offer).toHaveBeenCalledExactlyOnceWith([short(2), save(12), save(13), long()]);
  });
  it('takes a short rest that completes a long one for the long one', () => { const offer = vi.fn(async () => null), all = tally(offer, RULES), late = idled(dawn, 23); all.spent(late, idled(late, 1), true); all.stopped(1); expect(offer).toHaveBeenCalledExactlyOnceWith([long()]); });
  it('asks to take back only the step that Undo took back, and only once', async () => {
    const one = vi.fn(async () => {}), two = vi.fn(async () => {}), offer = vi.fn().mockResolvedValueOnce(one).mockResolvedValueOnce(two), all = tally(offer, RULES); for (const step of [1, 2]) { all.saved(1, 0); all.stopped(step); }
    all.undone(3); all.undone(2); all.undone(2); await tick(); expect(two).toHaveBeenCalledOnce(); expect(one).not.toHaveBeenCalled();
  });
});

describe('what is written', () => {
  const due = [save(11), save(12), long(2), save(11)], failed = new Map([[0, new Set(['a', 'b'])], [1, new Set(['a'])], [3, new Set(['b'])]]);
  it('goes in the order it happened, with saves in a row at once', () => { expect(ordersOf(due, failed)).toEqual([{ levels: 2, who: ['a'] }, { levels: 1, who: ['b'] }, { rest: 'long' }, { rest: 'long' }, { levels: 1, who: ['b'] }]); expect(ordersOf([save(11)], new Map())).toEqual([]); });
  it('never adds more than kills', () => { const many = Array.from({ length: 8 }, (_, i) => save(11 + i)); expect(ordersOf(many, new Map(many.map((_, i) => [i, new Set(['a'])])))).toEqual([{ levels: 6, who: ['a'] }]); });
  it('warns of a death on the way, though a long rest follows, and not where the rest comes first', () => {
    const bad = new Map([[0, new Set(['a'])]]), late = new Map([[1, new Set(['a'])]]); expect(dies('a', 5, ordersOf([save(11), long()], bad))).toBe(true); expect(dies('a', 5, ordersOf([long(), save(11)], late))).toBe(false); expect(dies('a', 4, ordersOf([save(11)], bad))).toBe(false); expect(dies('b', 5, ordersOf([save(11)], bad))).toBe(false);
  });
});

describe('a crew at sea', () => {
  const sea = (crew?: false) => { const S: State = { ...setOut([0, 0]), mode: 'ship', crew }, toll = { spent: vi.fn(), saved: vi.fn(), stopped: vi.fn(), undone: vi.fn() }, L = latticeOf(undefined as any), way = travels({ S, rules: { ...RULES, hex: 30 }, L, hex: k => ({ q: +k.split(',')[0], r: 0, t: 'water' }) as any, pairs: new Set(), icy: () => false, fronts: () => [], toll }); return { S, toll, way }; };
  it('gives the party its long rests, and none where the party works the ship', async () => {
    const nights = async (crew?: false) => { const { toll, way } = sea(crew); let n = 0; toll.spent.mockImplementation((from: Walk, to: Walk) => { n += slept({ ...from }, to); }); await way.journey([[0, 0], [1, 0], [2, 0]], false, { gone: () => false, checks: () => null, entered() {}, camp: async () => false, meet: async () => {}, saves: async () => 'on' }); return n; };
    expect(await nights()).toBe(1); expect(await nights(false)).toBe(0);
  });
});

describe('the flat map', () => {
  let chart: Chart, first: State, near: Spot, far: Spot;
  beforeAll(async () => {
    ({ chart } = await makeWorld('1')); const hexes = charted(chart), home = hexes[chart.home], L = latticeOf(chart); first = { ...setOut([home.q, home.r]), sky: 7, wild: 7, fog: true };
    const reach = (n: number) => hexes.filter(h => h.t !== 'water' && L.apart([h.q, h.r], [home.q, home.r]) === n).map((h): Spot => [h.q, h.r]).find(at => { const { map } = open(); map.go(...at); const { way } = map.told(); return way && 'offer' in way && way.offer.trip; })!; near = reach(1); far = reach(9);
  });
  const open = (meets?: any, rules: Rules = RULES) => { const box = { state: first }, back = vi.fn(async () => {}), offer = vi.fn(async (_: Due[]) => back), map = flatMap(chart, { read: () => structuredClone({ state: box.state, view: {} }), write: s => { box.state = structuredClone(s); } }, { id: 'p', name: 'P' }, rules, meets, undefined, undefined, false, offer); return { box, map, offer, back }; };
  const wolves = { checks: { on: true, by: 'watch', every: .5, chance: 100 }, roll: async () => ({ text: 'Wolves' }) };

  it('asks after a rest or a long wait, and not after a short one or a move', async () => {
    const { map, offer } = open(); map.go(...near); await map.rest(3); expect(offer).not.toHaveBeenCalled(); await map.rest('short'); expect(offer).toHaveBeenLastCalledWith([short()]); await map.rest('long'); expect(offer).toHaveBeenLastCalledWith([long()]); await map.rest(72); expect(offer).toHaveBeenLastCalledWith([long(3)]); expect(offer).toHaveBeenCalledTimes(3);
  });
  it('does not offer a rest that an encounter broke off', async () => { const { map, offer } = open(wolves); await map.rest('short'); await map.rest('long'); expect(map.told().met).toBeTruthy(); expect(offer).not.toHaveBeenCalled(); });
  it('asks once for a journey, when it is over, with its saves or its rests', async () => {
    const a = open(); a.map.go(...far); let there = false; const job = a.map.count(false).then(() => { there = true; }); while (!there) { expect(a.offer).not.toHaveBeenCalled(); a.map.answer('on'); await tick(); } await job;
    expect(a.offer).toHaveBeenCalledOnce(); expect(a.offer.mock.calls[0][0]).toEqual(Array.from({ length: a.box.state.pushed }, (_, i) => save(11 + i))); expect(a.box.state.pushed).toBeGreaterThan(0);
    const b = open(); b.map.go(...far); await b.map.count(true); expect(b.offer).toHaveBeenCalledExactlyOnceWith([long(expect.any(Number) as unknown as number)]);
  });
  it('goes back to the sheets with Undo, for that step alone', async () => {
    const { map, back } = open(); await map.rest('short'); map.go(...near); map.undo(); await tick(); expect(back).not.toHaveBeenCalled(); map.undo(); await tick(); expect(back).toHaveBeenCalledOnce(); map.undo(); await tick(); expect(back).toHaveBeenCalledOnce();
  });
  it('still asks for the saves that were made when the map goes while it waits for more', async () => {
    const { map, offer } = open(); map.go(...far); const job = map.count(false), saves = () => vi.waitFor(() => { if (!('saves' in (map.told().way ?? {}))) throw Error('none'); }, { interval: 1 }); await saves(); map.answer('on'); await tick(); await saves(); map.end(); await job; expect(offer).toHaveBeenCalledOnce(); expect(offer.mock.calls[0][0][0]).toEqual(save(11));
  });
});

describe('the plugin that keeps the sheets', () => {
  const GIBBS = 'characters/Gibbs.md', ADA = 'characters/Ada.md', WOLF = 'wolf.md';
  /** Keeps the levels of Exhaustion alone. bad: a note that cannot be written. */
  function keeper({ version = 1, bad = '' } = {}) {
    const level: Record<string, number> = { [GIBBS]: 1, [ADA]: 0 }, calls: unknown[][] = [], receipts = new Map<object, () => Answer[]>();
    const change = (all: string[], f: (n: number) => number) => { const was = { ...level }, answers = all.map((c): Answer => { if (c === bad) return { character: c, name: c, status: 'failed', reason: 'It is locked.' }; level[c] = f(level[c]); return { character: c, name: c.slice(11, -3), status: 'done', exhaustion: level[c] }; }), receipt = {}, is = { ...level }; receipts.set(receipt, () => all.filter(c => c !== bad).map((c): Answer => { if (level[c] !== is[c]) return { character: c, name: c.slice(11, -3), status: 'skipped', reason: 'It has changed.' }; level[c] = was[c]; return { character: c, name: c, status: 'done' }; })); return { answers, receipt }; };
    const api: SheetApi = { version, look: async all => all.map((c): Answer => c in level ? { character: c, name: c.slice(11, -3), status: 'done', exhaustion: level[c] } : { character: c, name: 'Wolf', status: 'skipped', reason: 'Not a character.' }), rest: async (all, kind) => { calls.push(['rest', all, kind]); return change(all, n => kind === 'long' ? Math.max(0, n - 1) : n); }, addExhaustion: async (all, n) => { calls.push(['more', all, n]); return change(all, m => m + n); }, undo: async r => { calls.push(['undo']); return receipts.get(r)!(); } };
    return { api, level, calls };
  }
  function desk(api: unknown, { id = 'my-dnd-vault', people = [{ name: 'Gibbs', path: GIBBS }, { name: 'Ada', path: ADA }] as { name: string; path: string | null }[] | null, rules = RULES, answer = new Map() as Map<number, Set<string>> | null } = {}) {
    const plugins: Record<string, { api?: unknown }> = { [id]: { api } }, ends: (() => void)[] = [], kept: { sheets?: boolean } = {}, talk = { ask: vi.fn(async (_: Asked) => answer), takeBack: vi.fn(async (_: string[]) => true), tell: vi.fn() };
    const plugin = { app: { plugins: { plugins } }, register: (f: () => void) => ends.push(f) } as unknown as Plugin, sheets = new CharacterSheets(plugin, { members: () => people && { name: 'The Five', people }, rules: () => rules, kept, save: vi.fn() }, talk); return { sheets, talk, kept, plugins, plugin, off: () => ends.forEach(f => f()) };
  }

  it('is found under either name, and only at the version that is known', () => {
    for (const id of ['my-dnd-vault', 'fifth-edition-vault']) expect(sheetApi(desk(keeper().api, { id }).plugin.app)).toBeTruthy(); for (const api of [undefined, {}, keeper({ version: 2 }).api]) expect(sheetApi(desk(api).plugin.app)).toBeNull(); expect(sheetApi(desk(keeper().api, { id: 'other' }).plugin.app)).toBeNull();
  });
  it('is asked from the start by the rules of 2024 and custom ones, and otherwise once the GM wants it', () => {
    expect([SYSTEMS.dnd2024.rules, { ...RULES, day: 9 }, SYSTEMS.dnd2014.rules, SYSTEMS.generic.rules].map(usual)).toEqual([true, true, false, false]); const { sheets, kept } = desk(keeper().api, { rules: SYSTEMS.dnd2014.rules }); expect(sheets.on).toBe(false); sheets.on = true; expect(kept).toEqual({ sheets: true }); expect(sheets.on).toBe(true);
  });
  it('says nothing without it, switched off, or for a party without characters', async () => {
    const off = desk(keeper().api); off.sheets.on = false; for (const d of [desk(undefined), off, desk(keeper().api, { people: null }), desk(keeper().api, { people: [{ name: 'Wolf', path: WOLF }] })]) { expect(await d.sheets.offer('p', [long()])).toBeNull(); expect(d.talk.ask).not.toHaveBeenCalled(); expect(d.talk.tell).not.toHaveBeenCalled(); }
  });
  it('writes nothing until the GM agrees, and names who is left out', async () => {
    const { api, calls } = keeper(), d = desk(api, { answer: null, people: [{ name: 'Gibbs', path: GIBBS }, { name: 'Wolf', path: WOLF }, { name: 'Nobody', path: null }] }); expect(await d.sheets.offer('p', [long()])).toBeNull(); expect(calls).toEqual([]);
    expect(d.talk.ask.mock.calls[0][0]).toMatchObject({ party: 'The Five', who: [{ name: 'Gibbs', exhaustion: 1 }], out: ['Wolf has no character sheet.', 'Nobody: its note could not be found.'] });
  });
  it('writes it in order, and takes it back in the other', async () => {
    const { api, level, calls } = keeper(), d = desk(api, { answer: new Map([[0, new Set([ADA])]]) }), back = await d.sheets.offer('p', [save(11), long()]); expect(calls).toEqual([['more', [ADA], 1], ['rest', [GIBBS, ADA], 'long']]); expect(level).toEqual({ [GIBBS]: 0, [ADA]: 0 }); expect(d.talk.tell).toHaveBeenLastCalledWith('Updated on the character sheets: Ada and Gibbs.');
    await back!(); expect(d.talk.takeBack).toHaveBeenCalledWith(['1 level of Exhaustion: Ada', 'Long rest: Gibbs and Ada']); expect(level).toEqual({ [GIBBS]: 1, [ADA]: 0 }); expect(d.talk.tell).toHaveBeenLastCalledWith('Taken back from the character sheets.');
  });
  it('leaves the sheets when the GM wants that after Undo', async () => { const { api, level } = keeper(), d = desk(api), back = await d.sheets.offer('p', [long()]); d.talk.takeBack.mockResolvedValue(false); await back!(); expect(level[GIBBS]).toBe(0); });
  it('writes the others when one note fails, and tells which did not', async () => { const { api, level } = keeper({ bad: ADA }), d = desk(api); expect(await d.sheets.offer('p', [long()])).toBeTruthy(); expect(level[GIBBS]).toBe(0); expect(d.talk.tell).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('It is locked.'), true); });
  it('goes on after an order that is refused as a whole', async () => { const { api, calls } = keeper(); api.addExhaustion = async () => { throw Error('No.'); }; vi.spyOn(console, 'error').mockImplementationOnce(() => {}); const d = desk(api, { answer: new Map([[0, new Set([ADA])]]) }); await d.sheets.offer('p', [save(11), long()]); expect(calls).toHaveLength(1); expect(d.talk.tell).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('1 level of Exhaustion. Ada: No.'), true); });
  it('names a sheet that has changed since', async () => { const { api, level } = keeper(), d = desk(api), back = await d.sheets.offer('p', [long()]); level[GIBBS] = 3; await back!(); expect(level[GIBBS]).toBe(3); expect(d.talk.tell).toHaveBeenLastCalledWith(expect.stringContaining('Gibbs: It has changed.'), true); });
  it('takes nothing back once the other plugin is another one', async () => { const { api, calls } = keeper(), d = desk(api), back = await d.sheets.offer('p', [long()]); d.plugins['my-dnd-vault'] = { api: keeper().api }; await back!(); expect(calls.flat()).not.toContain('undo'); expect(d.talk.tell).toHaveBeenLastCalledWith(expect.stringContaining('left as they are'), true); });
  it('asks nothing once this plugin is off', async () => { const d = desk(keeper().api); d.off(); expect(await d.sheets.offer('p', [long()])).toBeNull(); expect(d.talk.ask).not.toHaveBeenCalled(); });
});
