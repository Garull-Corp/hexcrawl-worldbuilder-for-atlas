// The type of a scene's grid: it stays that of the hexes on its picture, whatever is chosen in Atlas.
import { beforeEach, expect, it, vi } from 'vitest';
import { FLATTOP, POINTY } from '../src/generator/hex';
import type { Lattice } from '../src/generator/hex';
import { AtlasScenes } from '../src/obsidian/atlas';

const said = vi.hoisted(() => [] as string[]);
vi.mock('obsidian', () => ({ Notice: class { constructor(t: string) { said.push(t); } }, TFile: class {}, Modal: class {}, Setting: class {}, Component: class {}, MarkdownRenderer: {}, normalizePath: (p: string) => p }));
beforeEach(() => { said.length = 0; });

/** A scene at the front, with this grid. there: what is remembered of it; without, it is none of ours. */
function scene(L: Lattice, type: string, there = 'ours') {
  const grid = { type, size: 100, offsetX: 7, offsetY: 3, color: '#123456' }, shown: string[] = [], unlisted = vi.fn((job: () => void) => job()), state = { grid, setGrid(g: typeof grid) { state.grid = g; } };
  const scenes = Object.assign(Object.create(AtlasScenes.prototype), { tabs: { grid: L, chart: { seed: 5, ...L.flat && { tops: 'flat' } }, name: 'Sagria' }, scenes: { [L.flat ? '5-flat/' : '5/']: { path: 'ours' } } });
  for (const [k, v] of Object.entries({ front: () => there, store: { getState: () => state, temporal: { getState: () => ({ untracked: unlisted }) } }, renderer: { getGridSystem: () => ({ setGridType: (t: string) => shown.push(t) }) } })) Object.defineProperty(scenes, k, { value: v });
  return { hold: (tell?: boolean) => scenes.hold(tell), state, shown, unlisted };
}
it.each([[POINTY, 'hex-vertical', 'hex-horizontal'], [FLATTOP, 'hex-horizontal', 'hex-vertical'], [FLATTOP, 'hex-horizontal', 'square'], [POINTY, 'hex-vertical', 'gridless']] as const)('is put back, and the GM is told why', (L, right, other) => {
  const s = scene(L, other); s.hold(); expect(s.state.grid).toEqual({ type: right, size: 100, offsetX: 0, offsetY: 0, color: '#123456' }); expect(s.shown).toEqual([right]); expect(s.unlisted).toHaveBeenCalledOnce(); // Undo in Atlas does not bring it back
  expect(said).toHaveLength(1); expect(said[0]).toContain(`The hexes of Sagria have a ${L.tops} top`); s.hold(); expect(said).toHaveLength(1);
});
it('is left alone where it is right, and in scenes that were not made here', () => { const right = scene(FLATTOP, 'hex-horizontal'), other = scene(FLATTOP, 'square', 'another scene'); for (const s of [right, other]) { const was = s.state.grid; s.hold(); expect(s.state.grid).toBe(was); expect(s.shown).toEqual([]); } expect(said).toEqual([]); });
