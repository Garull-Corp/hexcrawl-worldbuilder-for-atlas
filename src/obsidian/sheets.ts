// The character sheets, which another plugin keeps: My D&D Vault, or Fifth Edition Vault, as its public edition is called. What a party's rests and failed saves change is that plugin's to know. Here it is only asked to, through the api it offers.
// Nothing is written before the GM has said yes. Without such a plugin none of this shows.
import { Modal, Notice, Setting } from 'obsidian';
import type { App, ButtonComponent, Plugin } from 'obsidian';
import { systemOf } from '../map/rules';
import type { Rules } from '../map/rules';
import { dies, ordersOf } from '../party/sheets';
import type { Back, Due, Order } from '../party/sheets';
import { pluginsOf } from './inside';

/** What became of one character. character: the path of its note. */
export interface Answer { character: string; name: string; status: 'done' | 'skipped' | 'failed'; reason?: string; exhaustion?: number }
interface Change { answers: Answer[]; receipt: object | null }
/** As much of the other plugin's api as is used here. An addition to it keeps its version. */
export interface SheetApi {
  readonly version: number;
  look(characters: string[]): Promise<Answer[]>;
  rest(characters: string[], kind: 'short' | 'long'): Promise<Change>;
  addExhaustion(characters: string[], levels: number): Promise<Change>;
  undo(receipt: object): Promise<Answer[]>;
}
const KEEPERS = ['fifth-edition-vault', 'my-dnd-vault'], KNOWN = 1;
/** The api of whichever of the two is on, if it is one that is known here. */
export function sheetApi(app: App): SheetApi | null {
  const all = pluginsOf(app);
  for (const id of KEEPERS) try { const api = all[id]?.api as SheetApi | undefined; if (api?.version === KNOWN) return api; } catch (e) { console.warn(`Hexcrawl: ${id} could not be asked for its character sheets`, e); }
  return null;
}
/** Exhaustion is what a failed save costs by the rules of 2024, and the sheets count it as those do. */
export const usual = (r: Rules) => ['dnd2024', 'custom'].includes(systemOf(r));

const list = (all: string[]) => all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0] ?? '', levels = (n: number) => `${n} level${n > 1 ? 's' : ''} of Exhaustion`;
/** Each that was left out once, with the first reason there is. */
const leftOut = (answers: Answer[]) => [...new Map(answers.filter(a => a.status !== 'done').reverse().map(a => [a.character, `${a.name}: ${a.reason ?? 'no reason was given.'}`])).values()].reverse();

/** What the GM is asked. failed: for each save, by its place, who did not make it; null where nothing is to be written. */
export interface Asked { party: string; due: Due[]; who: Answer[]; out: string[]; rules: Rules }
export interface Talk { ask(what: Asked): Promise<Map<number, Set<string>> | null>; takeBack(told: string[]): Promise<boolean>; tell(text: string, stays?: boolean): void }

/** parties: the members of one, as the paths of their notes; null for a band of monsters. kept: what the GM has set, or nothing yet. */
export interface Ties { members(party: string): { name: string; people: { name: string; path: string | null }[] } | null; readonly rules: Rules; kept: { sheets?: boolean }; save(): void }
export class CharacterSheets {
  private off = false; private work: Promise<unknown> = Promise.resolve();
  constructor(private plugin: Plugin, private ties: Ties, private talk: Talk = windows(plugin.app)) { plugin.register(() => { this.off = true; }); }
  /** Whether there is a plugin with sheets to write to. */
  get there() { return !!sheetApi(this.plugin.app); }
  get on() { return this.ties.kept.sheets ?? usual(this.ties.rules); }
  set on(on: boolean) { this.ties.kept.sheets = on; this.ties.save(); }

