// Parties as notes: one in a folder of the GM's choice for each, with its side, its members and where it is as properties. What is written there by hand counts as much as
// what is done on the map. The text under the properties is the GM's and is never touched. What would only clutter a note, such as every explored hex, is kept with the plugin.
import { Notice, TFile, normalizePath } from 'obsidian';
import type { Plugin, TAbstractFile } from 'obsidian';
import { POINTY, key } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import { SHUT } from '../generator/shards';
import type { Spot } from '../generator/types';
import type { LiveMap } from '../map/bridge';
import { clock } from '../map/clock';
import { PACE, RULES, aboutOf, choiceOf, inUnit, isFree, paceOf, wanted } from '../map/rules';
import type { Rules, Unit } from '../map/rules';
import { longDate } from '../party/calendar';
import type { Calendar } from '../party/calendar';
import { partyOf, setOut, views } from '../party/journey';
import type { Journey, State } from '../party/journey';
import { entryOf, lineOf } from '../party/roster';
import type { Props } from './inside';
import { notesOf } from './vault';
import type { Creature, Member, Party, Roster, Side } from '../party/roster';

export const FOLDER = 'parties';
/** What the GM has set for them: the folder, what makes a note a creature and what is shown of it, what a party can travel by, what distances are written in, and whether there is a travel log. grid: how the hexes of the world stand, and so what their numbers are. lies: which of them are on the map. */
export interface Ways { folder: string; readonly grid: Lattice; readonly lies: (q: number, r: number) => boolean; readonly rules: Pick<Rules, 'creature' | 'about' | 'means'>; readonly unit: Unit; readonly logging?: boolean; calendar?(world: string): Calendar | undefined }
/** A folder as it can be written in the settings, or nothing when it is none. */
export const folderOf = (v: unknown) => typeof v !== 'string' ? '' : v.split(/[\\/]+/).map(s => s.trim()).filter(Boolean).join('/');
/** A name as a file can have it. */
export const titleOf = (name: string) => name.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
/** Where a party is in one world. state: its journey there, once it has travelled. hex: where it was set down, while it has none; empty when it is off the map. */
export interface Place { hex: string; state: State | null }
/** What is kept of a party besides its note. noted: the hex as the note last had it, so that a change made there can be told from one made here. worlds: its place in each, by the mark of the world; '' is that of no world yet. */
export interface Known { path: string; noted: string; worlds: Record<string, Place>; dated?: boolean; token?: { id: string; imagePath: string; side: Side } }
export interface Book { following: string; parties: Record<string, Known> }

/** Parties were once saved with a single journey, whatever the world. Each goes to the world it was made in: the one where the journey of no party has the same land, for they often began as one, or else the one there is now. */
export function sortByWorld(book: Book, journeys: Record<string, State>, mark: string) {
  for (const k of Object.values(book.parties) as (Known & { state?: State | null })[]) {
    if (k.worlds) continue; const { state = null, noted } = k, of = state?.wild && Object.keys(journeys).find(m => journeys[m].wild === state.wild);
    k.worlds = { [of || mark]: { hex: noted, state } }; delete k.state;
  }
}

export const sideOf = (v: unknown): Side | null => /monster/i.test(String(v)) ? 'monsters' : /player/i.test(String(v)) ? 'players' : null;
const text = (L: Lattice, v: unknown) => { const h = L.hexOf(v); return h ? L.num(...h) : ''; };

export class PartyNotes implements Roster {
  /** The map on screen, once it can be asked for things. */
  live: LiveMap | null = null;
  /** The journey on screen was handed to a party: what belongs to it goes along. */
  oncarry = (_from: string, _to: string) => {};
  /** A journey was written down: that of this party, in this world. */
  onwrote = (_world: string, _id: string, _state: State) => {};
  private heard = new Set<() => void>(); private due = new Map<string, number>(); private ring = 0; private writing = new Set<string>(); private begun = false; private unnamed = new Set<string>(); private asked = new Map<string, string>();

