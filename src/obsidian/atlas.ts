// The map in an Atlas VTT scene. The scene itself is flat: the explored land from straight above, with its hexes on Atlas's own grid and a token for every party.
// The players' party is a player character there and its token sees for the players; a band of monsters is hidden from them until the GM shows it.
// The 3D map lies over it, in the scene's own tab, with Atlas's grid on its land, and two buttons there go from the one to the other. Whatever moves the one moves the other.
// A generated world is flat first: its scene is the whole of it, drawn from the chart (map/flat.ts), under Atlas's fog. It needs no 3D map until somebody wants to see one.
import { Notice, Plugin, TFile } from 'obsidian';
import type { View, WorkspaceLeaf } from 'obsidian';
import type { Lattice, Topped } from '../generator/hex';
import type { Hexcrawl } from '../index';
import { WIDE, flatOf } from '../map/bridge';
import type { Bridge, LiveMap } from '../map/bridge';
import type { ArtStyle } from '../map/art';
import { pictureOf } from '../map/flat';
import { gridOf, penOf } from '../map/pen';
import type { AtlasGrid } from '../map/pen';
import type { Omen } from '../map/omen';
import { inUnit } from '../map/rules';
import type { Rules, Unit } from '../map/rules';
import type { Dungeons } from '../map/dungeons';
import { slices } from '../map/slices';
import { charted } from '../generator/chart';
import type { Chart } from '../generator/chart';
import type { Shards } from '../generator/shards';
import type { MapSheet } from '../generator/types';
import { shownAs, shownOn } from '../party/hexnotes';
import type { HexNote } from '../party/hexnotes';
import type { Almanac } from '../party/calendar';
import type { Encounters } from '../party/encounters';
import type { CharacterSheets } from './sheets';
import type { Journey, State } from '../party/journey';
import type { Party, Side } from '../party/roster';
import { ClockBar } from '../map/clockbar';
import { flatMap } from '../map/flatmap';
import type { FlatMap } from '../map/flatmap';
import { fogFor, fogOver } from '../map/fog';
import type { Fog } from '../map/fog';
import type { Digs, Host } from './dungeons';
import type { PartyNotes } from './notes';
import { pluginsOf } from './inside';
import type { AtlasEvents, AtlasView, SceneFile } from './inside';
import { Skies } from './skies';
import { idOf } from './world';
import type { Aired, SkyStore } from './skies';

/* ---------- the parts of Atlas used here, in our own words ---------- */
interface Token { id: string; x: number; y: number }
interface Atlas {
  collections: { defaultId(): Promise<string> | string };
  libraryMaps: { create(map: { collectionId: string; name: string; image: ArrayBuffer; createScene: boolean }): Promise<{ mapFilePath: string; scenePath?: string }> };
  libraryTokens: { create(token: { collectionId: string; name: string; image: ArrayBuffer }): Promise<{ id: string; imagePath: string }> };
  tokens: { list(): readonly Token[]; onChange(listener: () => void): () => void; place(moves: Token[], how?: { moving?: boolean }): void };
  views: { overlayHost(): Promise<{ el: HTMLElement; onGone(listener: () => void): () => void; setModal(on: boolean): void } | null> };
}
// Not in Atlas's API: which scene is in front, changing its picture, and where the GM looks at it. All of it is asked for with care, for they may change.
interface Looks { name?: string; notePath?: string; isHidden?: boolean; vision?: { enabled: boolean } }
interface Store extends SkyStore { subscribe(listener: () => void): () => void; getState(): ReturnType<SkyStore['getState']> & {
  grid?: AtlasGrid; setGrid?(grid: AtlasGrid): void;
  mapPath?: string | null; background?: string | null; mapLoaded?: boolean; isMapLoading?: boolean; setBackground?(path: string): void; objects?: { tokens: Record<string, Token & Looks & { assetId?: string }>; drawings?: Record<string, unknown> };
  addTokens?(tokens: (Token & Looks & { kind: 'character'; imagePath: string; assetId: string; size: number })[]): void; updateToken?(id: string, looks: Looks): void; removeObjects?(ids: string[]): void; addFogOperations?(fog: Fog[]): void;
} }

/** Atlas's own layer, and above its overlay, which is at 2000. */
const LAYERS = { own: 1000, above: 2001 };
const ATLAS = 'atlas-vtt', TOKEN = 'hexcrawl-3d-party'; // the plugin was once called 3D Hexcrawl, and the tokens in scenes are known by this
/** What is remembered of a scene made here. side: how the party's token was last marked. bands: the other parties' tokens. at: where party and token last agreed to be. flat: the GM wants to see it in 2D. bared: the explored hexes the fog was lifted from, in a generated world. sky: the moving weather set there. tops: how its hexes stood when it was last seen to. drawn: which of the pictures was drawn last. */
export interface Kept extends Topped { path: string; pictures: string[]; drawn?: number; explored: string; at: [number, number]; flat?: boolean; bared?: string; sky?: Aired; side?: Side; bands?: Record<string, { at: [number, number]; side: Side }> }
/** By the party's id, and in a generated world with that world before it: there every party has a scene of its own in each. */
export type Scenes = Record<string, Kept>;
export const worldIn = (key: string) => key.includes('/') ? key.slice(0, key.indexOf('/')) : '', partyIn = (key: string) => key.slice(key.indexOf('/') + 1);
/** The rest of the plugin, as far as the scenes need it. blank: there are no maps yet, and so nothing to show. plain: whether a world is played in 2D only. chart: the world, if it is a generated one. grid: how the hexes of the world stand. lies: which of them are on the map. shards: what the GM can add to them. land: what the land is made from. moving: whether Atlas is to show its own weather too. own: the journey of no party. encounters: what is met in it. notes: those on hexes. logging: whether there is a travel log. sheets: those of the characters. turn: goes over to a generated world, or with '' to the drawn maps; false if it is no longer there. */
export interface Rest { open(): Promise<void>; close(): void; mount(el: HTMLElement, bridge: Bridge): Hexcrawl; readonly blank: boolean; plain(world: string): boolean; readonly art: ArtStyle; readonly almanac: Almanac; readonly chart: Chart | undefined; readonly grid: Lattice; readonly lies: (q: number, r: number) => boolean; readonly shards: Shards | undefined; land(): MapSheet[]; readonly dungeons: Dungeons; readonly moving: boolean; own(): Journey; hexNotes(): HexNote[]; readonly encounters: Encounters; turn(world: string): boolean; readonly name: string; readonly rules: Rules; readonly unit: Unit; readonly logging: boolean; readonly sheets: CharacterSheets }
/** Where a map is: in 3D or as a sheet, which is the 2D map without Atlas, in a tab of its own, or over an Atlas scene. */
type Home = 'tab' | 'sheet' | 'scene';