  /** One after the other: what is asked here and written there never crosses. */
  private queue<T>(job: () => Promise<T | null>): Promise<T | null> { const next = this.work.then((): Promise<T | null> | null => this.off ? null : job()).catch((e: Error): null => { console.error(e); this.talk.tell(`The character sheets could not be updated: ${e.message}`, true); return null; }); this.work = next; return next; }
  offer(party: string, due: Due[]): Promise<Back | null> { return this.queue(() => this.propose(party, due)); }

  private async propose(party: string, due: Due[]): Promise<Back | null> {
    const api = this.on ? sheetApi(this.plugin.app) : null, whole = api && this.ties.members(party); if (!whole) return null; const { rules } = this.ties;
    const answers = await api.look([...new Set(whole.people.flatMap(p => p.path ? [p.path] : []))]), who = answers.filter(a => a.status === 'done');
    const out = [...answers.filter(a => a.status === 'skipped').map(a => `${a.name} has no character sheet.`), ...leftOut(answers.filter(a => a.status === 'failed')), ...whole.people.filter(p => !p.path).map(p => `${p.name}: its note could not be found.`)];
    if (!who.length) { const broken = leftOut(answers.filter(a => a.status === 'failed')); if (broken.length) this.talk.tell(['The character sheets were not updated.', ...broken].join('\n'), true); return null; } // a party without characters is not asked about
    const failed = await this.talk.ask({ party: whole.name, due, who, out, rules }); return failed && !this.off ? this.write(api, who, ordersOf(due, failed)) : null;
  }
  /** What goes wrong with one sheet, or with one of the orders, holds up none of the others. */
  private async write(api: SheetApi, who: Answer[], orders: Order[]): Promise<Back | null> {
    const all = who.map(a => a.character), name = new Map(who.map(a => [a.character, a.name])), done: { receipt: object; told: string }[] = [], wrong: string[] = [], right = new Set<string>();
    for (const o of orders) {
      const what = 'rest' in o ? `${o.rest === 'long' ? 'Long' : 'Short'} rest` : levels(o.levels);
      try {
        const { answers, receipt } = await ('rest' in o ? api.rest(all, o.rest) : api.addExhaustion(o.who, o.levels)), got = answers.filter(a => a.status === 'done').map(a => a.name); got.forEach(n => right.add(n));
        if (receipt) done.push({ receipt, told: `${what}: ${list(got)}` }); wrong.push(...leftOut(answers).map(l => `${what}. ${l}`));
      } catch (e) { console.error(e); wrong.push(`${what}. ${list('rest' in o ? [...name.values()] : o.who.map(w => name.get(w)))}: ${(e as Error).message}`); }
    }
    if (wrong.length) this.talk.tell(['Not everything could be written to the character sheets.', ...wrong].join('\n'), true); else if (right.size) this.talk.tell(`Updated on the character sheets: ${list([...right])}.`);
    return done.length ? () => this.queue(() => this.takeBack(api, done)).then(() => {}) : null;
  }
  /** The latest first, for a sheet is only put back while it is as the change left it. */
  private async takeBack(api: SheetApi, done: { receipt: object; told: string }[]): Promise<null> {
    if (!await this.talk.takeBack(done.map(d => d.told)) || this.off) return null;
    if (sheetApi(this.plugin.app) !== api) { this.talk.tell('The character sheets were left as they are. The plugin that keeps them was switched off or updated, and no longer knows what was changed.', true); return null; }
    const answers: Answer[] = [], wrong: string[] = []; for (const { receipt, told } of [...done].reverse()) try { answers.push(...await api.undo(receipt)); } catch (e) { console.error(e); wrong.push(`${told}. ${(e as Error).message}`); }
    wrong.unshift(...leftOut(answers)); if (wrong.length) this.talk.tell(['Not everything was taken back from the character sheets.', ...wrong].join('\n'), true); else this.talk.tell('Taken back from the character sheets.'); return null;
  }
}