  /** mark: which world it is now. */
  constructor(private plugin: Plugin, private book: Book, private save: () => void, private mark: () => string, private ways: Ways = { folder: FOLDER, grid: POINTY, lies: () => true, rules: RULES, unit: 'mi' }) {
    const { vault, metadataCache, workspace } = plugin.app, ours = (f: TAbstractFile): f is TFile => f instanceof TFile && f.extension === 'md' && this.holds(f);
    workspace.onLayoutReady(() => { this.readAll(); this.tell(); });
    plugin.registerEvent(metadataCache.on('changed', file => { if (ours(file)) this.later('read:' + file.path, 700, () => { this.read(file); this.tell(); }); }));
    plugin.registerEvent(metadataCache.on('resolved', () => { if (this.begun) return; this.begun = true; this.readAll(); this.tell(); }));
    plugin.registerEvent(vault.on('rename', (file, old) => {
      if (!(file instanceof TFile) && (ways.folder + '/').startsWith(old + '/')) { ways.folder = file.path + ways.folder.slice(old.length); this.tell(); } // the folder itself has another name, or lies elsewhere
      for (const k of Object.values(book.parties)) if (k.path === old) { k.path = file.path; save(); this.tell(); }
    }));
    plugin.registerEvent(vault.on('delete', file => { if (ours(file)) this.tell(); }));
    plugin.register(() => { for (const t of this.due.values()) window.clearTimeout(t); window.clearTimeout(this.ring); });
  }

  /* ---------- the notes ---------- */
  private holds(f: TAbstractFile) { return f.path.startsWith(this.ways.folder + '/'); }
  private get files() { return notesOf(this.plugin.app).filter(f => this.holds(f)); }
  get folder() { return this.ways.folder; }
  /** The GM keeps the parties in another folder now. No note is moved. */
  moved() { this.readAll(); this.tell(); }
  /** Distances are written in another unit from now on. */
  measured() { for (const id in this.book.parties) this.mirror(id); this.tell(); }
  /** The calendar of this world is another one, or is switched on or off. */
  dated() { for (const id in this.book.parties) this.mirror(id); }
  private props(file: TFile): Props { return this.plugin.app.metadataCache.getFileCache(file)?.frontmatter ?? {}; }
  private file(id: string) { return this.plugin.app.vault.getFileByPath(this.book.parties[id]?.path ?? ''); }
  /** A map has come up, and knows the names of places. */
  arrive(map: LiveMap) { this.live = map; for (const p of this.parties()) if (p.at && !this.props(this.file(p.id)).place) this.mirror(p.id); }
  known(id: string): Known | undefined { return this.book.parties[id]; }
  /** Whether it is a party that has a journey, be it in another world. */
  travels(id: string) { return Object.values(this.book.parties[id]?.worlds ?? {}).some(w => w.state); }
  /** Its place in the world as it is now. */
  private here(id: string): Place { return this.book.parties[id].worlds[this.mark()] ??= { hex: '', state: null }; }
  /** The world is another one: every note tells from now on where its party is in that. */
  turn() {
    const mark = this.mark(); for (const [id, { worlds }] of Object.entries(this.book.parties)) { if (worlds['']) { worlds[mark] ??= worlds['']; delete worlds['']; } this.unnamed.add(id); this.mirror(id); }
    this.save(); this.tell();
  }
  /** Whether a party's note is gone for good, and not merely not read yet. */
  gone(id: string) { return !this.file(id); }
  private later(what: string, ms: number, job: () => void) { window.clearTimeout(this.due.get(what)); this.due.set(what, window.setTimeout(() => { this.due.delete(what); job(); }, ms)); }
  private tell() { window.clearTimeout(this.ring); this.ring = window.setTimeout(() => this.heard.forEach(f => f()), 60); }
  watch(f: () => void) { this.heard.add(f); return () => { this.heard.delete(f); }; }
  private readAll() { for (const f of this.files) this.read(f); }

