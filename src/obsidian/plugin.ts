// The map as a tab in Obsidian, and in an Atlas VTT scene. The map itself is the web page's own; here is only what puts it there.
// It comes without a world: whoever installs it generates one, or makes one of maps of their own.
import { ItemView, Plugin, WorkspaceLeaf, requireApiVersion } from 'obsidian';
import changelog from '../../CHANGELOG.md?raw';
import './obsidian.css'; // before the map's own styles, which have the last word
import '../map/over.css';
import { mountHexcrawl } from '../index';
import type { Hexcrawl } from '../index';
import { dropWorld } from '../generator/book';
import type { Chart } from '../generator/chart';
import { latticeOf } from '../generator/hex';
import { openIn, shardsOf } from '../generator/shards';
import type { DrawnMap } from '../generator/types';
import type { Bridge } from '../map/bridge';
import { artOf, type ArtStyle } from '../map/art';
import type { Eye } from '../map/plates';
import { rulesOf } from '../map/rules';
import type { Rules, Unit } from '../map/rules';
import { mountSides } from '../map/sides';
import { mountFlat } from '../map/viewer';
import { calendarOf } from '../party/calendar';
import type { Almanac, Calendar } from '../party/calendar';
import { choiceOf } from '../party/encounters';
import type { Choice } from '../party/encounters';
import { partyOf, storeIn, views } from '../party/journey';
import type { Journey, State } from '../party/journey';
import { AddedPlaces } from './added';
import { AtlasScenes, worldIn } from './atlas';
import type { Rest, Scenes } from './atlas';
import { AtlasDungeons } from './dungeons';
import type { Delved } from './dungeons';
import { VaultEncounters } from './encounters';
import { HEXES, VaultHexes } from './hexes';
import { LOGS, TravelLogs } from './logs';
import type { Shelved } from './logs';
import { FOLDER, PartyNotes, folderOf, sortByWorld } from './notes';
import type { Book } from './notes';
import { oneMapTab } from './onetab';
import { city, village } from './places';
import { HexcrawlSettings } from './settings';
import { CharacterSheets } from './sheets';
import { startPage } from '../start/start';
import type { Shelf } from '../start/start';
import { joinUpdates } from './updates';
import { DRAWN, WorldModal, firstOf, idOf, landOf, markOf, nameOf } from './world';
import type { World } from './world';

const VIEW = 'hexcrawl-3d', ICON = 'mountain-snow'; // the former name of the plugin: open tabs are kept under it
/** Until version 0.2 the plugin came with this map. */
const FORMER = '1122190369';
const LICENCE = 'https://github.com/Azgaar/Fantasy-Map-Generator/blob/master/LICENSE';

/** What is kept in data.json. maps: each as one string, or Obsidian would write every number of it on a line of its own. charts: the generated worlds, each as one string, by its id. made: those ids, the newest last, since an object puts ids that are plain numbers in order of size. world: the one of them that is on, or nothing while it is the drawn maps. journeys: those of no party, by the first map's seed or the generated world's. custom: the GM's own rules, while a game system is chosen in their place. hexNotes: whether notes on hexes are shown at all; hexFolder: where new ones go. moving: whether Atlas shows its own weather over the party on the flat map. encounters: when something is met, and the tables for it. plain: the generated worlds that are played in 2D only, by their ids. flats: those that were last seen in 2D in the map's tab, without Atlas. styles: the art style of each world, by its id, and nothing for Classic. calendars: that of each world, by its id. logging: whether there is a travel log; logFolder: where new ones go; logs: the note of each journey, by its world and its party. dungeons: the scenes that Atlas's generator made for dungeons on the map. sheets: whether rests and failed saves are offered to the character sheets, once the GM has chosen. */
interface Data extends Book { plain: string[]; flats: string[]; styles: Record<string, ArtStyle>; calendars: Record<string, Calendar>; scenes: Scenes; name: string; maps: string[]; charts: Record<string, string>; made: string[]; world: string; rules: Rules; custom?: Rules; unit: Unit; folder: string; hexNotes: boolean; hexFolder: string; moving: boolean; encounters: Choice; journeys: Record<string, State>; logging: boolean; logFolder: string; logs: Shelved; dungeons: Delved; sheets?: boolean }