/* ---------- the windows ---------- */
const windows = (app: App): Talk => ({
  ask: what => new Promise(done => new SheetsModal(app, what, done).open()),
  takeBack: told => new Promise(done => new BackModal(app, told, done).open()),
  tell: (text, stays) => { new Notice(`Hexcrawl Worldbuilder: ${text}`, stays ? 0 : undefined); }, // what went wrong stays until it is clicked
});

/** Asks once for all that came together, in the order it happened. Closing it writes nothing. */
class SheetsModal extends Modal {
  private failed = new Map<number, Set<string>>(); private yes = false;
  constructor(app: App, private what: Asked, private done: (failed: Map<number, Set<string>> | null) => void) { super(app); }
  onOpen() {
    const el = this.contentEl, { due, who, out, rules, party } = this.what; this.modalEl.addClass('hexcrawl-sheets'); this.setTitle('Update the character sheets?');
    el.createEl('p', { text: `${party} has stopped. This is what happened on the way, in order. Nothing is written until you say so.` }); let button: ButtonComponent | null = null;
    const steps = el.createEl('ol'), warning = el.createDiv({ cls: 'hexcrawl-faults', attr: { role: 'status' } }), weigh = () => {
      const orders = ordersOf(due, this.failed), dead = who.filter(a => dies(a.character, a.exhaustion ?? 0, orders)).map(a => a.name);
      warning.setText(dead.length ? `${list(dead)} would reach 6 levels of Exhaustion, which is death.` : ''); button?.setButtonText(orders.length ? 'Update the sheets' : 'Nobody failed');
    };
    due.forEach((d, i) => {
      const step = steps.createEl('li'); if (d.k === 'rest') { step.createEl('b', { text: `${d.long ? rules.longName : rules.shortName}${d.n > 1 ? `, ${d.n} times` : ''}` }); step.appendText(` for ${list(who.map(a => a.name))}`); return; }
      const box = step.createEl('fieldset'); box.createEl('legend', { text: `${rules.check}, ${rules.target} ${d.dc}: who failed?` }); const not = new Set<string>(); this.failed.set(i, not);
      for (const a of who) { const label = box.createEl('label'), tick = label.createEl('input', { type: 'checkbox' }); label.appendText(a.name); tick.onchange = () => { if (tick.checked) not.add(a.character); else not.delete(a.character); weigh(); }; }
    });
    if (due.some(d => d.k === 'save')) el.createEl('p', { cls: 'hexcrawl-care', text: 'Each failed save adds 1 level of Exhaustion.' });
    if (out.length) { el.createEl('p', { cls: 'hexcrawl-care', text: 'Left out:' }); const rest = el.createEl('ul', { cls: 'hexcrawl-care' }); for (const text of out) rest.createEl('li', { text }); }
    new Setting(el).addButton(b => b.setButtonText('Not now').onClick(() => this.close())).addButton(b => { button = b.setCta().onClick(() => { this.yes = true; this.close(); }); }); weigh();
  }
  onClose() { this.contentEl.empty(); this.done(this.yes ? this.failed : null); }
}
/** After Undo on the map. */
class BackModal extends Modal {
  private yes = false;
  constructor(app: App, private told: string[], private done: (yes: boolean) => void) { super(app); }
  onOpen() {
    const el = this.contentEl; this.modalEl.addClass('hexcrawl-sheets'); this.setTitle('Undo it on the character sheets too?'); el.createEl('p', { text: 'The map has gone back a step. With that step, this was written to the sheets:' });
    const all = el.createEl('ul'); for (const text of this.told) all.createEl('li', { text }); el.createEl('p', { cls: 'hexcrawl-care', text: 'A sheet whose hit points, rests or Exhaustion have changed since is left as it is, and you are told which.' });
    new Setting(el).addButton(b => b.setButtonText('Leave the sheets').onClick(() => this.close())).addButton(b => b.setButtonText('Undo on the sheets').setCta().onClick(() => { this.yes = true; this.close(); }));
  }
  onClose() { this.contentEl.empty(); this.done(this.yes); }
}