  /** Takes in what a note says: a party new to the plugin, or a hex changed by hand. */
  private read(file: TFile) {
    const p = this.props(file), { parties } = this.book; if (!sideOf(p.side)) return; const other = parties[p.id as string];
    if (!p.id || typeof p.id !== 'string' || other && other.path !== file.path && this.plugin.app.vault.getFileByPath(other.path)) { void this.write(file, { id: crypto.randomUUID() }); return; } // written by hand, or a copy of another party's note
    if (this.due.has('write:' + p.id) || this.writing.has(p.id)) return; // it is about to be written, and will be read again after that
    const { grid } = this.ways, hex = text(grid, p.hex); this.question(p.id, file, hex ? '' : String(p.hex ?? '').trim()); if (!other) { parties[p.id] = { path: file.path, noted: hex, worlds: { [this.mark()]: { hex, state: null } } }; this.save(); if (hex && !this.on(hex)) new Notice(`${file.basename}: ${SHUT}`); return; }
    if (other.path !== file.path) { other.path = file.path; this.save(); } const k = other, here = this.here(p.id);
    if (!hex && !here.state && k.noted && (p.hex == null || p.hex === '')) { k.noted = here.hex = ''; this.save(); } // taken off the map
    if (!hex || hex === k.noted) { if (this.stands(p.id) !== k.noted) this.mirror(p.id); return; } // the plugin was switched off before it could write
    k.noted = hex; this.save(); const no = this.put(p.id, grid.hexOf(hex)); if (no) { new Notice(`${file.basename}: ${no}`); this.mirror(p.id); }
  }
  /** Says that a note names no hex of the map, once for each thing written there. The note stays as it is: somebody may still be typing. */
  private question(id: string, file: TFile, wrong: string) {
    if (!wrong) { this.asked.delete(id); return; } if (this.asked.get(id) === wrong) return;
    this.asked.set(id, wrong); new Notice(`${file.basename}: there is no hex ${wrong}. Write its number as on the map, such as 1503 or -0412.`);
  }
  private async write(file: TFile, values: Record<string, unknown>) {
    const p = this.props(file); if (Object.entries(values).every(([k, v]) => JSON.stringify(p[k] ?? null) === JSON.stringify(v ?? null))) return;
    await this.plugin.app.fileManager.processFrontMatter(file, (fm: Props) => { for (const k in values) if (values[k] == null) delete fm[k]; else fm[k] = values[k]; });
  }
  /** Writes into the note where the party is and how far it has come. */
  private mirror(id: string) {
    this.later('write:' + id, 400, () => {
      const file = this.file(id), k = this.book.parties[id]; if (!file || !k || !this.mark()) return; const at = this.at(id), { state: s } = this.here(id); if (!at && !k.noted) return; k.noted = this.stands(id); this.save();
      const place = !at ? { place: null } : this.live ? { place: this.live.where(...at) || null } : this.unnamed.has(id) ? { place: null } : {}; this.unnamed.delete(id); // only a map knows the names
      const c = this.ways.calendar?.(this.mark()), date = s && c?.on ? { date: longDate(c, clock(s.t).day) } : k.dated ? { date: null } : {}; if (date.date) k.dated = true; else delete k.dated; // a date the GM wrote there is left alone while no calendar is used
      this.writing.add(id); void this.write(file, { hex: k.noted, ...place, ...date, ...(s ? { ...clock(s.t), ...this.by(s), ...this.far(s.miles ?? 0) } : this.travels(id) ? { day: null, time: null, travel: null, pace: null, miles: null, kilometres: null } : {}) }).catch(this.fail).finally(() => this.writing.delete(id));
    });
  }
  /** What it travels by, as the GM calls it, and its pace. */
  private by({ mode, pace }: State) { const m = choiceOf(this.ways.rules, mode); return { travel: m?.name ?? null, pace: m && isFree(m) ? paceOf(m, pace) : PACE[pace] ?? PACE[1] }; }
  /** The way it has come, under the name of its unit. */
  private far(mi: number) { const km = this.ways.unit === 'km'; return { miles: km ? null : mi, kilometres: km ? inUnit('km', mi) : null }; }
  private fail = (e: Error) => { console.error(e); new Notice(`Hexcrawl Worldbuilder: the party's note could not be written. ${e.message}`); };