const landed = (w: World) => !!w.chart || !!w.maps.length;

/** What the tab shows. eye: where its 2D map is looked at, and in which world, while there is one. */
interface Tabbed extends Hexcrawl { eye?(): { world: string; eye: Eye } | null }

class HexcrawlView extends ItemView {
  private map: Tabbed | null = null;
  /** Where the 2D map was last looked at, and in which world. */
  private near: { world: string; eye: Eye } | null = null;
  private waiting: ResizeObserver | null = null;
  /** A new world is being made here, whatever there is already. */
  making = false;
  constructor(leaf: WorkspaceLeaf, private plugin: HexcrawlPlugin) { super(leaf); }

  getViewType() { return VIEW; }
  getDisplayText() { return this.making ? 'New world' : nameOf(this.plugin.world); }
  getIcon() { return ICON; }

  async onOpen() {
    this.contentEl.addClass('hexcrawl-tab');
    this.register(this.contentEl.onWindowMigrated(() => this.mount())); // the graphics and the keys belong to the window the tab was in
    this.mount();
  }
  async onClose() { this.unmount(); }

  /** Puts the map in once the tab has a size: the map judges by it whether it is on a phone. */
  mount() {
    this.unmount(); const el = this.contentEl, { atlas } = this.plugin; (this.leaf as unknown as { updateHeader?(): void }).updateHeader?.(); (this as unknown as { titleEl?: HTMLElement }).titleEl?.setText(this.getDisplayText()); // the tab, and the line above the map
    this.waiting = new ResizeObserver(() => { if (!el.clientWidth || !el.clientHeight) return; this.waiting?.disconnect(); this.waiting = null; if (this.making) { this.map = this.plugin.begin(el); return; } atlas.leave(); const world = markOf(this.plugin.world); this.map = this.plugin.tab(el, this.near?.world === world ? this.near.eye : undefined); });
    this.waiting.observe(el);
  }
  private unmount() { this.waiting?.disconnect(); this.waiting = null; const eye = this.map?.eye?.(); if (eye) this.near = { ...eye }; this.map?.dispose(); this.map = null; }
}