const name = (id: string) => `${TOKEN}-${id}`;
const same = (a: readonly number[], b: readonly number[]) => a[0] === b[0] && a[1] === b[1];
/** What Atlas calls a grid of such hexes. Its first hex lies flush in the corner, as that of the picture does. */
const laid = (L: Lattice) => ({ type: L.flat ? 'hex-horizontal' : 'hex-vertical', size: WIDE, offsetX: 0, offsetY: 0 });
const brief = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = h * 33 + s.charCodeAt(i) | 0; return `${s.length}:${h}`; };
// Atlas keeps a WebP as it is given, but a browser takes 8 seconds to write one of this size, and half a second for a JPEG.
const bytes = async (c: HTMLCanvasElement, type = 'image/webp') => { const b = await new Promise<Blob | null>(done => c.toBlob(done, type, .92)); if (!b) throw Error('The picture could not be saved'); return b.arrayBuffer(); };
/** A picture a quarter as wide. */
const quarter = (c: HTMLCanvasElement) => { const s = createEl('canvas'); s.width = Math.round(c.width / 4); s.height = Math.round(c.height / 4); const g = s.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height); return s; };
/** A party's flag, as it stands on the 3D map. */
const COLOR = { party: '#8a2822', players: '#2b5a8c', monsters: '#26241f' };
const flag = (color = COLOR.party) => {
  const c = createEl('canvas'), g = c.getContext('2d'); c.width = c.height = 400; g.fillStyle = '#f7f4eb'; g.fillRect(0, 0, 400, 400);
  g.fillStyle = '#3b2a1c'; g.fillRect(138, 88, 14, 232); g.fillStyle = color; g.beginPath(); for (const [x, y] of [[152, 92], [296, 92], [258, 144], [296, 196], [152, 196]]) g.lineTo(x, y); g.fill(); return bytes(c);
};

export class AtlasScenes implements Host {
  /** flat: the map, while it is that of a generated world in 2D. */
  private live: { map: LiveMap; home: Home; flat?: FlatMap } | null = null;
  /** solid (below): the 3D map covers the scene. */
  private stage: { el: HTMLElement; map: HTMLElement; tell(solid: boolean): void; omen(o: Omen | null): void; clock: ClockBar; cover(on: boolean): void; unwatch(): void } | null = null;
  private mounted: Hexcrawl | null = null;
  /** away: the map went over to a tab of its own. */
  private away = false; private staging = false; private solid = false; private walking = false; private stepped = 0; private wanted = false; private opening = false; private cleared = false; private centred = '';
  private inFront = ''; private timer = 0; private brewing = 0; private skies: Skies; private work: Promise<unknown> = Promise.resolve(); private unwatch: (() => void) | null = null;

  constructor(private plugin: Plugin, private notes: PartyNotes, private scenes: Scenes, private save: () => void, private tabs: Rest) {
    const { app } = plugin, { workspace, vault } = app; this.skies = new Skies(tabs);
    workspace.onLayoutReady(() => this.watch()); // Atlas may be on already, or come later
    plugin.registerEvent((workspace as unknown as AtlasEvents).on('atlas-vtt:api-ready', () => this.watch()));
    plugin.registerEvent((workspace as unknown as AtlasEvents).on('atlas-vtt:api-unload', () => { this.unwatch?.(); this.unwatch = null; }));
    plugin.registerEvent(workspace.on('active-leaf-change', () => void this.attend()));
    plugin.registerEvent(vault.on('rename', (file, old) => { for (const k of Object.values(scenes)) { if (k.path === old) k.path = file.path; k.pictures = k.pictures.map(p => p === old ? file.path : p); } save(); }));
    plugin.registerEvent(vault.on('delete', file => { for (const key in scenes) if (scenes[key].path === file.path) { delete scenes[key]; save(); } }));
    notes.oncarry = (from, to) => { const a = this.key(from), b = this.key(to); if (scenes[a] && !scenes[b]) { scenes[b] = scenes[a]; delete scenes[a]; save(); } }; plugin.register(notes.watch(() => this.soon(200)));
    plugin.register(() => { window.clearTimeout(this.timer); window.clearTimeout(this.brewing); this.unwatch?.(); this.strike(); });
  }

  /* ---------- Atlas ---------- */
  private get api(): Atlas | null { const api = pluginsOf(this.plugin.app)[ATLAS]?.api as Partial<Atlas> | undefined; return api?.views?.overlayHost && api.libraryMaps?.create && api.tokens ? api as Atlas : null; }
  private get leaf(): WorkspaceLeaf | undefined { return this.plugin.app.workspace.getLeavesOfType(ATLAS)[0]; } // Atlas keeps to one
  private get store(): Store | null { const view = this.leaf?.view as View & { getStore?(): Store }; return view?.getStore?.() ?? null; }
  private get renderer() { return (this.leaf.view as unknown as AtlasView)._serviceManager.getRendererService().getRenderer(); }
  /** The scene in front, once it has loaded. */
  private front() { const s = this.store?.getState(); return s?.mapPath && s.mapLoaded && !s.isMapLoading ? s.mapPath : ''; }
  private keyAt(path: string) { return path ? Object.keys(this.scenes).find(id => this.scenes[id].path === path) : undefined; }
  private keptAt(path: string) { const key = this.keyAt(path); return key == null ? undefined : this.scenes[key]; }
  /** The generated world there is now, or nothing for the drawn maps. */
  private get world() { const { chart } = this.tabs; return chart ? idOf(chart) : ''; }
  /** The scene in front is of a world that is played in 2D only. It may be another world than the one there is now. */
  private get plain() { const key = this.keyAt(this.front()); return key != null && this.tabs.plain(worldIn(key)); }
  private key(party: string) { return this.world ? `${this.world}/${party}` : party; }
  private get kept(): Kept | undefined { return this.live ? this.scenes[this.key(this.live.map.party?.id ?? '')] : undefined; }
  /** Where the middle of a hex lies in the scene, and which hex a token stands on. */
  private spot(at: readonly [number, number]) { const { grid } = this.tabs; return flatOf(grid).to(...grid.hexCentre(...at)); }
  private under(t: Token) { const { grid } = this.tabs; return grid.hexAt(...flatOf(grid).from(t.x, t.y)); }
  private get met() { const k = this.kept; return !!k && k.path === this.front(); }

