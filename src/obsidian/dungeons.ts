// The dungeons that Atlas's own generator made for places on the map: each a scene of Atlas's, made once, and known by its world and its place.
// Atlas has no call for its generator yet. It is opened as Atlas's note pins open it, through the store of its view, and the scene is known by coming into the vault while it is open. Should Atlas get a call, only make() changes.
import { Notice, TFile } from 'obsidian';
import type { Plugin } from 'obsidian';
import type { Delve, Dungeons } from '../map/dungeons';
import type { SceneFile } from './inside';

/** The scenes' paths, by the world ('' for the drawn maps) and the place. */
export type Delved = Record<string, string>;
/** The part of the store of Atlas's view that has to do with its generator. */
export interface Digs { subscribe(listener: () => void): () => void; getState(): { dungeonGenerator?: { id: number } | null; openDungeonGenerator?(of: { id: number; collectionId: string; name: string }): void } }
/** What is needed of the scenes (atlas.ts). */
export interface Host {
  readonly ready: boolean;
  /** The store of Atlas's view, while there is such a view. */
  readonly digs: Digs | null;
  collection(): Promise<string>;
  /** Brings Atlas's view to the front with no 3D map over it, until back() is called. Nothing where that cannot be. */
  clear(): Promise<Digs | null>;
  /** scene: another scene opens next, so the 3D map need not come back. */
  back(scene: boolean): void;
  /** level: the floor to show first. */
  visit(file: TFile, level?: string): Promise<void>;
}

const SCENE = 'atlasmap', LACKS = 'This Atlas VTT has no dungeon generator that can be opened from here.';
/** A name as Atlas writes it in a file's. */
const filed = (name: string) => name.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim();

export class AtlasDungeons implements Dungeons {
  private busy = false;
  constructor(private plugin: Plugin, private all: Delved, private world: () => string, private host: Host, private save: () => void) {
    const { vault } = plugin.app;
    plugin.registerEvent(vault.on('rename', (file, old) => { for (const k in all) if (all[k] === old) { all[k] = file.path; save(); } }));
    plugin.registerEvent(vault.on('delete', file => { for (const k in all) if (all[k] === file.path) { delete all[k]; save(); } }));
  }
  private key(d: Delve) { return `${this.world()}/${d.link || d.name}`; }
  private file(d: Delve) { const path = this.all[this.key(d)]; return path ? this.plugin.app.vault.getFileByPath(path) : null; }

  get ready() { const { ready, digs } = this.host; return ready && (!digs || !!digs.getState().openDungeonGenerator); }
  made(d: Delve) { return !!this.file(d); }
  async open(d: Delve) {
    if (this.busy) return; this.busy = true;
    try { const file = this.file(d); if (file) await this.host.visit(file); else await this.make(d); }
    catch (e) { console.error(e); new Notice(`Hexcrawl Worldbuilder: the dungeon could not be opened. ${(e as Error).message}`); }
    finally { this.busy = false; }
  }
  /** A world was deleted. Its scenes stay: they are the GM's. */
  forget(world: string) { for (const k in this.all) if (k.startsWith(world + '/')) delete this.all[k]; }

  private async make(d: Delve) {
    const { host } = this, { vault } = this.plugin.app, key = this.key(d); let path: string | undefined;
    try { const digs = await host.clear(); if (!digs) return; if (!digs.getState().openDungeonGenerator) { new Notice(LACKS); return; } path = await this.dig(digs, d.name); } finally { host.back(!!path); }
    const file = path ? vault.getFileByPath(path) : null; if (!file) return;
    this.all[key] = file.path; this.save(); await host.visit(file, await this.entry(file));
  }
  /** Opens the generator, and gives the scene that was made in it, if there was one. */
  private async dig(digs: Digs, name: string): Promise<string | undefined> {
    const { vault, workspace } = this.plugin.app, collectionId = await this.host.collection(), id = -Date.now(), made: string[] = [], up = () => this.host.digs === digs && digs.getState().dungeonGenerator?.id === id; // Atlas counts its own openings from 1 on
    const heard = vault.on('create', file => { if (file instanceof TFile && file.extension === SCENE && up()) made.push(file.path); });
    try {
      digs.getState().openDungeonGenerator({ id, collectionId, name });
      await new Promise<void>(done => { const look = () => { if (up()) return; off(); workspace.offref(gone); done(); }, off = digs.subscribe(look), gone = workspace.on('layout-change', look); look(); });
    } finally { vault.offref(heard); }
    const own = filed(name); return made.find(p => p.slice(p.lastIndexOf('/') + 1).startsWith(own)) ?? made.at(-1); // another scene may have come by sync meanwhile
  }
  /** The floor one enters by, which is the one that begins at 0. A cave's deepest floor comes first in its scene, and Atlas would open that. */
  private async entry(file: TFile) {
    try { const { levels } = (JSON.parse(await this.plugin.app.vault.read(file)) as SceneFile).state; return levels && levels.length > 1 ? levels.find(l => l.elevation?.bottom === 0)?.id : undefined; }
    catch (e) { console.debug('Hexcrawl Worldbuilder: the floors of the dungeon could not be read', e); return undefined; }
  }
}
