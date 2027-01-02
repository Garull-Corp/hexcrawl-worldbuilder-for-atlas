// The travel log as a note: one for each journey, made once something has happened on it. What is written there, and what is left alone, is settled in party/log.ts.
import { MarkdownView, Notice, TFile, normalizePath } from 'obsidian';
import type { Plugin } from 'obsidian';
import type { Lattice } from '../generator/hex';
import type { Unit } from '../map/rules';
import type { Calendar } from '../party/calendar';
import type { HexNote } from '../party/hexnotes';
import type { State } from '../party/journey';
import { update } from '../party/log';
import type { Place, Style, Written } from '../party/log';
import { titleOf } from './notes';
import { notesOf } from './vault';

export const LOGS = 'travel-log';
const ID = 'travel-log';
/** The notes there are, by world and party. id: among the properties of the note, by which it is known again. written: see update. */
export type Shelved = Record<string, { id: string; path: string; written: Written }>;

export class TravelLogs {
  private due = new Map<string, number>(); private job: Promise<void> = Promise.resolve(); private told = false;

  /** ways: whether the GM wants a log, where new ones go, how hexes are numbered and in what distances are written, and the calendar of each world. pins: the GM's notes on hexes. */
  constructor(private plugin: Plugin & { save(): void }, private shelf: Shelved, private ways: { readonly logging: boolean; logFolder: string; readonly grid: Lattice; readonly unit: Unit; calendar?(world: string): Calendar | undefined }, private pins: () => HexNote[]) {
    plugin.registerEvent(plugin.app.vault.on('rename', (file, old) => {
      if (!(file instanceof TFile)) { if ((ways.logFolder + '/').startsWith(old + '/')) ways.logFolder = file.path + ways.logFolder.slice(old.length); return; }
      for (const k of Object.values(shelf)) if (k.path === old) { k.path = file.path; plugin.save(); }
    }));
    plugin.register(() => { for (const t of this.due.values()) window.clearTimeout(t); });
  }

  /** A journey was written down, and its note follows a moment later. names: what a new note is called after. */
  wrote(world: string, party: string, { log = [] }: Pick<State, 'log'>, names: () => (string | undefined)[]) {
    const key = `${world}/${party}`; if (!world || !this.ways.logging || !log.length && !this.shelf[key]) return; const { grid, unit } = this.ways, dates = this.ways.calendar?.(world), called = names(); // as they are now: another world may be on before it is written
    window.clearTimeout(this.due.get(key)); this.due.set(key, window.setTimeout(() => { this.due.delete(key); this.job = this.job.then(() => this.write(key, log, called, grid, unit, dates?.on ? dates : undefined)).then(() => { this.told = false; }, this.fail); }, 400));
  }
  private fail = (e: Error) => { console.error(e); if (this.told) return; this.told = true; new Notice(`Hexcrawl Worldbuilder: the travel log could not be written. ${e.message}`); };

  /** The note of a journey, also when it was renamed or moved while Obsidian was closed. */
  private find(key: string) {
    const k = this.shelf[key], { vault, metadataCache } = this.plugin.app; if (!k) return null; const at = vault.getFileByPath(k.path); if (at) return at;
    const file = notesOf(this.plugin.app).find(f => metadataCache.getFileCache(f)?.frontmatter?.[ID] === k.id) ?? null; if (file) k.path = file.path; return file;
  }
  private async write(key: string, log: State['log'], names: (string | undefined)[], grid: Lattice, unit: Unit, calendar: Calendar | undefined) {
    const { vault, workspace } = this.plugin.app; let file = this.find(key);
    if (!file) {
      const was = this.shelf[key]; if (was && !log.some(e => e.w > Math.max(0, ...Object.values(was.written)))) return; // a note the GM has deleted comes back whole once the journey goes on, and not before
      const { logFolder } = this.ways, name = titleOf(names.filter(Boolean).join(', ')) || 'Travel log', id = crypto.randomUUID(); if (!vault.getFolderByPath(logFolder)) await vault.createFolder(logFolder);
      let path = ''; for (let n = 1; !path || vault.getAbstractFileByPath(path); n++) path = normalizePath(`${logFolder}/${name}${n > 1 ? ` ${n}` : ''}.md`);
      file = await vault.create(path, `---\n${ID}: ${id}\n---\n`); this.shelf[key] = { id, path, written: {} };
    }
    // What the GM is typing there this moment is on the screen only. It is saved first, so that nothing of it is lost.
    for (const { view } of workspace.getLeavesOfType('markdown')) if (view instanceof MarkdownView && view.file === file) await view.save();
    const k = this.shelf[key], style = { ...this.style(file, grid, unit), calendar }; let now = k.written; const plan = (text: string) => { const next = update(text, log, k.written, style); now = next.written; return next.note; };
    const text = await vault.read(file); if (plan(text) !== text) await vault.process(file, plan); k.written = now; this.plugin.save(); // a file that stays as it is is not touched
  }
  /** Places that have a note are links to it: the note of their hex, or one of their name. */
  private style(log: TFile, grid: Lattice, unit: Unit): Style {
    const { metadataCache, vault } = this.plugin.app, pins = new Map<string, HexNote[]>(); for (const n of this.pins()) { const h = grid.num(...n.at); pins.set(h, [...pins.get(h) ?? [], n]); }
    const on = (p: Place) => pins.get(grid.num(p[0], p[1])) ?? [], link = (file: TFile, text: string) => `[[${metadataCache.fileToLinktext(file, log.path)}|${text}]]`, clean = (s: string) => s.replace(/[[\]|\n]/g, ' ');
    const named = (p: Place) => { if (!p[2] || !p[3] && /^(?:Open water|Wild lands|Frozen water)$/.test(p[2])) return null; const same = on(p).find(n => n.name.toLowerCase() === p[2].toLowerCase()); const file = same ? vault.getFileByPath(same.id) : metadataCache.getFirstLinkpathDest(p[2], log.path); return file && file !== log && file.extension === 'md' ? file : p[3] && on(p)[0] ? vault.getFileByPath(on(p)[0].id) : null; };
    return {
      unit, name: p => { const file = named(p); return file ? link(file, clean(p[2])) : clean(p[2]); },
      hex: p => { const num = grid.num(p[0], p[1]), file = on(p).map(n => vault.getFileByPath(n.id)).find(f => f && f !== log); return file && file !== named(p) ? link(file, num) : num; },
    };
  }
}