  private watch() {
    if (this.unwatch || !this.api) return;
    this.unwatch = this.api.tokens.onChange(() => { if (this.front() !== this.inFront) void this.attend(); if (this.live ? !this.walking : this.stage && !this.solid) this.soon(350); }); void this.attend();
  }
  /** Something the players' picture may show has changed. */
  heed() { this.soon(200); }
  /** The GM goes over from the 2D map in the tab to the scene, which shows the same. Only one is alive at a time, so the tab closes, as it does for a 3D map over the scene. */
  private claim() { this.live = null; this.notes.live = null; this.walking = false; this.tabs.close(); }
  private soon(ms: number) { window.clearTimeout(this.timer); this.timer = window.setTimeout(() => this.meet(), ms); }

  /* ---------- party and token ---------- */
  /** What a map mounted in this place tells, and the button it carries. */
  bridge(home: Home): Bridge {
    return {
      roster: this.notes,
      ready: map => { this.live = { map, home }; this.rule(); this.notes.arrive(map); this.walking = false; if (home === 'scene') this.stage?.map.toggle(this.solid); const apart = home === 'scene' && !!this.keptAt(this.front()) && !this.met; // the GM went over to another party, which has a scene of its own
        if (this.wanted || apart) { this.wanted = false; void this.open(); } else this.soon(0); },
      gone: () => { if (this.live?.home === home) { this.live = null; this.notes.live = null; } this.walking = false; },
      placed: (x, z, walking) => {
        if (this.live?.home !== home) return; const was = this.walking; this.walking = walking;
        if (walking) { if (performance.now() - this.stepped > 50 && this.met) { this.stepped = performance.now(); const [a, b] = flatOf(this.tabs.grid).to(x, z); this.api?.tokens.place([{ id: TOKEN, x: a, y: b }], { moving: true }); } this.brew(1000, true); }
        else { if (was && this.met) this.set(); this.soon(0); }
      },
      wrote: () => this.brew(200), // also while its land is still unrolling, and there is no map to ask yet
      near: home === 'scene' && !!this.tabs.chart,
      ...home === 'scene' ? { pen: change => { const s = this.store?.getState(); if (s?.grid && this.keptAt(this.front())) s.setGrid?.({ ...s.grid, ...gridOf(change) }); } } : { button: { text: 'Open as Atlas scene', press: () => void this.open() } },
    };
  }
  /** Changes the scene without a step in Atlas's undo, which is for what the GM does. */
  private unlisted(job: () => void) { const past = this.store?.temporal?.getState(); if (past?.untracked) past.untracked(job); else job(); }
  /** The map over the scene draws the grid as Atlas has it. */
  private rule() { const s = this.store?.getState(); if (this.live?.home === 'scene' && s?.grid && this.keptAt(this.front())) this.live.map.draw(penOf(s.grid)); }
  /** The grid of a scene made here lies on the hexes of its picture, and party, fog and numbers go by those. So its type stays theirs: a change is undone. */
  private hold(tell = true) {
    const key = this.keyAt(this.front()), { store } = this, s = store?.getState(), { grid: L } = this.tabs, right = laid(L); if (key == null || worldIn(key) !== this.world || !s.setGrid || !s.grid?.type || s.grid.type === right.type) return;
    this.unlisted(() => store.getState().setGrid({ ...store.getState().grid, ...right }));
    try { this.renderer.getGridSystem?.()?.setGridType?.(right.type); } catch (e) { console.debug('Hexcrawl Worldbuilder: the grid on screen could not be put back', e); } // Atlas tells its grid by itself, besides its store
    if (tell) new Notice(`The grid type was put back. The hexes of ${this.tabs.name} have a ${L.tops} top, and the grid has to lie on them. The type is chosen when a world is made.`, 9000);
  }
  /** The world was put together anew, of maps with the other hexes: what stands in its scene is set down again, for a token's place means another hex now. */
  private turned() {
    const key = this.keyAt(this.front()), k = key != null && this.scenes[key], { flat } = this.tabs.grid; if (!k || worldIn(key) !== this.world || !!k.tops === flat) return; if (flat) k.tops = 'flat'; else delete k.tops;
    const id = partyIn(key), own = this.tabs.own().read().state, token = this.api?.tokens.list().find(t => t.id === TOKEN), at = this.met ? this.live.map.at() : id ? this.notes.parties().find(p => p.id === id)?.at : own && [own.q, own.r] as [number, number];
    k.bands = {}; if (at) { k.at = at; const [x, y] = this.spot(at); if (token) this.api.tokens.place([{ id: TOKEN, x, y }]); } else if (token) k.at = this.under(token); this.save(); this.hold(false);
  }
  /** Puts the token where the party is. */
  private set() { const k = this.kept, at = this.live.map.at(), [x, y] = this.spot(at); this.api?.tokens.place([{ id: TOKEN, x, y }]); if (k && !same(k.at, at)) { k.at = at; this.save(); } }
  /** What the scene's picture shows, in one string. That of a generated world has the whole land in it from the start, or as many shards of it as are open, and only those and the players' markers change. */
  private sight() { const { map } = this.live, style = this.tabs.art === 'classic' ? '' : '|art:' + this.tabs.art; return brief(this.tabs.chart ? 'whole' + (this.tabs.chart.open ?? '') + shownAs(this.tabs.grid, this.marks()) + style : map.explored()); }
  private marks() { return shownOn(this.tabs.hexNotes(), new Set<string>(this.live.map.state().seen)); }
  private async picture(): Promise<HTMLCanvasElement | null> {
    const { chart, art } = this.tabs; if (!chart) return this.live.map.picture(); const breath = slices(); try { return await pictureOf(chart, this.marks(), breath, art); } finally { breath.done(); }
  }
  /** Lifts the fog from what the party has explored. It is no step of the GM's, so undoing one does not bring it back. */
  private lift() {
    const k = this.kept, s = this.store; if (!this.tabs.chart || k.bared == null || !s?.getState().addFogOperations) return; const { seen } = this.live.map.state(), now = new Set<string>(seen), fog = fogFor(this.tabs.grid, new Set(k.bared.split(' ').filter(Boolean)), now); if (!fog.length) return;
    this.unlisted(() => s.getState().addFogOperations(fog)); k.bared = [...now].join(' '); this.save();
  }
  /** Brings party and token together again: whichever left the hex they last shared is followed, the token before the party. */
  private meet() {
    this.turned(); this.muster(); this.brew(0); if (!this.live) this.wake(); this.join(); this.time();
  }
  private join() {
    if (!this.live || this.walking || !this.met) return; const k = this.kept, { map } = this.live, token = this.api?.tokens.list().find(t => t.id === TOKEN);
    if (token) {
      const hex = this.under(token);
      if (!same(hex, map.at())) { if (!same(hex, k.at)) { const no = map.go(...hex); if (no && this.leap(hex)) return; if (no) { new Notice(no); this.set(); } } else this.set(); }
      if (!same(k.at, map.at())) { k.at = map.at(); this.save(); }
    }
    this.lift(); if (k.explored !== this.sight()) void this.queue(() => this.repaint());
  }

