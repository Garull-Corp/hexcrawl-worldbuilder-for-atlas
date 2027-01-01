// A map that was closed stays closed, and one that goes over to another party begins again.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mountHexcrawl } from '../src/index';
import { runHexcrawl } from '../src/map/hexcrawl';
import type { Bridge } from '../src/map/bridge';
import type { Journey, State } from '../src/party/journey';

const panel = vi.hoisted(() => ({ again: () => {} }));
vi.mock('../src/map/hexcrawl', () => ({ runHexcrawl: vi.fn(async () => {}) }));
vi.mock('../src/party/roster-panel', () => ({ rosterPanel: (_: unknown, __: unknown, ___: unknown, ____: unknown, again: () => void) => { panel.again = again; } }));

const journey = (q: number): Journey => ({ read: () => ({ state: { q } as State, view: {} }), write() {} }), own = journey(0);
const gone = vi.fn(), bridge = (id: string | null) => ({ gone, roster: { followed: () => id && { id, name: 'Gulls' }, journey: () => journey(5) } }) as unknown as Bridge;
const mount = (b?: Bridge) => mountHexcrawl({ replaceChildren() {} } as unknown as HTMLElement, { maps: [{ name: 'Land' }] as any, village: null as any, city: null as any }, { own, bridge: b });
const maps = () => vi.mocked(runHexcrawl).mock.calls;

beforeEach(() => { vi.mocked(runHexcrawl).mockClear(); gone.mockClear(); const el = { hidden: false }; vi.stubGlobal('createDiv', () => ({ querySelector: () => el, replaceChildren() {} })); vi.stubGlobal('DOMParser', class { parseFromString() { return { body: { querySelectorAll: (): Element[] => [], childNodes: [] as Node[] } }; } }); });
afterEach(() => { vi.unstubAllGlobals(); });

it('without a party the journey is the one that was given', async () => { mount(); await Promise.resolve(); expect(maps()).toHaveLength(1); expect(maps()[0][3]).toBe(own); expect(maps()[0][6]).toBeNull(); });
it('with one it is the party\'s', async () => { mount(bridge('g')); await Promise.resolve(); expect(maps()[0][3].read().state).toEqual({ q: 5 }); expect(maps()[0][6]).toEqual({ id: 'g', name: 'Gulls' }); });
it('a map begins again, and the one before it is told to stop', async () => {
  mount(bridge('g')); await Promise.resolve(); const first = maps()[0][1]; panel.again(); await Promise.resolve(); expect(first.aborted).toBe(true); expect(gone).toHaveBeenCalledOnce(); expect(maps()).toHaveLength(2); expect(maps()[1][1].aborted).toBe(false);
});
it('a map closed at once never begins', async () => { mount().dispose(); await Promise.resolve(); await Promise.resolve(); expect(maps()).toHaveLength(0); });
it('but not once it was closed', async () => { const map = mount(bridge('g')); await Promise.resolve(); map.dispose(); panel.again(); await Promise.resolve(); expect(maps()).toHaveLength(1); expect(maps()[0][1].aborted).toBe(true); });