export default class HexcrawlPlugin extends Plugin {
  world: World = { name: '', maps: [] };
  atlas!: AtlasScenes;
  private notes!: PartyNotes;
  private hexes!: VaultHexes;
  private logs!: TravelLogs;
  encounters!: VaultEncounters;
  private dungeons!: AtlasDungeons;
  places!: AddedPlaces;
  sheets!: CharacterSheets;
  private kept!: Data;
  /** Writes what is kept, a moment later. */
  save = () => {};
  /** How the hexes of the world stand. */
  get grid() { return latticeOf(firstOf(this.world)); }
  /** Which of them are on the map: all, but in a world of shards. */
  get lies() { return openIn(this.world.chart); }
  /** What the GM can add to it. */
  get shards() { const { world } = this; return shardsOf(world.chart, chart => { if (this.world !== world) return; this.world = { ...world, chart }; this.keepWorld(); this.restart(); }); }
  /** Whether this world is played in 2D only. No 3D map is started for it then, not even out of sight. */
  get plain() { return !!this.world.chart && this.flatOnly(idOf(this.world.chart)); }
  set plain(on: boolean) { const { chart } = this.world; if (!chart || on === this.plain) return; this.choosePlain(idOf(chart), on); this.restart(); }
  private flatOnly(id: string) { return this.kept.plain.includes(id); }
  private choosePlain(id: string, on: boolean) { this.kept.plain = [...this.kept.plain.filter(w => w !== id), ...on ? [id] : []]; this.save(); }
  private seeFlat(id: string, on: boolean) { this.kept.flats = [...this.kept.flats.filter(w => w !== id), ...on ? [id] : []]; this.save(); }
  private worldKey() { return this.world.chart ? idOf(this.world.chart) : DRAWN; }
  /** How this world is drawn in 2D and 3D. */
  get art(): ArtStyle { return artOf(this.kept.styles[this.worldKey()]); }
  set art(style: ArtStyle) { const next = artOf(style); if (next === this.art) return; this.chooseArt(this.worldKey(), next); }
  private chooseArt(id: string, style: ArtStyle) { if (style === 'classic') delete this.kept.styles[id]; else this.kept.styles[id] = style; this.save(); }
  /** The calendar of a world. It stays that world's, also when another one is gone over to. */
  calendar(id: string): Calendar | undefined { return this.kept.calendars[id]; }
  get almanac(): Almanac {
    const id = markOf(this.world), { kept } = this;
    return { get now() { return kept.calendars[id]; }, set: c => { kept.calendars[id] = c; this.save(); this.notes.dated(); this.atlas.heed(); } };
  }
  get rules() { return this.kept.rules; }
  get custom() { return this.kept.custom; }
  set custom(r: Rules | undefined) { this.kept.custom = r; }
  get unit() { return this.kept.unit; }
  set unit(u: Unit) { this.kept.unit = u; this.notes.measured(); this.save(); }
  get folder() { return this.kept.folder; }
  /** Also when the folder was renamed in Obsidian. */
  set folder(path: string) { this.kept.folder = path; this.save(); }
  /** The parties are looked for in another folder. */
  keepIn(path: string) { this.folder = path; this.notes.moved(); }
  get hexNotes() { return this.kept.hexNotes; }
  set hexNotes(on: boolean) { this.kept.hexNotes = on; this.save(); }
  get moving() { return this.kept.moving; }
  set moving(on: boolean) { this.kept.moving = on; this.save(); }
  get hexFolder() { return this.kept.hexFolder; }
  set hexFolder(path: string) { this.kept.hexFolder = path; this.save(); }

  get logging() { return this.kept.logging; }
  set logging(on: boolean) { this.kept.logging = on; this.save(); }
  get logFolder() { return this.kept.logFolder; }
  set logFolder(path: string) { this.kept.logFolder = path; this.save(); }

