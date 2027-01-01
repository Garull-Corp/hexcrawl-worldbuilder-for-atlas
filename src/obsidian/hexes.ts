// Notes on hexes: any note in the vault with a hex among its properties, but not those of parties. Its marker, and whether players see that, are properties too.
// The map only ever changes these three. What the note says is the GM's, and is never touched.
import { Component, MarkdownRenderer, Notice, TFile, normalizePath } from 'obsidian';
import type { Plugin } from 'obsidian';
import type { Lattice } from '../generator/hex';
import type { Spot } from '../generator/types';
import { halves, signOf } from '../party/hexnotes';
import type { Found, HexNote, HexNotes, Sign } from '../party/hexnotes';
import type { Props } from './inside';
import { sideOf, titleOf } from './notes';
import { notesOf } from './vault';

export const HEXES = 'hexes';
const HEX = 'hex', SIGN = 'marker', SHOWN = 'marker-shown';

export class VaultHexes implements HexNotes {
  private known = new Map<string, HexNote>(); private heard = new Set<() => void>(); private ring = 0; private begun = false; private asked = new Map<string, string>();

  /** ways: whether the GM wants them at all, the folder for new ones, and how the hexes of the world stand. */
  constructor(private plugin: Plugin, private ways: { readonly hexNotes: boolean; hexFolder: string; readonly grid: Lattice }) {
    const { vault, metadataCache, workspace } = plugin.app;
    workspace.onLayoutReady(() => this.readAll());
    plugin.registerEvent(metadataCache.on('resolved', () => { if (this.begun) return; this.begun = true; this.readAll(); }));
    plugin.registerEvent(metadataCache.on('changed', file => { const was = this.known.has(file.path); if (this.take(file) || was) this.tell(); })); // also when only its text is another
    plugin.registerEvent(vault.on('rename', (file, old) => {
      if (!(file instanceof TFile)) { if ((ways.hexFolder + '/').startsWith(old + '/')) ways.hexFolder = file.path + ways.hexFolder.slice(old.length); return; }
      if (this.known.delete(old)) { this.take(file); this.tell(); }
    }));
    plugin.registerEvent(vault.on('delete', file => { if (this.known.delete(file.path)) this.tell(); }));
    plugin.register(() => window.clearTimeout(this.ring));
  }

