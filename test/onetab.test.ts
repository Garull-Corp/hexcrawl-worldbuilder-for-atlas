// Where a scene opens while Atlas has a map tab already.
import { expect, it } from 'vitest';
import type { App } from 'obsidian';
import { oneMapTab } from '../src/obsidian/onetab';

const MAIN = 'main window', scene = (name: string) => ({ extension: 'atlasmap', name }) as any;
/** As much of Obsidian as its tabs need. Each tab is written as what it shows. */
function tabs(...shown: string[]) {
  class Leaf {
    opened: string[] = []; root = MAIN; deferred = false; closed = false; constructor(public type: string) {}
    get view() { return { getViewType: () => this.type }; } get parent() { return this.root; } detach() { this.closed = true; }
    async loadIfDeferred() { this.deferred = false; } async openFile(file: any, _state?: any) { if (this.deferred) throw Error('not loaded'); this.opened.push(file.name); }
  }
  const all = shown.map(t => new Leaf(t)), active: Leaf[] = [], plugins: Record<string, unknown> = { 'atlas-vtt': {} };
  const app = { plugins: { plugins }, workspace: { rootSplit: MAIN, getLeavesOfType: (t: string) => all.filter(l => l.type === t), revealLeaf: async () => {}, setActiveLeaf: (l: Leaf) => { active.push(l); } } };
  return { all, active, plugins, Leaf, end: oneMapTab(app as unknown as App, Leaf.prototype as any) };
}

it('a scene opens in the map tab there is, from either side of it', async () => {
  const { all: [left, map, right], active } = tabs('markdown', 'atlas-vtt', 'markdown'); await left.openFile(scene('Cave')); await right.openFile(scene('Tavern'));
  expect(map.opened).toEqual(['Cave', 'Tavern']); expect([left, right].flatMap(l => l.opened)).toEqual([]); expect([left.closed, right.closed]).toEqual([false, false]); expect(active).toEqual([map, map]);
});
it('a blank tab made for the scene is closed, and one opened in the background stays there', async () => {
  const { all: [blank, map], active } = tabs('empty', 'atlas-vtt'); await blank.openFile(scene('Cave'), { active: false }); expect(map.opened).toEqual(['Cave']); expect(blank.closed).toBe(true); expect(active).toEqual([]);
});
it('a map tab that has not loaded yet is loaded first', async () => {
  const { all: [note, map] } = tabs('markdown', 'atlas-vtt'); map.deferred = true; await note.openFile(scene('Cave')); expect(map.opened).toEqual(['Cave']);
});
it('everything else opens where it did', async () => {
  const { all: [note, map, aside], plugins } = tabs('markdown', 'atlas-vtt', 'markdown'); await note.openFile({ extension: 'md', name: 'Note' }); await map.openFile(scene('Cave')); aside.root = 'another window'; await aside.openFile(scene('Tavern'));
  delete plugins['atlas-vtt']; await note.openFile(scene('Mine')); expect([note, map, aside].map(l => l.opened)).toEqual([['Note', 'Mine'], ['Cave'], ['Tavern']]);
  const first = tabs('empty'); await first.all[0].openFile(scene('Cave')); expect(first.all[0].opened).toEqual(['Cave']); expect(first.all[0].closed).toBe(false);
});
it('it ends with the plugin, also when another has stepped in after it', async () => {
  const a = tabs('markdown', 'atlas-vtt'); a.end(); await a.all[0].openFile(scene('Cave')); expect(a.all[0].opened).toEqual(['Cave']);
  const b = tabs('markdown', 'atlas-vtt'), ours = b.Leaf.prototype.openFile, theirs = function (this: any, f: any, s: any) { return ours.call(this, f, s); }; b.Leaf.prototype.openFile = theirs; b.end();
  expect(b.Leaf.prototype.openFile).toBe(theirs); await b.all[0].openFile(scene('Cave')); expect(b.all[0].opened).toEqual(['Cave']);
});