  async onload() {
    joinUpdates(this, changelog);
    if (requireApiVersion('1.8.7')) { const { app } = this; storeIn({ get: k => app.loadLocalStorage(k) as unknown, set: (k, v) => { app.saveLocalStorage(k, v); } }); }
    const saved = await this.loadData() as Partial<Data> | null, data: Data = this.kept = { scenes: {}, following: '', parties: {}, name: '', maps: [], charts: {}, world: '', journeys: {}, ...saved, plain: Array.isArray(saved?.plain) ? saved.plain : [], flats: Array.isArray(saved?.flats) ? saved.flats : [], styles: saved?.styles && typeof saved.styles === 'object' ? { ...saved.styles } : {}, calendars: Object.fromEntries(Object.entries(saved?.calendars ?? {}).flatMap(([id, c]) => { const is = calendarOf(c); return is ? [[id, is]] : []; })), made: Array.isArray(saved?.made) ? saved.made : [], rules: rulesOf(saved?.rules), ...saved?.custom && { custom: rulesOf(saved.custom) }, unit: saved?.unit === 'km' ? 'km' : 'mi', folder: folderOf(saved?.folder) || FOLDER, hexNotes: saved?.hexNotes !== false, hexFolder: folderOf(saved?.hexFolder) || HEXES, moving: saved?.moving === true, logging: saved?.logging !== false, logFolder: folderOf(saved?.logFolder) || LOGS, logs: saved?.logs ?? {}, dungeons: saved?.dungeons ?? {}, encounters: choiceOf(saved?.encounters) };
    this.world = this.generated(data.world) ?? this.drawn; this.places = new AddedPlaces(this, () => this.world.chart ? markOf(this.world) : DRAWN); await this.places.load();
    sortByWorld(data, data.journeys, markOf(this.world) || (Object.values(saved?.parties ?? {}).some(p => (p as { state?: unknown }).state) ? FORMER : '')); // journeys but no maps: they were made on the former one
    // A walk changes a lot at once: it is written when a moment has passed, and at the latest when the plugin is switched off.
    let due = 0; const write = () => { window.clearTimeout(due); due = 0; void this.saveData(data); }; this.save = () => { due ||= window.setTimeout(write, 300); }; this.register(() => { if (due) write(); });
    this.registerEvent(this.app.workspace.on('quit', tasks => { if (due) { window.clearTimeout(due); due = 0; tasks.add(() => this.saveData(data)); } }));
    const notes = this.notes = new PartyNotes(this, data, this.save, () => markOf(this.world), this), atlas = this.atlas = new AtlasScenes(this, notes, data.scenes, this.save, HexcrawlPlugin.forScenes(this));
    this.sheets = new CharacterSheets(this, { members: id => notes.people(id), rules: () => this.rules, kept: data, save: () => this.save() });
    this.dungeons = new AtlasDungeons(this, data.dungeons, () => this.world.chart ? idOf(this.world.chart) : '', atlas, () => this.save());
    this.encounters = new VaultEncounters(this, data.encounters, () => this.save());
    this.hexes = new VaultHexes(this, this); this.register(this.hexes.watch(() => atlas.heed()));
    this.logs = new TravelLogs(this, data.logs, this, () => this.hexNotes ? this.hexes.notes() : []); notes.onwrote = (world, id, s) => this.logs.wrote(world, id, s, () => [notes.parties().find(p => p.id === id)?.name, nameOf(this.world)]);
    this.register(oneMapTab(this.app, WorkspaceLeaf.prototype));
    this.registerView(VIEW, leaf => new HexcrawlView(leaf, this)); this.addSettingTab(new HexcrawlSettings(this));
    this.addRibbonIcon(ICON, 'Open the hexcrawl', () => this.open());
    this.addCommand({ id: 'open', name: 'Open the map', callback: () => this.open() });
    this.addCommand({ id: 'open-atlas', name: 'Open as Atlas scene', callback: () => atlas.open() });
    this.addCommand({ id: 'bare', name: 'Switch the Atlas scene between 2D and 3D', checkCallback: checking => atlas.bare(!checking) });
    this.addCommand({ id: 'generate', name: 'Generate a world', callback: () => this.make() });
    this.addCommand({ id: 'maps', name: 'Add or change maps', callback: () => this.build() });
  }

  /** What the scenes of Atlas need of the plugin, as it is whenever they ask. */
  private static forScenes(plugin: HexcrawlPlugin): Rest {
    return {
      open: () => plugin.open(), close: () => plugin.app.workspace.detachLeavesOfType(VIEW), mount: (el, bridge) => plugin.mount(el, bridge),
      get blank() { return !landed(plugin.world); }, plain: world => plugin.flatOnly(world), get art() { return plugin.art; }, get almanac() { return plugin.almanac; }, get chart() { return plugin.world.chart; }, get grid() { return plugin.grid; }, get lies() { return plugin.lies; }, get shards() { return plugin.shards; }, land: () => landOf(plugin.world), get dungeons() { return plugin.dungeons; }, get moving() { return plugin.moving; }, own: () => plugin.own(), hexNotes: () => plugin.hexNotes ? plugin.hexes.notes() : [], get encounters() { return plugin.encounters; }, turn: world => { const w = world ? plugin.generated(world) : plugin.drawn; if (w) plugin.turn(w); return !!w; }, get name() { return nameOf(plugin.world); }, get rules() { return plugin.rules; }, get unit() { return plugin.unit; }, get logging() { return plugin.logging; }, get sheets() { return plugin.sheets; },
    };
  }

