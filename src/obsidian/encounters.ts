// The GM's tables of random encounters, as the settings link them: a table in a note, or a folder of encounters made in Atlas VTT. All of it is only read.
import { Component, MarkdownRenderer, TFile, TFolder, loadPdfJs } from 'obsidian';
import type { Plugin } from 'obsidian';
import type { LandKind } from '../map/rules';
import { pluginsOf } from './inside';
import { booksOf, notesOf } from './vault';
import { aimOf, citedIn, headed, linkTo, named, pick, rollIn, tableFor, tableIn } from '../party/encounters';
import type { Aim, Choice, Cited, Encounters, Rolled } from '../party/encounters';

const ATLAS = 'atlas-vtt', KEPT = /^atlas-vtt\/collections\/[^/]+\/encounters(?:\/|$)/;
/** What is used of an encounter's file. quantity: a number of them, or dice. */
interface Fight { name: string; id: string; about: string; tokens: { name: string; note: string; quantity: string }[] }
export interface Offer { link: string; name: string; about: string }

/** Such a file, which others write. */
interface Saved { name?: unknown; id?: string; description?: unknown; atlasRecord?: { name?: unknown; id?: string }; tokens?: ({ name?: string; statblockPath?: unknown; quantity?: number | string } | null)[] }
const fightOf = (json: string): Fight | null => {
  const d = JSON.parse(json) as Saved | null, r = d?.atlasRecord ?? d; if (!Array.isArray(d?.tokens) || typeof r?.name !== 'string') return null;
  return { name: r.name, id: String(r.id ?? ''), about: typeof d.description === 'string' ? d.description : '', tokens: d.tokens.map(t => ({ name: String(t?.name ?? ''), note: typeof t?.statblockPath === 'string' ? t.statblockPath : '', quantity: String(t?.quantity ?? 1) })) };
};
/** An encounter in Markdown. Those of one kind are counted together. */
export function fightText({ name, about, tokens }: Fight) {
  const all = new Map<string, { dice: string[]; n: number }>();
  for (const t of tokens) { const k = t.note ? `[[${t.note.replace(/\.md$/, '')}|${t.name.replace(/[|[\]]/g, ' ')}]]` : t.name, a = all.get(k) ?? { dice: [], n: 0 }; if (/^\d+$/.test(t.quantity)) a.n += +t.quantity; else a.dice.push(t.quantity); all.set(k, a); }
  return [`**${name}**`, about, [...all].map(([who, { dice, n }]) => `- ${[...dice, ...n || !dice.length ? [n] : []].join(' + ')} × ${who}`).join('\n')].filter(Boolean).join('\n\n');
}

/** The little that is used of PDF.js, which Obsidian brings along. */
interface PdfJs { getDocument(from: { url: string; disableAutoFetch: boolean; disableStream: boolean }): { promise: Promise<{ getPageLabels(): Promise<string[] | null> }>; destroy(): Promise<void> } }