  /** The sky dial and the party's bar lie over the flat map of a generated world, and nowhere else. */
  private time() { const { flat } = this.live ?? {}, { grid, rules, encounters, shards, dungeons, art, almanac } = this.tabs; this.stage?.clock.show(flat && !this.solid && this.met ? flat : null, { grid, rules, encounters, shards, dungeons, art, almanac, roster: this.notes, look: (x, z) => this.look(x, z) }); }

  /* ---------- the weather ---------- */
  /** The scene is to show the weather as it is by then. On the way, where this is asked for at every step, it is done once in so long. */
  private brew(ms: number, onWay = false) { if (onWay && this.brewing) return; window.clearTimeout(this.brewing); this.brewing = window.setTimeout(() => { this.brewing = 0; this.weather(); }, ms); }
  private weather() {
    const path = this.front(), k = this.keptAt(path), S = this.told(path), { store } = this; if (!k || !S || !store) { if (!k) this.stage?.omen(null); return; }
    const was = k.sky; this.stage?.omen(this.skies.show(S, store, k, (q, r) => !!this.live?.map.water(q, r))); if (k.sky !== was) this.save();
  }
  /** The journey in this scene, be there a map alive to tell of it or not. Nothing while the map goes over to another party or world. */
  private told(path: string): State | null {
    const key = this.keyAt(path), now = this.notes.followed()?.id ?? ''; if (key == null || worldIn(key) !== this.world || partyIn(key) !== now || this.tabs.blank) return null;
    if (this.live && (this.live.map.party?.id ?? '') === now) return this.live.map.state(); const { state, view } = (now ? this.notes.journey() : this.tabs.own()).read(); return state && { ...view, ...state };
  }
  /** Brings a spot of the world into view: a place, or the weather that the dial speaks of. */
  private look(x: number, z: number) { try { this.renderer.getViewportInstance().moveCenter(...flatOf(this.tabs.grid).to(x, z)); } catch (e) { console.debug('Hexcrawl Worldbuilder: the scene could not be moved', e); } }