  /** What the vault has for a map, besides what Atlas has. */
  private tied(bridge: Bridge): Bridge { return { ...bridge, ...this.hexNotes && { hexNotes: this.hexes }, ...this.encounters.checks.on && { encounters: this.encounters }, dungeons: this.dungeons, logs: this.logging, sheets: this.sheets }; }
  /** What the map's tab shows. A generated world has its 2D map there too, for whoever has no Atlas. Where Atlas is on, 2D is its scene, and a tab in 3D has no way to another. */
  tab(el: HTMLElement, near?: Eye): Tabbed {
    const { chart } = this.world, { atlas } = this; if (!chart) return this.mount(el, atlas.bridge('tab')); const id = idOf(chart), flat = this.plain || this.kept.flats.includes(id);
    const sides = mountSides(el, {
      flat, near, alone: this.plain || !flat && atlas.ready, flipped: on => this.seeFlat(id, on), fault: 'The 3D map could not be opened. Close this tab and open it again.',
      sheet: (place, eye) => mountFlat(place, chart, { own: this.own(), almanac: this.almanac, rules: structuredClone(this.rules), shards: this.shards, near: eye, art: this.art, onArt: style => { this.art = style; }, bridge: this.tied(atlas.bridge('sheet')) }),
      solid: () => Promise.resolve(place => this.mount(place, atlas.bridge('tab'))),
    });
    return { dispose: () => sides.dispose(), eye: () => sides.view && { world: id, eye: sides.view.eye() } };
  }
  /** The 3D map in an element, or while there is no world yet, the way to one. */
  mount(el: HTMLElement, bridge: Bridge): Hexcrawl {
    const { world, places } = this;
    if (landed(world)) return mountHexcrawl(el, { name: nameOf(world), maps: landOf(world), rules: structuredClone(this.rules), unit: this.unit, almanac: this.almanac, art: this.art, onArt: style => { this.art = style; this.atlas.heed(); }, lies: this.lies, shards: this.shards, village: t => village(t) ?? places.village(t), city: t => city(t) ?? places.city(t), adds: t => village(t) || city(t) ? undefined : places.adds(t) }, { bridge: this.tied(bridge), own: this.own() });
    return this.begin(el);
  }
  /** The page where a world is generated, or an earlier one opened. */
  begin(el: HTMLElement): Hexcrawl {
    return startPage(el, { shelf: this.shelf, licence: LICENCE, open: id => { const w = id === DRAWN ? this.drawn : this.generated(id); if (w) void this.enter(w); }, flat: () => this.atlas.ready, ready: (chart, _, plain, art) => { this.choosePlain(idOf(chart), plain); this.chooseArt(idOf(chart), art); return this.enter({ name: '', maps: [], chart }); }, also: { text: this.drawn.maps.length ? 'Change your own maps' : 'Use maps of your own', press: () => this.build() } });
  }
  /** Goes into a world: in Atlas, where it is flat first, or without Atlas in this tab. */
  private async enter(w: World) {
    this.turn(w); const pages = () => this.app.workspace.getLeavesOfType(VIEW).filter(l => l.view instanceof HexcrawlView && l.view.making);
    if (w.chart && this.atlas.ready) { if (!await this.atlas.open()) throw Error('Atlas could not make its scene.'); for (const l of pages()) l.detach(); return; }
    for (const { view } of pages()) if (view instanceof HexcrawlView) { view.making = false; view.mount(); }
  }
  /** The worlds of this vault: those that were generated, the newest first, and the one of drawn maps. */
  get worlds() { const { drawn } = this; return [...this.ids.map(id => ({ id, name: this.generated(id).chart.name, made: 0 })).reverse(), ...drawn.maps.length ? [{ id: DRAWN, name: nameOf(drawn), made: 0, stays: true }] : []]; }
  /** The ids of the generated worlds, the newest last. When those were made that are from before this was kept, nobody knows: they come first. */
  private get ids() { const { charts, made } = this.kept; return [...Object.keys(charts).filter(id => !made.includes(id)), ...made.filter(id => id in charts)]; }
  private shelf: Shelf = {
    list: () => this.worlds, keep: (_, chart) => { const id = idOf(chart); this.kept.charts[id] = JSON.stringify(chart); this.kept.made = [...this.kept.made.filter(m => m !== id), id]; this.save(); return true; },
    forget: id => { if (id === this.kept.world) this.turn(this.drawn); const { charts, journeys, scenes, parties, logs } = this.kept; for (const k in logs) if (k.startsWith(id + '/')) delete logs[k]; delete charts[id]; this.kept.made = this.kept.made.filter(m => m !== id); delete journeys[id]; this.choosePlain(id, false); this.seeFlat(id, false); this.chooseArt(id, 'classic'); delete this.kept.calendars[id]; this.dungeons.forget(id); dropWorld(id).catch(e => console.error(e)); this.places.forget(id).catch(e => console.error(e)); for (const p of Object.values(parties)) delete p.worlds[id]; for (const k in scenes) if (worldIn(k) === id) delete scenes[k]; this.save(); },
  };
  private generated(id: string): World | null { const c = this.kept.charts[id]; return c ? { name: '', maps: [], chart: JSON.parse(c) as Chart } : null; }
  /** The world of drawn maps, also while a generated one is on. */
  get drawn(): World { const { name, maps } = this.kept; return this.world?.maps.length ? this.world : { name, maps: maps.map(m => JSON.parse(m) as DrawnMap) }; }
  /** The journey of no party, which belongs to this vault and to the world's first map. */
  private own(): Journey {
    const { journeys } = this.kept, mark = markOf(this.world);
    return { read: () => { const s = journeys[mark] ?? null; return { state: s && structuredClone(s), view: views.get() }; }, write: S => { views.set(S); journeys[mark] = structuredClone(partyOf(S)); this.save(); this.logs.wrote(mark, '', journeys[mark], () => [nameOf(this.world)]); } };
  }