  private props(file: TFile): Props { return this.plugin.app.metadataCache.getFileCache(file)?.frontmatter ?? {}; }
  private name(file: TFile) { const p = this.props(file); return String(p.name || p.title || file.basename); }
  private tell() { window.clearTimeout(this.ring); this.ring = window.setTimeout(() => this.heard.forEach(f => f()), 60); }
  watch(f: () => void) { this.heard.add(f); return () => { this.heard.delete(f); }; }
  /** The hexes stand another way now, and a number names another one. */
  turn() { this.readAll(); }
  private num(at: Spot) { return this.ways.grid.num(...at); }
  private readAll() { this.known.clear(); for (const f of notesOf(this.plugin.app)) this.take(f); this.tell(); }
  /** Takes in what a note says of its hex. Tells whether it has one. */
  private take(file: TFile, p = this.props(file)) {
    const at = sideOf(p.side) ? null : this.ways.grid.hexOf(p[HEX]), was = this.known.has(file.path); if (!at) { this.known.delete(file.path); if (was || SIGN in p) this.question(file, p); return false; }
    this.asked.delete(file.path); this.known.set(file.path, { id: file.path, name: this.name(file), at, sign: signOf(p[SIGN]), shown: p[SHOWN] === true }); return true;
  }
  /** Says once that a note names no hex of the map. Only for a note that means to: other plugins have a property of that name as well, for a color. */
  private question(file: TFile, p: Props) {
    const wrong = !this.ways.hexNotes || sideOf(p.side) ? '' : String(p[HEX] ?? '').trim(); if (!wrong || this.asked.get(file.path) === wrong) return;
    this.asked.set(file.path, wrong); new Notice(`${file.basename}: there is no hex ${wrong}. Write its number as on the map, such as 1503 or -0412.`);
  }
  notes() { return [...this.known.values()].sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0] || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)); }

  async render(id: string, players: HTMLElement, gm: HTMLElement) {
    const { app } = this.plugin, file = app.vault.getFileByPath(id), part = new Component(); if (!file) return () => {}; const text = halves(await app.vault.cachedRead(file)); part.load();
    for (const [el, md] of [[players, text.players], [gm, text.gm]] as const) if (md) await MarkdownRenderer.render(app, md, el, id, part);
    for (const el of [players, gm]) el.addEventListener('click', e => { const a = (e.target as Element).closest('a.internal-link'); if (a) { e.preventDefault(); void app.workspace.openLinkText(a.getAttribute('data-href') ?? a.getAttribute('href') ?? '', id, 'tab'); } });
    return () => part.unload();
  }
  /** Every note but those of parties, and those the hex has already. */
  search(words: string, at: Spot): Found[] {
    const want = words.toLowerCase().split(/\s+/).filter(Boolean), out: { rank: number; name: string; file: TFile }[] = []; if (!want.length) return [];
    for (const file of notesOf(this.plugin.app)) {
      const name = this.name(file), low = `${name} ${file.basename}`.toLowerCase(), has = this.known.get(file.path); if (!want.every(w => low.includes(w)) || sideOf(this.props(file).side) || has && this.num(has.at) === this.num(at)) continue;
      out.push({ rank: low.startsWith(want[0]) ? 0 : 1, name, file });
    }
    return out.sort((a, b) => a.rank - b.rank || a.name.length - b.name.length || a.name.localeCompare(b.name)).slice(0, 8).map(({ name, file }) => { const has = this.known.get(file.path), dir = file.path.slice(0, -file.name.length - 1); return { id: file.path, name, about: [dir, has && `now on hex ${this.num(has.at)}`].filter(Boolean).join(', ') }; });
  }

  private async change(id: string, how: (p: Props) => void) {
    const { vault, fileManager } = this.plugin.app, file = vault.getFileByPath(id); if (!file) throw Error('The note is gone.'); let now: Props = {};
    await fileManager.processFrontMatter(file, (p: Props) => { how(p); now = { ...p }; }); this.take(file, now); this.tell(); // Obsidian itself reads it a moment later
  }
  /** A note that was on another hex moves here. There its marker has yet to be shown: what players may see is asked for each hex. */
  link(id: string, at: Spot) { return this.change(id, p => { p[HEX] = this.num(at); delete p[SHOWN]; }); }
  unlink(id: string) { this.known.delete(id); return this.change(id, p => { delete p[HEX]; delete p[SIGN]; delete p[SHOWN]; }); }
  mark(id: string, sign: Sign | null) { return this.change(id, p => { p[SIGN] = sign ?? 'none'; }); }
  show(id: string, on: boolean) { return this.change(id, p => { if (on) p[SHOWN] = true; else delete p[SHOWN]; }); }
  async add(name: string, at: Spot) {
    const { vault } = this.plugin.app, title = titleOf(name); if (!title) throw Error('Give the note a name.'); const path = normalizePath(`${this.ways.hexFolder}/${title}.md`);
    if (notesOf(this.plugin.app).some(f => f.path.toLowerCase() === path.toLowerCase())) throw Error('There is a note of that name already. Choose it from the list to link it.');
    if (!vault.getFolderByPath(this.ways.hexFolder)) await vault.createFolder(this.ways.hexFolder);
    const file = await vault.create(path, `---\n${HEX}: "${this.num(at)}"\n${SIGN}: note\n---\n> [!players]\n> \n\n`); this.take(file, { [HEX]: this.num(at) }); this.tell();
  }
  open(id: string) { void this.plugin.app.workspace.openLinkText(id, id, 'tab'); }
}