  /* ---------- the other parties, and what a token is to the players ---------- */
  /** Each of the others has a token in the scene in front. A token that was dragged takes its party along, and one whose party was moved follows it. */
  private muster() {
    const path = this.front(), found = this.keyAt(path), k = found != null && this.scenes[found], s = this.store?.getState(); if (!k || !s?.objects || worldIn(found) !== this.world) return; const key = partyIn(found);
    const { tokens } = s.objects, bands = k.bands ??= {}, others = this.notes.parties().filter(p => p.id !== key), self = this.notes.parties().find(p => p.id === key), moves: Token[] = []; let changed = false;
    for (const id in bands) if (this.notes.gone(id) || id === key) { if (tokens[name(id)]) s.removeObjects?.([name(id)]); delete bands[id]; changed = true; }
    for (const p of others) {
      const token = tokens[name(p.id)], b = bands[p.id]; if (!p.at) { if (b) { if (token) s.removeObjects?.([name(p.id)]); delete bands[p.id]; changed = true; } continue; }
      if (!token) { if (!b || !same(b.at, p.at)) void this.queue(() => this.enter(path, p)); continue; } // one the GM deleted stays away until its party moves
      const hex = this.under(token); let to = p.at;
      if (b && !same(hex, to) && !same(hex, b.at)) { const no = this.notes.move(p.id, hex); if (no) new Notice(`${p.name}: ${no}`); else to = hex; }
      if (!same(hex, to)) moves.push({ id: token.id, ...this.stand(k, to) }); if (!b || !same(b.at, to)) { bands[p.id] = { at: to, side: b?.side ?? p.side }; changed = true; }
      if (token.name !== p.name) s.updateToken?.(token.id, { name: p.name }); if (bands[p.id].side !== p.side) { bands[p.id].side = p.side; changed = true; void this.queue(() => this.mark(path, token.id, p.side)); }
    }
    if (moves.length) this.api?.tokens.place(moves); const mine = tokens[TOKEN], side = self?.side ?? 'players';
    if (mine && self && mine.name !== self.name) s.updateToken?.(TOKEN, { name: self.name, notePath: this.notes.known(self.id)?.path });
    if (mine && k.side !== side) { k.side = side; changed = true; void this.queue(() => this.mark(path, TOKEN, side)); } if (changed) this.save();
  }
  /** In the middle of its hex, or beside the travelling party. */
  private stand(k: Kept, at: [number, number]) { const [x, y] = this.spot(at); return same(k.at, at) ? { x: x + 26, y: y + 22 } : { x, y }; }
  private async enter(path: string, p: Party) {
    const known = this.notes.known(p.id), k = this.keptAt(path); if (!known || !k || !p.at || this.front() !== path) return;
    if (known.token?.side !== p.side || !this.plugin.app.vault.getFileByPath(known.token.imagePath)) {
      const collectionId = await this.api.collections.defaultId(); known.token = { ...await this.api.libraryTokens.create({ collectionId, name: p.name, image: await flag(COLOR[p.side]) }), side: p.side }; this.save();
    }
    const s = this.store?.getState(), at = p.at; if (this.front() !== path || !s?.addTokens || s.objects?.tokens[name(p.id)]) return;
    s.addTokens([{ id: name(p.id), kind: 'character', ...this.stand(k, at), imagePath: known.token.imagePath, assetId: known.token.id, name: p.name, notePath: known.path, size: 1 }]);
    (k.bands ??= {})[p.id] = { at, side: p.side }; this.save(); await this.mark(path, name(p.id), p.side);
  }
  /** The players' party is what Atlas calls a player character, and has "Vision (party member)" on. Monsters are neither, and hidden. Done once, so that the GM can change it. */
  private async mark(path: string, id: string, side: Side) {
    const s = this.store?.getState(), token = s?.objects?.tokens[id], ours = side === 'players'; if (this.front() !== path || !token) return; s.updateToken?.(id, { vision: { enabled: ours }, isHidden: !ours });
    try { await (this.leaf.view as unknown as AtlasView)._serviceManager.getAssetService().setPlayerCharacters([token.assetId], ours); (this.plugin.app.workspace as unknown as AtlasEvents).trigger('atlas-vtt:refresh-assets'); }
    catch (e) { console.error(e); new Notice(`Hexcrawl Worldbuilder: Atlas did not take ${token.name} as a player character. Right-click it in the asset manager to set that.`); }
  }

  /** A generated world needs no 3D map to be travelled: its flat one is alive by itself. */
  private lay() {
    const { chart } = this.tabs; if (!chart || this.live || this.mounted) return; const p = this.notes.followed();
    const flat = flatMap(chart, p ? this.notes.journey() : this.tabs.own(), p && { id: p.id, name: p.name }, this.tabs.rules, this.tabs.encounters, () => this.soon(0), (S, t) => this.skies.at(S, t), this.tabs.logging, p ? due => this.tabs.sheets.offer(p.id, due) : undefined, this.tabs.almanac); this.live = { map: flat, flat, home: 'scene' }; this.walking = false; this.notes.arrive(this.live.map);
  }
  /** In a generated world the 3D map is there only while it is looked at: it knows no more than the sheets it has charted, and the flat one all of the land. A party that was on its way stands where the journey has it. */
  private rest() { if (!this.tabs.chart || !this.mounted) return; const was = this.walking; this.mounted.dispose(); this.mounted = null; this.live = null; this.lay(); if (was && this.met) this.set(); }
  /** The token went to land of a generated world that the 3D map has not charted yet: the flat map takes the party there, and the 3D one begins anew around it. */
  private leap(hex: [number, number]) {
    const { chart } = this.tabs; if (!chart || !this.mounted || !this.tabs.lies(...hex) || !charted(chart).some(h => same([h.q, h.r], hex))) return false;
    this.rest(); this.live.map.go(...hex); if (this.solid) this.raise(); return true;
  }
  /** It makes way for a 3D map, or for another party or world. */
  private fold() { if (this.live && !this.mounted && this.live.home === 'scene') { this.live.flat?.end(); this.live = null; this.notes.live = null; this.time(); } }
  /** The token was moved, or the note changed, with no map alive to follow. On drawn maps a 3D one comes up behind the scene, unseen. It needs a size to begin with. */
  private wake() {
    if (this.tabs.chart) { if (worldIn(this.keyAt(this.front()) ?? '') === this.world) this.lay(); return; }
    const s = this.stage, k = this.keptAt(this.front()), token = k && this.api?.tokens.list().find(t => t.id === TOKEN); const p = this.notes.followed(), noted = p?.at && this.scenes[this.key(p.id)] === k ? p.at : k?.at;
    if (!s || this.mounted || !token || this.tabs.blank || same(this.under(token), k.at) && same(noted, k.at)) return;
    s.map.show(); s.map.addClass('hexcrawl-unseen'); this.raise();
  }