  /* ---------- the parties ---------- */
  private at(id: string): Spot | null { const { state: s, hex } = this.here(id); return s ? [s.q, s.r] : this.on(hex); }
  /** The hex of that number, if it is on the map. */
  private on(hex: string) { const at = this.ways.grid.hexOf(hex); return at && this.ways.lies(...at) ? at : null; }
  /** The same as its note should have it. */
  private stands(id: string) { const at = this.at(id); return at ? this.ways.grid.num(...at) : ''; }
  private one(id: string, file: TFile | null): Party { return { id, name: file?.basename ?? this.book.parties[id].path.replace(/^.*\/|\.md$/g, ''), side: sideOf(file && this.props(file).side) ?? 'players', at: this.at(id), members: file ? this.members(file) : [] }; }
  parties(): Party[] { return this.files.filter(f => sideOf(this.props(f).side) && this.book.parties[this.props(f).id as string]?.path === f.path).map(f => this.one(this.props(f).id as string, f)).sort((a, b) => a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'players' ? -1 : 1); }
  /** Who a players' party is, each with the path of its note, if there is one. Nobody for a band of monsters, or once its own note is gone. */
  people(id: string) { const file = this.file(id), find = this.plugin.app.metadataCache; return !file || sideOf(this.props(file).side) !== 'players' ? null : { name: file.basename, people: this.members(file).map(({ name, link }) => ({ name, path: link && find.getFirstLinkpathDest(link, file.path)?.path || null })) }; }
  /** Its journey goes on even when its note is gone, and the note can be taken out of the trash again. */
  followed(): Party | null { const id = this.book.following; return this.travels(id) ? this.one(id, this.file(id)) : null; }
  follow(id: string | null, afresh?: State) {
    const here = id && this.book.parties[id] && this.here(id); if (here && !here.state) { if (afresh) here.state = structuredClone(partyOf(afresh)); else if (!this.travels(id)) return; } // without one it sets out as this world begins
    this.book.following = id ?? ''; this.save(); if (id) this.mirror(id); this.tell();
  }
  journey(): Journey {
    const id = this.book.following, world = this.mark(), here = this.here(id); // of this world, also when a map that is closing writes after the world has changed
    return { read: () => { const at = this.on(here.hex); return { state: here.state ? structuredClone(here.state) : at && setOut(at), view: views.get() }; }, write: S => { views.set(S); const was = here.state; here.state = structuredClone(partyOf(S)); this.save(); this.mirror(id); this.onwrote(world, id, here.state); if (was?.q !== S.q || was?.r !== S.r) this.tell(); } };
  }

  async add(name: string, side: Side, at: Spot, state: State | null, carries?: string) {
    const { vault } = this.plugin.app, title = titleOf(name), hex = this.ways.grid.num(...at); if (!title) throw Error('Give the party a name.');
    const path = normalizePath(`${this.folder}/${title}.md`); if (this.files.some(f => f.path.toLowerCase() === path.toLowerCase())) throw Error('There is a party of that name already.');
    if (!vault.getFolderByPath(this.folder)) await vault.createFolder(this.folder); const id = crypto.randomUUID();
    this.book.parties[id] = { path, noted: hex, worlds: { [this.mark()]: { hex, state: side === 'players' ? structuredClone(partyOf(state)) : null } } }; this.save();
    const file = await vault.create(path, `---\nid: ${id}\nside: ${side}\nmembers: []\nhex: "${hex}"\n---\n`); for (let i = 0; i < 60 && !this.props(file).id; i++) await sleep(50); // until Obsidian has read it
    if (carries != null) this.oncarry(carries, id); this.mirror(id); this.tell(); return id;
  }

  /** Sets it down, and leaves the note to whoever calls. Whatever it met stays behind. By what it goes on, and whether it stands on ice, only a map can tell: the next one that opens for it does. */
  private put(id: string, at: Spot): string | null {
    if (!this.ways.lies(...at)) return SHUT; if (this.live?.party?.id === id) return this.live.go(...at); const here = this.here(id), s = here.state, { grid } = this.ways;
    if (s) { s.q = at[0]; s.r = at[1]; delete s.ice; s.placed = true; if (s.met && !s.met.gone) s.met = { ...s.met, gone: true }; if (this.ways.logging && s.log?.length) { s.log = [...s.log, { w: Date.now(), k: 'moved', t: s.t, to: [...at, ''] }]; this.onwrote(this.mark(), id, s); } s.seen = [...new Set([...(s.seen ?? []), key(...at), ...grid.neighbours(...at).filter(n => this.ways.lies(...n)).map(n => key(...n))])]; } else here.hex = grid.num(...at); this.unnamed.add(id); this.save(); this.mirror(id); return null;
  }
  move(id: string, at: Spot) { const no = this.put(id, at); if (!no) this.tell(); return no; }