export class VaultEncounters implements Encounters {
  private read = new Map<string, { at: number; fight: Fight | null }>();
  private labels = new Map<string, { at: number; labels: Promise<string[] | null> }>();
  /** choice: as it is kept, and changed by the settings. */
  constructor(private plugin: Plugin, readonly checks: Choice, save: () => void) {
    plugin.registerEvent(plugin.app.vault.on('rename', (file, old) => { let changed = false; for (const t of Object.values(checks.tables)) for (const k of ['day', 'night'] as const) { const to = this.follow(t[k], old, file.path); if (to !== t[k]) { t[k] = to; changed = true; } } if (changed) save(); }));
  }
  /** A link after something was renamed. */
  private follow(link: string, old: string, to: string) {
    const aim = link && aimOf(link), bare = (p: string) => p.replace(/\.md$/i, ''); if (!aim) return link;
    if (bare(aim.path) === bare(old)) return /\[\[/.test(link) ? linkTo(aim, to) : to; return aim.path.startsWith(old + '/') ? link.replace(old, () => to) : link;
  }

  get app() { return this.plugin.app; }
  private find(aim: Aim, from = ''): TFile | TFolder | null { const { vault, metadataCache } = this.plugin.app; return metadataCache.getFirstLinkpathDest(aim.path, from) ?? vault.getFolderByPath(aim.path) ?? null; }
  private async fight(file: TFile) {
    const had = this.read.get(file.path); if (had?.at === file.stat.mtime) return had.fight; let fight: Fight | null = null;
    try { fight = fightOf(await this.plugin.app.vault.cachedRead(file)); } catch (e) { console.warn(`Hexcrawl Worldbuilder: ${file.path} could not be read`, e); } this.read.set(file.path, { at: file.stat.mtime, fight }); return fight;
  }
  private inside(folder: TFolder): TFile[] { return folder.children.flatMap(c => c instanceof TFolder ? this.inside(c) : c instanceof TFile && c.extension === 'json' ? [c] : []); }
  private async table(file: TFile, aim: Aim) { return tableIn(await this.plugin.app.vault.cachedRead(file), aim); }

  async roll(kind: LandKind, night: boolean): Promise<Rolled> {
    const link = tableFor(this.checks, kind, night); if (!link) return { fault: 'No table is linked for this terrain. Link one in the settings of Hexcrawl Worldbuilder, or roll on one of your own.' };
    try {
      const aim = aimOf(link), at = aim && this.find(aim); if (!aim || !at) return { fault: `${link} is not in this vault any more. Choose another in the settings of Hexcrawl Worldbuilder.` };
      if (at instanceof TFolder) {
        const files = this.inside(at), all = (await Promise.all(files.map(async file => ({ file, fight: await this.fight(file) })))).filter((f): f is { file: TFile; fight: Fight } => !!f.fight), some = all.filter(f => named(f.fight.name, this.checks.names));
        if (!some.length) return { fault: all.length ? `None of the encounters in ${at.name} has “${this.checks.names}” in its name.` : `There are no encounters in ${at.name}.` };
        const { file, fight } = some[Math.floor(Math.random() * some.length)]; return { text: rollIn(fightText(fight)), from: file.path, atlas: fight.id };
      }
      if (at.extension === 'json') { const fight = await this.fight(at); return fight ? { text: rollIn(fightText(fight)), from: at.path, atlas: fight.id } : { fault: `${at.name} is no encounter.` }; }
      const table = await this.table(at, aim); if (!table?.rows.length) return { fault: `There is no table at ${link}.` };
      const text = pick(table), fight = await this.linked(text, at.path); return { text, from: at.path, ...fight && { atlas: fight.id } };
    } catch (e) { console.error(e); return { fault: `The table could not be read. ${(e as Error).message}` }; }
  }
  /** The encounter of Atlas's that a text links, if it links one. */
  private async linked(text: string, from: string) { for (const [link] of text.matchAll(/\[\[[^\]]+\]\]/g)) { const aim = aimOf(link), file = aim && this.find(aim, from); if (file instanceof TFile && file.extension === 'json') { const fight = await this.fight(file); if (fight) return fight; } } return null; }

  async render({ text = '', from = '' }: Rolled, el: HTMLElement) {
    const part = new Component(); part.load(); await MarkdownRenderer.render(this.app, text, el, from, part);
    el.addEventListener('click', e => {
      const a = (e.target as Element).closest('a.internal-link'); if (!a) return; e.preventDefault(); this.open(a.getAttribute('data-href') ?? a.getAttribute('href') ?? '', from);
    });
    return () => part.unload();
  }
  open(link: string, from = '') {
    const file = this.app.metadataCache.getFirstLinkpathDest(link.replace(/#.*$/, ''), from);
    if (file?.extension === 'json') void this.fight(file).then(f => f && this.show({ atlas: f.id })); else void this.app.workspace.openLinkText(link, from, 'tab');
  }
  /** What a PDF calls its pages: the one that is printed 33 is seldom the 33rd of the file. Only that is read of it, and not all of a large book. */
  private pages(file: TFile) {
    const had = this.labels.get(file.path); if (had?.at === file.stat.mtime) return had.labels;
    const labels = (async () => { const job = (await loadPdfJs() as PdfJs).getDocument({ url: this.app.vault.getResourcePath(file), disableAutoFetch: true, disableStream: true }); try { return await (await job.promise).getPageLabels(); } finally { void job.destroy(); } })().catch((e): null => { console.warn(`Hexcrawl Worldbuilder: the pages of ${file.path} could not be read`, e); return null; });
    this.labels.set(file.path, { at: file.stat.mtime, labels }); return labels;
  }
  async book({ text = '' }: Rolled): Promise<Cited | null> {
    const files = booksOf(this.app), at = citedIn(text, files.map(f => f.basename)); if (!at) return null;
    const file = files[at.book], n = (await this.pages(file))?.lastIndexOf(at.page) ?? -1; return { link: `${file.path}#page=${n < 0 ? at.page : n + 1}`, page: at.page, name: file.basename };
  }
  private get manager() { return (pluginsOf(this.plugin.app)[ATLAS]?.api as { assetManager?: { open?(tab: string, show: { ids: string[] }): void } } | undefined)?.assetManager; }
  shows({ atlas }: Rolled) { return !!atlas && !!this.manager?.open; }
  show({ atlas }: Rolled) { if (atlas) this.manager?.open?.('encounters', { ids: [atlas] }); }

  /* ---------- for the settings ---------- */
  /** What was typed, as it is kept: with the whole path, so that no other note of the same name comes in its place. Throws with what is wrong. */
  async settle(typed: string): Promise<string> {
    if (!typed.trim()) return ''; const aim = aimOf(typed), at = aim && this.find(aim); if (!aim || !at) throw Error('There is no such note or folder.');
    if (at instanceof TFolder) { if (!this.inside(at).length) throw Error('There are no Atlas encounters in this folder.'); return at.path; }
    if (at.extension === 'json') { if (!await this.fight(at)) throw Error('This is no encounter.'); return `[[${at.path}]]`; }
    if (!(await this.table(at, aim))?.rows.length) throw Error(aim.block || aim.heads.length ? 'There is no table there.' : 'There is no table in this note.'); return linkTo(aim, at.path);
  }
  /** Every table in the vault's notes, and every folder of Atlas's encounters. */
  offers(): Offer[] {
    const { vault, metadataCache } = this.plugin.app, out: Offer[] = [], had = new Set<string>();
    for (const file of notesOf(this.plugin.app)) {
      const cache = metadataCache.getFileCache(file), tables = cache?.sections?.filter(s => s.type === 'table') ?? [];
      for (const t of tables) {
        const chain: { text: string; level: number }[] = []; for (const h of cache.headings ?? []) { if (h.position.start.offset > t.position.start.offset) break; while (chain.length && chain.at(-1).level >= h.level) chain.pop(); chain.push({ text: headed(h.heading), level: h.level }); }
        const heads = chain.map(h => h.text).filter(Boolean), link = linkTo({ heads: tables.length > 1 ? heads : [], block: t.id ?? '' }, file.path); if (had.has(link)) continue; had.add(link); out.push({ link, name: [file.basename, ...heads].join(' › '), about: [file.parent?.path === '/' ? '' : file.parent?.path, t.id && '^' + t.id].filter(Boolean).join(', ') });
      }
    }
    const down = (f: TFolder): number => { const n = f.children.reduce((n, c) => n + (c instanceof TFolder ? down(c) : c instanceof TFile && c.extension === 'json' ? 1 : 0), 0); if (n && KEPT.test(f.path)) out.push({ link: f.path, name: f.path.replace(/^.*?\/encounters\/?/, '').split('/').filter(Boolean).join(' › ') || 'All encounters', about: `Atlas, ${f.path.split('/')[2]}, ${n} encounter${n > 1 ? 's' : ''}` }); return n; };
    const top = vault.getFolderByPath(`${ATLAS}/collections`); if (top) down(top); return out;
  }
}