  /* ---------- the flat map ---------- */
  private queue<T>(job: () => Promise<T>): Promise<T | void> { const next = this.work.then(job).catch((e: Error) => { console.error(e); new Notice(`Hexcrawl Worldbuilder: ${e.message}`); }); this.work = next; return next; }
  /** Draws the explored land anew. Atlas looks at a scene's picture again only when it is another file, so two of them take turns. The first one, which is in Atlas's library, stays as it was. */
  private async repaint() {
    const { live, kept: k } = this, { vault } = this.plugin.app; if (!live || !k) return; const explored = this.sight(); if (k.explored === explored) return;
    const file = vault.getFileByPath(k.path); if (!file) return; const canvas = await this.picture(); if (!canvas) return; const image = await bytes(canvas, 'image/jpeg');
    const now = k.path === this.front() ? this.store.getState().background : (JSON.parse(await vault.read(file)) as SceneFile).state.background; if (k.pictures.length < 3) k.pictures = [k.pictures[0], ...[2, 3].map(n => k.pictures[0].replace(/\.\w+$/, `-${n}.jpg`))];
    const next = k.pictures.slice(1).find(p => p !== now), old = vault.getFileByPath(next); if (old) await vault.modifyBinary(old, image); else await vault.createBinary(next, image);
    const fresh = vault.getFileByPath(next); const release = fresh && k.path === this.front() ? await this.cut(fresh) : null;
    const state = this.store?.getState(); if (k.path === this.front() && state?.setBackground) { this.still(300); k.drawn = k.pictures.indexOf(next); this.unlisted(() => state.setBackground(next)); } else { await vault.process(file, text => { const f = JSON.parse(text) as SceneFile; f.state.background = next; return JSON.stringify(f, null, 2); }); k.drawn = k.pictures.indexOf(next); }
    k.explored = explored; this.save(); if (release) window.setTimeout(release, 3000);
  }
  /** Atlas counts a picture that comes while the GM drags something as part of that step. So undoing it brings an older one back, and the latest is put in its place. A picture of the GM's own stays. */
  private renew() {
    const k = this.keptAt(this.front()), s = this.store?.getState(), last = k?.pictures[k.drawn ?? -1]; if (!last || !s?.setBackground || s.background === last || !k.pictures.includes(s.background)) return;
    this.still(300); this.unlisted(() => s.setBackground(last));
  }
  /** Has Atlas cut a picture into its tiles before the scene takes it, and hold them until it has, or the scene would be black meanwhile. Gives what lets them go. */
  private async cut(file: TFile): Promise<(() => void) | null> {
    try { const { service } = this.renderer.getMapImage().deps; await service.client.prebuild(() => this.plugin.app.vault.readBinary(file), { path: file.path, size: file.stat.size, mtime: file.stat.mtime }); const { handle } = await service.open(file); return () => service.close(handle); }
    catch (e) { console.debug('Hexcrawl Worldbuilder: the picture could not be cut beforehand', e); return null; }
  }
  /** Holds the scene's last frame for a moment, as Atlas does while it loads one: else a black one shows between two pictures. */
  private still(ms: number) { try { const { ticker } = this.renderer.getAppInstance(); if (!ticker.started) return; ticker.stop(); window.setTimeout(() => ticker.start(), ms); } catch (e) { console.debug('Hexcrawl Worldbuilder: the frame could not be held', e); } }
  private async make(map: LiveMap): Promise<Kept | null> {
    const api = this.api, { vault } = this.plugin.app, title = [this.tabs.name, map.party?.name].filter(Boolean).join(', ').replace(/[\\/:*?"<>|#^[\]]/g, ' '), explored = this.sight(), id = this.key(map.party?.id ?? ''), seen = new Set<string>(map.state().seen), canvas = await this.picture(); if (!canvas) return null;
    const whole = !!this.tabs.chart, collectionId = await api.collections.defaultId(), made = await api.libraryMaps.create({ collectionId, name: title, image: await bytes(whole ? quarter(canvas) : canvas), createScene: true }), file = made.scenePath && vault.getFileByPath(made.scenePath); if (!file) throw Error('Atlas made no scene');
    const who = map.party?.name ?? 'The party', token = await api.libraryTokens.create({ collectionId, name: who, image: await flag() }), at = map.at(), [x, y] = this.spot(at), L = this.tabs.grid;
    // A whole world is full of detail, and as a WebP of this size it takes a browser most of a minute: Atlas's library gets a small one, and the scene the large one beside it.
    const pictures = [made.mapFilePath]; if (whole) { const large = made.mapFilePath.replace(/\.\w+$/, '-2.jpg'); await vault.createBinary(large, await bytes(canvas, 'image/jpeg')); pictures.push(large); }
    await vault.process(file, text => {
      const f = JSON.parse(text) as SceneFile, s = f.state; if (whole) s.background = pictures[1]; delete s.grid.autoDetect; // the grid is known, and need not be looked for in the picture
      Object.assign(s.grid, { enabled: true, visible: true, snapToGrid: true, ...laid(L), opacity: .7, lineWidth: 1.5, unitType: 'custom', unitName: this.tabs.unit, unitDistance: inUnit(this.tabs.unit, this.tabs.rules.hex, 2), measurementType: 'units' });
      s.objects.tokens[TOKEN] = { id: TOKEN, kind: 'character', x, y, imagePath: token.imagePath, assetId: token.id, name: who, instanceNumber: 1, size: 1, layer: 0 };
      if (whole) fogOver(L, seen).forEach((fog, i) => { const id = `hexcrawl-fog-${i}`; (s.objects.fog ??= {})[id] = { id, kind: 'fog', timestamp: Date.now() + i, ...fog }; }); return JSON.stringify(f, null, 2);
    });
    return this.scenes[id] = { path: file.path, pictures, explored, at, ...L.flat && { tops: 'flat' as const }, ...whole && { flat: true, bared: [...seen].join(' ') } };
  }

  /* ---------- opening ---------- */
  /** Whether Atlas is there to show a scene. */
  get ready() { return !!this.api; }
  /** Opens the party's scene, and makes it first if there is none. Tells whether it is there. */
  async open(): Promise<boolean> {
    if (!this.api) { new Notice('This needs Atlas VTT 0.25 or newer, turned on.'); return false; } this.lay();
    if (!this.live) { const known = Object.values(this.scenes); if (known.length === 1 && known[0] === this.scenes[this.notes.followed()?.id ?? '']) { await this.reveal(known[0]); return true; } this.wanted = true; await this.tabs.open(); return true; }
    const { map } = this.live; this.opening = true;
    return !!await this.queue(async () => {
      let k = this.kept; if (k) await this.repaint(); else { const wait = new Notice('Making the scene…', 0); try { k = await this.make(map) ?? undefined; } finally { wait.hide(); } } if (!k) return false;
      this.save(); this.opening = false; await this.reveal(k); return true;
    }).finally(() => { this.opening = false; });
  }
  private async reveal(k: Kept) {
    const { workspace, vault } = this.plugin.app, file = vault.getFileByPath(k.path); if (!(file instanceof TFile)) return; const leaf = this.leaf ?? workspace.getLeaf('tab');
    await leaf.loadIfDeferred(); if (this.front() !== k.path) await leaf.openFile(file); await workspace.revealLeaf(leaf); workspace.setActiveLeaf(leaf, { focus: true }); await this.attend(); if (this.solid === !!k.flat && this.front() === k.path) await this.show(!k.flat);
  }

  /* ---------- Atlas's dungeon generator ---------- */
  get digs(): Digs | null { return this.store as Digs | null; }
  async collection() { return this.api.collections.defaultId(); }
  /** The generator lies over Atlas's view, so there has to be one, with a scene in it: the one it has, or else the party's. Meanwhile the 3D map makes way, for it would cover the generator. */
  async clear(): Promise<Digs | null> {
    this.cleared = true; await this.leaf?.loadIfDeferred(); const { workspace } = this.plugin.app, { leaf } = this;
    if (!leaf || !this.store?.getState().mapPath) { if (!await this.open() || !this.store?.getState().mapPath) return null; } else { await workspace.revealLeaf(leaf); workspace.setActiveLeaf(leaf, { focus: true }); await this.attend(); }
    if (this.solid) await this.show(false); return this.digs;
  }
  back(scene: boolean) { this.cleared = false; const k = this.keptAt(this.front()); if (!scene && k && this.stage && this.solid === !!k.flat) void this.show(!k.flat); }
  /** Another scene of Atlas's comes to the front, in the tab Atlas has. */
  async visit(file: TFile, level?: string) {
    const { workspace } = this.plugin.app, leaf = this.leaf ?? workspace.getLeaf('tab'); await leaf.loadIfDeferred();
    if (this.front() !== file.path) await leaf.openFile(file, level ? { state: { level } } : undefined); await workspace.revealLeaf(leaf); workspace.setActiveLeaf(leaf, { focus: true }); await this.attend();
  }

  /* ---------- the 3D map over the scene ---------- */
  /** Lays the map over a scene made here. Over any other scene there is nothing. */
  private async attend() {
    if (this.opening) return;
    const path = this.front(), k = this.keptAt(path), { workspace } = this.plugin.app;
    if (!k) { this.inFront = path; if (this.stage) { this.stage.el.hide(); this.stage.cover(false); } return; }
    if (!this.stage) {
      if (this.staging || workspace.getMostRecentLeaf() !== this.leaf) return; // asking for the host brings Atlas to the front: not while the GM is elsewhere
      this.staging = true; try { const host = await this.api?.views.overlayHost(); if (host && this.leaf) this.build(host, this.leaf.view.containerEl); } finally { this.staging = false; } if (!this.stage) return;
    } else if (this.inFront === path && !(this.away && workspace.getMostRecentLeaf() === this.leaf)) return;
    this.away = false; this.inFront = path; if (this.live?.home === 'sheet' && workspace.getMostRecentLeaf() === this.leaf) this.claim(); if (!this.live || this.live.home === 'scene' || worldIn(this.keyAt(path)) !== this.world) this.company(path); this.stage.el.show(); await this.show(!k.flat); this.turned(); this.rule(); this.hold(); this.soon(350);
  }
  /** A scene belongs to one party: the map goes over to travelling with it. */
  private company(path: string) {
    const key = this.keyAt(path); if (key == null) return; if (worldIn(key) !== this.world) { this.tabs.close(); if (!this.tabs.turn(worldIn(key))) return; }
    const id = partyIn(key), now = this.notes.followed()?.id ?? ''; if (id === now || id && !this.notes.travels(id) || this.live && (this.live.map.party?.id ?? '') !== now) return; // the map on screen is still going over to another
    this.fold(); this.notes.follow(id || null); if (this.mounted) { this.mounted.dispose(); this.mounted = null; if (this.solid) this.raise(); }
  }
  /** Under the map nothing of Atlas takes the mouse or a key, except its scene tabs: they lie above it, for they are the way to another scene, and what the map has at its top makes room. An Atlas without them is covered whole. */
  private build(host: NonNullable<Awaited<ReturnType<Atlas['views']['overlayHost']>>>, view: HTMLElement) {
    const el = host.el.createDiv({ cls: 'hexcrawl-stage' }), map = el.createDiv({ cls: 'hexcrawl-tab' }), flip = el.createDiv({ cls: 'hexcrawl-flip', attr: { role: 'group', 'aria-label': 'Show the map in' } }), store = this.store; let grid = store?.getState().grid, ground = store?.getState().background;
    const words = flip.createEl('button', { cls: 'hexcrawl-omen', attr: { type: 'button', 'aria-live': 'polite' } }); words.hide(); // the sky dial says it where there is one: in 3D, and over the flat map of a generated world
    const line = () => words.toggle(!this.solid && !clock.on && !!words.textContent);
    const omen = (o: Omen | null) => { const f = o?.front; words.setText(o?.words ?? ''); words.title = [o?.effect, f && 'Show it on the map'].filter(Boolean).join('\n'); words.toggleClass('is-there', !!f); words.onclick = f ? () => this.look(f.x, f.z) : null; clock.omen(o); line(); };
    const sides = ['2D', '3D'].map((text, i) => { const b = flip.createEl('button', { text, attr: { type: 'button' } }); b.onclick = () => this.flip(!!i); return b; }), tell = (solid: boolean) => { sides.forEach((b, i) => { b.setAttribute('aria-pressed', String(!!i === solid)); b.toggle(!this.plain); }); flip.toggleClass('alone', this.plain); line(); below(); };
    const unwatch = store?.subscribe(() => { const { grid: now, background } = store.getState(); if (background !== ground) { ground = background; window.setTimeout(() => this.renew(), 0); } if (now === grid) return; const other = now?.type !== grid?.type; grid = now; this.rule(); if (other) window.setTimeout(() => this.hold(), 0); }) ?? (() => {});
    const hush = createDiv({ attr: { inert: '', hidden: '' } }); let bar: HTMLElement | null = null; // Atlas runs no key of its own while something inert lies right in its leaf
    const room = () => { if (bar) el.style.setProperty('--head', `${Math.max(0, bar.getBoundingClientRect().bottom - el.getBoundingClientRect().top)}px`); }, sized = new ResizeObserver(room);
    // The buttons keep their place in 2D and 3D. The dial lies below Atlas's scene tabs and the row that comes under them while the players have a window, and the bar above its button for playing online, or beside what that has opened.
    let corners: (Element | null)[] = [], panel: HTMLElement | null = null;
    const below = () => {
      const all = el.getBoundingClientRect(), tabs = view.querySelector('.atlas-scene-tab-bar')?.getBoundingClientRect().bottom ?? 0, top = Math.max(0, tabs - all.top), small = el.clientWidth <= 640 || el.clientHeight <= 480;
      const dock = view.querySelector<HTMLElement>('.atlas-online-dock'), at = dock?.getBoundingClientRect(), open = dock?.querySelector<HTMLElement>('.atlas-online-surface') ?? null, edge = open && at ? at.left - all.left + open.offsetWidth : 0, room = all.width - edge >= (small ? 560 : 400);
      const start = view.querySelector('.atlas-top-bar-start'), head = Math.max(top, (start?.querySelector('.atlas-top-bar-start__below')?.getBoundingClientRect().bottom ?? 0) - all.top);
      if (dock !== corners[0] || start !== corners[1]) { opened.disconnect(); corners = [dock, start]; for (const c of corners) if (c) opened.observe(c, { childList: true, subtree: true }); } if (open !== panel) { if (panel) seen.unobserve(panel); panel = open; if (open) seen.observe(open); }
      flip.style.top = `${top + 10}px`; flip.toggleClass('corner', small); flip.toggleClass('beside', !small && el.clientWidth <= 1020);
      const lift = at?.height ? Math.max(0, all.bottom - at.top) + (open && !room ? open.offsetHeight + 8 : 0) : 0; for (const [k, v] of [['head', head], ['lift', lift], ['aside', room ? edge : 0]] as const) clock.el.style.setProperty(`--${k}`, `${v}px`); clock.fit(small);
    }, seen = new ResizeObserver(below), opened = new MutationObserver(below); seen.observe(el);
    // Atlas writes the height of its layer on the element itself, so no style of ours could change it. While Atlas covers the scene with something, and once the map is gone, it is as Atlas had it.
    const raise = () => { const layer = view.querySelector<HTMLElement>(':scope>.atlas-react-ui-container'); if (layer) layer.style.zIndex = String(bar && !view.hasAttribute('data-atlas-covered') ? LAYERS.above : LAYERS.own); }, covers = new MutationObserver(raise);
    const cover = (on: boolean) => {
      covers.disconnect(); sized.disconnect(); bar = on ? view.querySelector<HTMLElement>('.atlas-scene-tab-bar') : null; view.toggleClass('hexcrawl-under', !!bar); host.setModal(on && !bar); raise(); if (bar) covers.observe(view, { attributes: true, attributeFilter: ['data-atlas-covered'], childList: true });
      if (bar) { host.el.after(hush); sized.observe(bar); room(); } else { hush.remove(); el.style.removeProperty('--head'); }
    };
    const clock = new ClockBar(el, () => { line(); below(); });
    this.stage = { el, map, tell, omen, clock, cover, unwatch: () => { seen.disconnect(); opened.disconnect(); unwatch(); } }; host.onGone(() => this.strike());
  }
  private strike() { const s = this.stage; this.stage = null; this.solid = false; this.inFront = ''; this.mounted?.dispose(); this.mounted = null; s?.unwatch(); s?.cover(false); s?.el.remove(); }
  private async show(solid: boolean) {
    const s = this.stage; if (!s) return; if (this.cleared) solid = false; if (solid && this.plain) { solid = false; this.keptAt(this.front()).flat = true; this.save(); } // it was last seen in 3D, before the GM chose 2D only
    this.solid = solid; s.tell(solid); this.time(); s.map.removeClass('hexcrawl-unseen'); s.map.toggle(solid); s.cover(solid);
    if (!solid) { this.rest(); this.leaf?.view.containerEl.focus(); this.centre(); this.soon(0); return; }
    this.raise(); s.map.querySelector<HTMLElement>('canvas')?.focus({ preventScroll: true });
  }
  /** The GM goes over to 2D or 3D, and finds the scene that way the next time. */
  private flip(solid: boolean) { const k = this.keptAt(this.front()); if (!k || solid === this.solid) return; k.flat = !solid; this.save(); void this.show(solid); }
  /** Tells whether a scene of ours is in front, and with go turns it over. In 2D all of Atlas is at hand. */
  bare(go: boolean) { if (!this.stage || !this.keptAt(this.front()) || this.plain) return false; if (go) this.flip(!this.solid); return true; }
  private raise() { if (this.mounted || this.plain) return; this.tabs.close(); if (this.front()) this.company(this.front()); if (this.mounted) return; this.fold(); this.mounted = this.tabs.mount(this.stage.map, this.bridge('scene')); }
  /** The first look at the flat map is at the party: most of it is blank paper. */
  private centre() {
    const path = this.front(), at = this.keptAt(path)?.at; if (!at || this.centred === path) return; this.centred = path;
    try { const view = this.renderer.getViewportInstance(); view.setZoom(.7, true); view.moveCenter(...this.spot(at)); } catch (e) { console.debug('Hexcrawl Worldbuilder: the scene could not be centred', e); }
  }
  /** The maps or the rules have changed: what is on screen begins again with them. */
  again() {
    if (this.plain) this.flip(false); this.skies.forget(); this.fold(); if (this.mounted) { this.mounted.dispose(); this.mounted = null; } const key = this.keyAt(this.front()); if (!this.stage || key == null) return; this.stage.tell(this.solid);
    if (worldIn(key) !== this.world) { this.inFront = ''; if (this.solid) void this.show(false); } else if (this.solid) this.raise(); else this.soon(0); // the scene of another world: it is gone over to when the GM comes back to it
  }
  /** The map moves to a tab of its own: only one is alive at a time, for both would write the same journey. */
  leave() { this.fold(); if (!this.mounted) { if (this.stage && this.tabs.chart) this.away = true; return; } this.mounted.dispose(); this.mounted = null; this.away = true; void this.show(false); }
}