  /* ---------- who is in them ---------- */
  private members(file: TFile): Member[] {
    const list = this.props(file).members, { metadataCache } = this.plugin.app;
    return [list ?? []].flat().map(entryOf).filter(e => !!e).map(e => { const to = e.link ? metadataCache.getFirstLinkpathDest(e.link, file.path) : null; return { ...e, ...(to ? this.sheet(to) : { about: e.link ? 'Its note could not be found' : '', picture: '' }) }; });
  }
  /** What a character's or monster's own note says of it, as far as the GM wants to see it. */
  private sheet(file: TFile) {
    const p = this.props(file), { metadataCache, vault } = this.plugin.app, art = [p.portrait, p.image].find(v => typeof v === 'string' && v), find = (l: string) => metadataCache.getFirstLinkpathDest(l, file.path);
    const pic = art ? find(String(art).replace(/^!?\[\[|(\|.*)?\]\]$/g, '')) : p.class || !wanted(this.ways.rules).length ? ['jpg', 'png', 'webp'].map(e => find(`${file.basename}.${e}`)).find(f => f) : null; // a portrait is often no more than a picture of the same name
    return { about: aboutOf(this.ways.rules.about, p), picture: pic ? vault.getResourcePath(pic) : '' };
  }
  async enlist(id: string, link: string, name: string, by: number) {
    const file = this.file(id); if (!file) return; const { metadataCache, fileManager } = this.plugin.app, dest = (l: string) => l && metadataCache.getFirstLinkpathDest(l, file.path)?.path || l;
    await fileManager.processFrontMatter(file, (fm: Props) => {
      const list = [fm.members ?? []].flat(), i = list.findIndex(l => { const e = entryOf(l); return e && (link ? !!e.link && dest(e.link) === dest(link) : !e.link && e.name === name); }), e = i < 0 ? { link, name, count: 0 } : entryOf(list[i]);
      e.count += by; if (e.count < 1) { if (i >= 0) list.splice(i, 1); } else if (i < 0) list.push(lineOf(e)); else list[i] = lineOf(e); fm.members = list;
    });
  }
  /** Characters and monsters: every note with the properties that make one, an armor class and hit points by the book. Where none are asked for it is every note but those of the parties. */
  search(words: string, side: Side): Creature[] {
    const { metadataCache } = this.plugin.app, want = words.toLowerCase().split(/\s+/).filter(Boolean), marks = wanted(this.ways.rules), out: { rank: number; name: string; file: TFile }[] = [];
    for (const file of notesOf(this.plugin.app)) {
      const p = this.props(file); if (marks.length ? marks.some(k => p[k] == null) : this.holds(file)) continue; const name = String(p.name || p.title || file.basename), low = name.toLowerCase(); if (!want.every(w => low.includes(w))) continue;
      out.push({ rank: (!!p.class === (side === 'players') ? 0 : 4) + (want.length && low.startsWith(want[0]) ? 0 : 1), name, file });
    }
    return out.sort((a, b) => a.rank - b.rank || a.name.length - b.name.length || a.name.localeCompare(b.name)).slice(0, 8).map(({ name, file }) => { const s = this.sheet(file), { source } = this.props(file); return { link: metadataCache.fileToLinktext(file, ''), name, ...s, about: s.about && source ? `${s.about}, ${source}` : s.about }; });
  }
  get nobody() { const all = wanted(this.ways.rules).map(k => ({ ac: 'an armor class', hp: 'hit points' })[k] ?? k); return all.length ? `Nobody of that name has a note with ${all.length > 1 ? all.slice(0, -1).join(', ') + ' and ' : ''}${all.at(-1)}.` : 'There is no note of that name.'; }
  open(id: string, link = '') { const file = this.file(id); if (file) void this.plugin.app.workspace.openLinkText(link || file.path, file.path, 'tab'); }
}
