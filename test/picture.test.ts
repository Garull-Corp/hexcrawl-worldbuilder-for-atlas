// The picture of a scene and its fog, in Atlas's undo: neither is a step of the GM's, and the picture on screen stays the one drawn last.
import { beforeEach, expect, it, vi } from 'vitest';
import { POINTY } from '../src/generator/hex';
import { AtlasScenes } from '../src/obsidian/atlas';

vi.mock('obsidian', () => ({ Notice: class {}, TFile: class {}, Modal: class {}, Setting: class {}, Component: class {}, MarkdownRenderer: {}, normalizePath: (p: string) => p }));
beforeEach(() => { vi.stubGlobal('window', { setTimeout: () => 0 }); });

/** A scene at the front, whose store tells apart what is done inside untracked() and what is not. */
function scene(k: object, background: string) {
  const steps: string[] = [], quiet: string[] = []; let within = false; const did = (what: string) => (within ? quiet : steps).push(what);
  const state = { background, setBackground(p: string) { state.background = p; did(p); }, addFogOperations() { did('fog'); } };
  const kept = { path: 'ours', pictures: ['a.jpg', 'a-2.jpg', 'a-3.jpg'], explored: 'old', at: [0, 0], ...k } as { drawn?: number; explored: string; bared?: string };
  const files = new Set(['ours', 'a.jpg', 'a-2.jpg', 'a-3.jpg']), vault = { getFileByPath: (p: string) => files.has(p) ? { path: p } : null, modifyBinary: async () => {}, createBinary: async (p: string) => { files.add(p); } };
  const scenes = Object.create(AtlasScenes.prototype), own: Record<string, unknown> = {
    front: () => 'ours', keptAt: () => kept, kept, live: { map: { state: () => ({ seen: ['0,0'] }) } }, tabs: { grid: POINTY, chart: {} }, plugin: { app: { vault } }, save() {}, still() {}, cut: async (): Promise<unknown> => null, sight: () => 'new', picture: async () => ({ toBlob: (f: (b: Blob) => void) => f(new Blob(['x'])) }),
    store: { getState: () => state, temporal: { getState: (): object => ({ untracked(job: () => void): void { within = true; try { job(); } finally { within = false; } } }) } },
  };
  for (const name in own) Object.defineProperty(scenes, name, { value: own[name] });
  return { scenes, state, kept, steps, quiet };
}
it('is drawn anew without a step in the undo', async () => {
  const s = scene({}, 'a-2.jpg'); await s.scenes.repaint(); expect(s.steps).toEqual([]); expect(s.quiet).toEqual(['a-3.jpg']); expect(s.kept).toMatchObject({ drawn: 2, explored: 'new' });
});
it('comes back when an undo brings an older one, and is no step then either', () => {
  for (const older of ['a.jpg', 'a-2.jpg']) { const s = scene({ drawn: 2 }, older); s.scenes.renew(); expect(s.state.background).toBe('a-3.jpg'); expect(s.steps).toEqual([]); s.scenes.renew(); expect(s.quiet).toEqual(['a-3.jpg']); }
});
it('leaves a picture of the GM\'s own, and scenes of before, as they are', () => {
  for (const s of [scene({ drawn: 2 }, 'mine.png'), scene({}, 'a-2.jpg')]) { const was = s.state.background; s.scenes.renew(); expect(s.state.background).toBe(was); expect(s.quiet).toEqual([]); }
});
it('lifts the fog without a step in the undo', () => { const s = scene({ bared: '' }, 'a-2.jpg'); s.scenes.lift(); expect(s.steps).toEqual([]); expect(s.quiet).toEqual(['fog']); expect(s.kept.bared).toBe('0,0'); });
