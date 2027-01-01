// The villages, towns and cities that were added to open in 3D, and the window that adds one. The user saves two files on Watabou's website and chooses them here; the plugin itself never goes online.
// Each place is a file of its own in the plugin's folder, with a list of them beside it: together in data.json they would be written again at every step of a party.
import { ButtonComponent, Modal, Notice, Setting, normalizePath } from 'obsidian';
import type { App, Plugin } from 'obsidian';
import { digest } from '../generator/book';
import { makerOf, readPlace } from '../generator/settle';
import type { Maker } from '../generator/settle';
import SettleWorker from '../generator/settle-worker?worker';
import type { Files } from '../generator/settle-worker';
import type { City, Town, Village } from '../generator/types';

/** One of them in the list. world: the id of the world it lies in. bytes: what its file takes. */
export interface Added { name: string; world: string; maker: Maker; bytes: number }
export const spaceOf = (bytes: number) => bytes < 995e3 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`;
/** Where in the settings they are listed. */
export const LISTED = 'Places in 3D';
const idOf = (world: string, link = '') => digest(`${world} ${link}`);

export class AddedPlaces {
  private all: Record<string, Added> = {}; readonly folder: string;
  /** world: the id of the one that is on. */
  constructor(private plugin: Plugin, private world: () => string) { const { vault } = plugin.app; this.folder = normalizePath(`${plugin.manifest.dir ?? `${vault.configDir}/plugins/${plugin.manifest.id}`}/places`); }
  private get disk() { return this.plugin.app.vault.adapter; }
  private at(name: string) { return `${this.folder}/${name}.json`; }

  async load() {
    try { const list = this.at('list'); if (!await this.disk.exists(list)) return; for (const [id, p] of Object.entries(JSON.parse(await this.disk.read(list)) as Record<string, Added>)) if (typeof p?.name === 'string' && /^[\w-]+$/.test(id)) this.all[id] = p; } catch (e) { console.error('The list of added places cannot be read.', e); }
  }
  private write() { return this.disk.write(this.at('list'), JSON.stringify(this.all)); }

  /** All of them, whichever world they lie in. */
  list() { return Object.entries(this.all).map(([id, p]) => ({ id, ...p })); }
  private find<T extends Village | City>(maker: Maker, { link }: Town) { const id = link && idOf(this.world(), link); return id && this.all[id]?.maker === maker ? () => this.read<T>(id) : undefined; }
  village = (town: Town) => this.find<Village>('village', town);
  city = (town: Town) => this.find<City>('city', town);
  private async read<T>(id: string): Promise<T> {
    try { return JSON.parse(await this.disk.read(this.at(id))) as T; }
    catch (e) { new Notice(`The 3D map of ${this.all[id].name} is missing or damaged. Add its files again.`); await this.remove(id); throw e; }
  }

  /** What adds a place, for one that can be added and is not there yet. It tells whether it was. */
  adds = (town: Town) => { const maker = makerOf(town.link); return maker && !this.all[idOf(this.world(), town.link)] ? () => new Promise<boolean>(done => new PlaceModal(this.plugin.app, town, maker, this, done).open()) : undefined; };
  async keep(town: Town, maker: Maker, text: string, bytes: number) {
    const world = this.world(), id = idOf(world, town.link); if (!await this.disk.exists(this.folder)) await this.disk.mkdir(this.folder);
    try { await this.disk.write(this.at(id), text); this.all[id] = { name: town.name, world, maker, bytes }; await this.write(); } catch (e) { delete this.all[id]; if (await this.disk.exists(this.at(id))) await this.disk.remove(this.at(id)); throw e; }
  }
  async remove(...ids: string[]) { if (!ids.length) return; for (const id of ids) { delete this.all[id]; if (await this.disk.exists(this.at(id))) await this.disk.remove(this.at(id)); } await this.write(); }
  /** The world is deleted. */
  forget(world: string) { return this.remove(...this.list().filter(p => p.world === world).map(p => p.id)); }
}

/** The text of the place in the files, made beside the page, or in it where there can be no worker. */
function settled(files: Files): Promise<string> {
  const here = () => JSON.stringify(readPlace(files.maker, files.json, files.svg, files.name, files.link).place);
  return new Promise<string>((ok, no) => {
    let W: Worker; try { W = new SettleWorker(); } catch { ok(here()); return; }
    W.onmessage = ({ data: d }: MessageEvent<{ text?: string; wrong?: string }>) => { W.terminate(); if (d.text) ok(d.text); else no(Error(d.wrong)); };
    W.onerror = () => { W.terminate(); try { ok(here()); } catch (e) { no(e as Error); } }; W.postMessage(files);
  });
}

class PlaceModal extends Modal {
  private files: { json?: File; svg?: File } = {}; private faults: string[] = []; private busy = false; private ready: { text: string; bytes: number } | null = null; private added = false;
  constructor(app: App, private town: Town, private maker: Maker, private places: AddedPlaces, private done: (added: boolean) => void) { super(app); }

  onOpen() { this.modalEl.addClass('hexcrawl-world'); this.setTitle(`${this.town.name} in 3D`); this.draw(); }
  onClose() { this.contentEl.empty(); this.done(this.added); }

  private draw() {
    const el = this.contentEl, { town, files, ready, busy } = this; el.empty(); if (ready) { this.ask(el, ready); return; }
    const city = this.maker === 'city'; el.createEl('p', { text: `This ${town.type} is drawn by Watabou's ${city ? 'City' : 'Village'} Generator. It opens in 3D here once you add two files of that drawing. The links open in your browser.` });
    const steps = el.createEl('ol'), first = steps.createEl('li');
    if (city) { first.appendText('Save its '); first.createEl('a', { text: '.json file', href: `${town.link}&export=json` }); first.appendText(' and its '); first.createEl('a', { text: '.svg file', href: `${town.link}&export=svg` }); first.appendText('. Each link saves one, after a moment.'); }
    else { first.appendText('Open '); first.createEl('a', { text: `the drawing of ${town.name}`, href: town.link }); first.appendText(' and change nothing about it.'); steps.createEl('li', { text: 'Right-click it and choose “Export as”, “JSON”. Then do the same with “SVG”, which takes a moment.' }); }
    steps.createEl('li', { text: 'Add both files here.' });
    const pick = el.createEl('input', { type: 'file', attr: { multiple: '', accept: '.json,.svg', 'aria-label': `Files of ${town.name}` } }); pick.hide(); pick.onchange = () => { if (pick.files?.length) void this.take([...pick.files]); };
    new ButtonComponent(el.createDiv({ cls: 'hexcrawl-add' })).setButtonText(busy ? 'Reading the files…' : 'Add files').setDisabled(busy).setCta().onClick(() => pick.click());
    const waiting = !busy && !files.json !== !files.svg ? [`${(files.json ?? files.svg).name}: its .${files.json ? 'svg' : 'json'} file is still missing.`] : [];
    if (this.faults.length || waiting.length) { const list = el.createEl('ul', { cls: 'hexcrawl-faults', attr: { role: 'alert' } }); for (const text of [...this.faults, ...waiting]) list.createEl('li', { text }); }
    new Setting(el).addButton(b => b.setButtonText('Cancel').onClick(() => this.close()));
  }
  /** Nothing is saved before this is agreed to. */
  private ask(el: HTMLElement, { text, bytes }: { text: string; bytes: number }) {
    const { town, places } = this; el.createEl('p', { text: `The files are fine. Adding ${town.name} makes your vault ${spaceOf(bytes)} bigger.` });
    const list = el.createEl('ul'); list.createEl('li', { text: `It is kept in ${places.folder}, and the two files you chose are not needed any more.` }); list.createEl('li', { text: `You can remove it in the plugin's settings, under “${LISTED}”. Deleting its world or uninstalling the plugin removes it too.` });
    const foot = new Setting(el); foot.addButton(b => b.setButtonText('Cancel').onClick(() => this.close()));
    foot.addButton(b => b.setButtonText(`Add ${spaceOf(bytes)}`).setCta().onClick(() => { b.setDisabled(true); places.keep(town, this.maker, text, bytes).then(() => { this.added = true; this.close(); }, (e: Error) => { console.error(e); this.ready = null; this.files = {}; this.faults = [`It could not be saved: ${e.message}`]; this.draw(); }); }));
  }

  /** Takes in what was chosen. One file of the two waits for the other. */
  private async take(chosen: File[]) {
    this.faults = []; const { files, town } = this;
    for (const k of ['json', 'svg'] as const) { const of = chosen.filter(f => f.name.toLowerCase().endsWith(`.${k}`)); if (of.length > 1) this.faults.push(`These are ${of.length} .${k} files. Choose only the one of ${town.name}.`); else if (of.length) files[k] = of[0]; }
    for (const f of chosen) if (!/\.(json|svg)$/i.test(f.name)) this.faults.push(`${f.name}: only .json and .svg files can be read.`);
    if (files.json && files.svg && !this.faults.length) {
      this.busy = true; this.draw();
      try { const text = await settled({ maker: this.maker, json: await files.json.text(), svg: await files.svg.text(), name: town.name, link: town.link }); this.ready = { text, bytes: new Blob([text]).size }; } catch (e) { this.faults = [(e as Error).message]; this.files = {}; }
      this.busy = false;
    }
    this.draw();
  }
}