  /** The window in which the world is put together. */
  build(then?: () => void) { new WorldModal(this.app, this.drawn, w => { this.turn(w); then?.(); }).open(); }
  /** Goes over to this world. With another first map, every party is where it was in that one. */
  turn(w: World) { const was = markOf(this.world), { grid } = this; this.world = w; this.keepWorld(); if (this.grid !== grid) this.hexes.turn(); if (markOf(w) !== was) this.notes.turn(); this.restart(); }
  keepWorld() {
    const { chart, name, maps } = this.world; if (chart) { this.kept.world = markOf(this.world); this.kept.charts[this.kept.world] = JSON.stringify(chart); } else { this.kept.world = ''; this.kept.name = name; this.kept.maps = maps.map(m => JSON.stringify(m)); } this.save();
  }
  /** Goes over to one of the worlds there are. */
  choose(id: string) { const w = id === DRAWN ? this.drawn : this.generated(id); if (w) this.turn(w); }
  /** The GM is done with the settings. The notes of the parties name what they travel by. */
  settled() { this.restart(); this.notes.measured(); }
  /** Whatever is on screen begins again, with the world and the rules as they are now. */
  restart() { for (const { view } of this.app.workspace.getLeavesOfType(VIEW)) if (view instanceof HexcrawlView && !view.making) view.mount(); this.atlas.again(); }

  /** Opens the page where a world is generated. */
  make() { return this.open(true); }
  /** Goes to the map's tab, or opens one. A generated world is in Atlas, where that is turned on. */
  private async open(making = false) {
    if (!making && this.world.chart && this.atlas.ready) { await this.atlas.open(); return; } const { workspace } = this.app; let leaf = workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) { leaf = workspace.getLeaf('tab'); await leaf.setViewState({ type: VIEW, active: true }); }
    await workspace.revealLeaf(leaf); if (making && leaf.view instanceof HexcrawlView && !leaf.view.making) { leaf.view.making = true; leaf.view.mount(); }
  }
}
