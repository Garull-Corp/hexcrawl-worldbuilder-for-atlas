// A world that is played in 2D only: no 3D map comes up over its scene, by whatever way one is asked for.
import { expect, it, vi } from 'vitest';
import { AtlasScenes } from '../src/obsidian/atlas';
import { wayTold } from '../src/start/start';

vi.mock('obsidian', () => ({ Notice: class {}, TFile: class {}, Modal: class {}, Setting: class {}, Component: class {}, MarkdownRenderer: {}, normalizePath: (p: string) => p }));
vi.mock('../src/azgaar/worker?worker', () => ({ default: class {} }));

/** The scene of world 5 in front. only: the worlds that are in 2D only. now: the world the plugin is in. */
function scene(only: string[], flat = true, now = 5) {
  const kept = { path: 'ours', flat, at: [0, 0] }, mount = vi.fn(() => ({ dispose: vi.fn() })), tell = vi.fn();
  const scenes = Object.assign(Object.create(AtlasScenes.prototype), {
    solid: false, mounted: null, live: null, scenes: { '5/': kept }, save: vi.fn(), skies: { forget() {} }, notes: {}, bridge: () => ({}), company() {}, fold() {}, lay() {}, soon() {}, time() {}, centre() {},
    tabs: { chart: { seed: now }, plain: (w: string) => only.includes(w), mount, close() {} }, stage: { tell, cover() {}, map: { removeClass() {}, toggle() {}, querySelector: (): null => null } },
  });
  for (const [k, value] of Object.entries({ front: () => 'ours', leaf: undefined })) Object.defineProperty(scenes, k, { value, configurable: true }); return { scenes, kept, mount, tell };
}
it('goes over to 3D and back where there are both', () => {
  const { scenes, kept, mount } = scene([]); expect(scenes.bare(false)).toBe(true); scenes.bare(true); expect(scenes.solid).toBe(true); expect(mount).toHaveBeenCalledOnce(); expect(kept.flat).toBe(false); scenes.bare(true); expect(scenes.solid).toBe(false); expect(scenes.mounted).toBeNull();
});
it('has no command, no switch and no map behind the scene in 2D only', async () => {
  const { scenes, mount } = scene(['5']); expect(scenes.bare(false)).toBe(false); expect(scenes.bare(true)).toBe(false); scenes.flip(true); await scenes.show(true); scenes.raise(); expect(scenes.solid).toBe(false); expect(mount).not.toHaveBeenCalled();
});
it('opens flat although it was last seen in 3D, and stays flat when 3D is allowed again', async () => {
  const only = ['5'], { scenes, kept, mount } = scene(only, false); await scenes.show(!kept.flat); expect(scenes.solid).toBe(false); expect(kept.flat).toBe(true); only.length = 0; await scenes.show(!kept.flat); expect(mount).not.toHaveBeenCalled(); expect(scenes.bare(false)).toBe(true);
});
it('closes the 3D map on screen when the GM chooses 2D only, and offers it again when not', () => {
  const only: string[] = [], { scenes, kept, tell } = scene(only); scenes.bare(true); const { dispose } = scenes.mounted; only.push('5'); scenes.again(); expect(dispose).toHaveBeenCalledOnce(); expect(scenes.mounted).toBeNull(); expect(scenes.solid).toBe(false); expect(kept.flat).toBe(true);
  only.length = 0; tell.mockClear(); scenes.again(); expect(tell).toHaveBeenCalledWith(false); expect(scenes.mounted).toBeNull();
});
it('goes by the world of the scene in front, not by the one there was before', () => { expect(scene(['6'], true, 6).scenes.bare(false)).toBe(true); expect(scene(['5'], true, 6).scenes.bare(false)).toBe(false); });
it('takes over from the 2D map in the tab once the GM is in the scene, and not before', async () => {
  const close = vi.fn(), leaf = {}, recent = { leaf: {} as unknown }, notes = { live: {} as unknown }, { scenes } = scene([]), company = vi.fn();
  Object.assign(scenes, { live: { home: 'sheet' }, notes, company, inFront: '', turned() {}, rule() {}, hold() {}, plugin: { app: { workspace: { getMostRecentLeaf: () => recent.leaf } } }, show: vi.fn() }); scenes.tabs.close = close; scenes.stage.el = { show() {} }; Object.defineProperty(scenes, 'leaf', { value: leaf });
  await scenes.attend(); expect(close).not.toHaveBeenCalled(); expect(company).not.toHaveBeenCalled(); expect(scenes.live).not.toBeNull(); // Atlas came on while the GM is in the tab
  scenes.leave(); recent.leaf = leaf; await scenes.attend(); expect(close).toHaveBeenCalledOnce(); expect(scenes.live).toBeNull(); expect(notes.live).toBeNull(); expect(company).toHaveBeenCalledOnce();
});
it('leaves a 3D map in the tab alone', async () => {
  const close = vi.fn(), leaf = {}, { scenes } = scene([]), live = { home: 'tab' }; Object.assign(scenes, { live, inFront: '', turned() {}, rule() {}, hold() {}, plugin: { app: { workspace: { getMostRecentLeaf: () => leaf } } }, show: vi.fn() }); scenes.tabs.close = close; scenes.stage.el = { show() {} }; Object.defineProperty(scenes, 'leaf', { value: leaf });
  await scenes.attend(); expect(close).not.toHaveBeenCalled(); expect(scenes.live).toBe(live);
});
it('says what each way is, and what it needs', () => {
  expect(wayTold(true, true)).toContain('journeys move the clock'); expect(wayTold(false, true)).toContain('opens as an Atlas scene in 2D'); expect(wayTold(false, false)).toContain('opens in 3D in a tab'); expect(wayTold(true, false)).toContain('2D map in a tab'); for (const able of [true, false]) expect(wayTold(true, able)).toContain('no 3D map');
});
