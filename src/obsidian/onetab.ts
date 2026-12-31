// Atlas keeps to one map tab. A scene opened in any other tab is folded into it, but of two Atlas (0.25) keeps the left one: a scene opened to the left of the map gave way to the scene that was there before.
// So a scene is opened in Atlas's tab to begin with, and there is never a second. Obsidian has no call for this: its own way to open a file is stepped into. Once Atlas keeps the right one itself, this file can go.
import { pluginsOf } from './inside';
import type { App, OpenViewState, TFile, WorkspaceLeaf, WorkspaceParent } from 'obsidian';

const ATLAS = 'atlas-vtt', SCENE = 'atlasmap';
type Opens = { openFile: (file: TFile, state?: OpenViewState) => Promise<void> };

/** Atlas's tab, where a scene about to open in this one belongs. None if this is that tab, or lies outside the main window's tabs: what goes on in a window of its own, a sidebar or a preview is not ours. */
function mapTab(app: App, leaf: WorkspaceLeaf): WorkspaceLeaf | undefined {
  const { workspace } = app, inTabs = (l: WorkspaceLeaf) => { let up: WorkspaceParent | null = l.parent; while (up && up !== workspace.rootSplit) up = up.parent; return !!up; }; if (!pluginsOf(app)[ATLAS] || !inTabs(leaf)) return;
  const maps = workspace.getLeavesOfType(ATLAS); return maps.includes(leaf) ? undefined : maps.find(inTabs);
}

/** From now on a scene opens in the tab Atlas has. leaves: what Obsidian's tabs are made from. Gives what ends it. */
export function oneMapTab(app: App, leaves: Opens): () => void {
  const was = leaves.openFile; let on = true;
  const open: Opens['openFile'] = async function (this: WorkspaceLeaf, file, state) {
    const map = on && file?.extension === SCENE ? mapTab(app, this) : undefined; if (!map) return was.call(this, file, state) as Promise<void>;
    await map.loadIfDeferred(); await was.call(map, file, state); // one in the background since Obsidian started takes no scene before
    if (this.view?.getViewType() === 'empty') this.detach(); // a new tab made for the scene, which Atlas would have closed too
    if (state?.active !== false) { await app.workspace.revealLeaf(map); app.workspace.setActiveLeaf(map, { focus: true }); }
  };
  leaves.openFile = open;
  return () => { on = false; if (leaves.openFile === open) leaves.openFile = was; }; // another plugin may have stepped in after us, and goes on through ours
}
