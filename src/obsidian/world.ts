// The world of a vault: the maps its GM drew in Watabou's Perilous Shores, where each lies, and what all of it is called. And the window in which it is put together.
import { ButtonComponent, Modal, Setting } from 'obsidian';
import type { App } from 'obsidian';
import { DRAW, readMap } from '../generator/extract';
import { endingOf, latticeOf } from '../generator/hex';
import { sheetsOf, type Chart } from '../generator/chart';
import type { DrawnMap, MapSheet } from '../generator/types';
import { freeSeat, inOrder, same, seat, seatsOf, square } from './seats';

/** name: empty while it is called after its first map. maps: the first is where a journey begins. chart: the world was generated, and has no drawn maps. */
export interface World { name: string; maps: DrawnMap[]; chart?: Chart }

/** What the world of drawn maps goes by among the generated ones. */
export const DRAWN = 'drawn';
export const nameOf = (w: World) => w.chart?.name || w.name || w.maps[0]?.name || 'Hexcrawl';
/** What says of a world how its hexes stand. */
export const firstOf = (w: World) => w.chart ?? w.maps[0];
/** What a generated world or a map goes by. The same seed in another size, or with the other hexes, is another world. */
export const idOf = (of: Chart | DrawnMap) => String(of.seed ?? '') + endingOf(of);
/** Which world a journey belongs to: that of its first map. */
export const markOf = (w: World) => { const of = firstOf(w); return of ? idOf(of) : ''; };
/** The land it is made of. */
export const landOf = (w: World): MapSheet[] => w.chart ? sheetsOf(w.chart) : w.maps;

/** Two files are of one map when they have one name, but for the ending and the number a browser adds to a second download. */
const stem = (file: string) => file.toLowerCase().replace(/\.(json|svg)$/, '').replace(/[\s_-]*\(\d+\)$/, '');
interface Half { name: string; text: string }

export class WorldModal extends Modal {
  private maps: DrawnMap[]; private name: string; private had: boolean;
  private halves = { json: new Map<string, Half>(), svg: new Map<string, Half>() }; private faults: string[] = []; private reading = false;
  constructor(app: App, world: World, private done: (w: World) => unknown) { super(app); this.maps = world.maps.map(m => ({ ...m })); this.name = world.name; this.had = !!world.maps.length; }

  onOpen() { this.modalEl.addClass('hexcrawl-world'); this.setTitle(this.had ? 'Your world and its maps' : 'Make your world'); this.draw(); }
  onClose() { this.contentEl.empty(); }

  private draw() {
    const el = this.contentEl, { maps } = this, L = latticeOf(maps[0]), SEATS = seatsOf(L); el.empty();
    el.createEl('p', { text: 'The land is made from maps that you draw in Perilous Shores, by Watabou. One is enough to begin with. With two or three, wild land grows between them and joins them into a continent.' });
    const steps = el.createEl('ol'); const first = steps.createEl('li'), link = (text: string, tops: 'pointy' | 'flat') => first.createEl('a', { text, href: DRAW[tops] });
    if (maps.length) { link('Open Perilous Shores at the right size', L.tops); first.appendText(`, with hexes that have a ${L.tops} top, as in your world`); } else { first.appendText('Open Perilous Shores at the right size, with hexes that have '); link('a pointy top', 'pointy'); first.appendText(' or '); link('a flat top', 'flat'); first.appendText('. All maps of one world need the same'); }
    first.appendText('. Right-click the map and choose “New region” until there is one you like. Keep the default style.');
    steps.createEl('li', { text: 'Right-click it again and choose “Save”, which gives a .json file, and then “Export as”, “SVG”. The land is read from the two together.' }); steps.createEl('li', { text: 'Add the files of all your maps here. You can choose them all at once.' });

    const pick = el.createEl('input', { type: 'file', attr: { multiple: '', accept: '.json,.svg', 'aria-label': 'Map files' } }); pick.hide(); pick.onchange = () => { if (pick.files?.length) void this.take([...pick.files]); };
    const add = new ButtonComponent(el.createDiv({ cls: 'hexcrawl-add' })).setButtonText(this.reading ? 'Reading the files…' : 'Add map files').setDisabled(this.reading).onClick(() => pick.click()); if (!maps.length) add.setCta();
    const waiting = [...this.halves.json.values()].map(h => `${h.name}: its .svg file is still missing.`).concat([...this.halves.svg.values()].map(h => `${h.name}: its .json file is still missing.`));
    if (this.faults.length || waiting.length) { const list = el.createEl('ul', { cls: 'hexcrawl-faults', attr: { role: 'alert' } }); for (const t of [...this.faults, ...waiting]) list.createEl('li', { text: t }); }

    if (maps.length) {
      new Setting(el).setName('Name of the world').setDesc('Shown while the map loads, on its tab and on its Atlas scenes.').addText(t => t.setPlaceholder(maps[0].name).setValue(this.name).onChange(v => { this.name = v.trim(); }));
      const board = el.createDiv({ cls: 'hexcrawl-board', attr: { 'aria-hidden': 'true' } });
      for (const s of SEATS) { const m = maps.find(m => same(seat(m), s)), cell = board.createDiv({ cls: m ? m === maps[0] ? 'is-map is-first' : 'is-map' : '' }); cell.createSpan({ text: square(L, s) }); if (m) cell.createEl('b', { text: m.name }); }
      el.createEl('p', { cls: 'setting-item-description', text: `The continent, with north at the top. Each square is one map, ${L.flat ? '26 by 22' : '22 by 26'} hexes. Squares without one become wild land.` });
      maps.forEach((m, i) => {
        const row = new Setting(el).setName(i ? `Map ${i + 1}` : 'First map').setDesc(i ? '' : 'Journeys begin here.');
        row.addText(t => { t.setValue(m.name).onChange(v => { if (v.trim()) m.name = v.trim(); }); t.inputEl.ariaLabel = 'Name of the map'; t.inputEl.onblur = () => { const b = board.children[SEATS.findIndex(s => same(s, seat(m)))].querySelector('b'); if (b) b.setText(m.name); t.setValue(m.name); }; });
        row.addDropdown(d => { for (const s of SEATS) d.addOption(square(L, s), square(L, s)); d.selectEl.ariaLabel = `Square of ${m.name}`; d.setValue(square(L, seat(m))).onChange(v => { const to = SEATS.find(s => square(L, s) === v), other = maps.find(o => o !== m && same(seat(o), to)); if (other) other.at = seat(m); m.at = to; this.draw(); }); });
        if (i) row.addExtraButton(b => b.setIcon('flag').setTooltip('Begin journeys here').onClick(() => { this.maps = [m, ...maps.filter(o => o !== m)]; this.draw(); }));
        row.addExtraButton(b => b.setIcon('trash-2').setTooltip('Remove this map').onClick(() => { this.maps = maps.filter(o => o !== m); this.draw(); }));
      });
      if (this.had) el.createEl('p', { cls: 'hexcrawl-care', text: 'A map that is added, moved or removed changes the land around it, also where parties have already been. Each first map has journeys of its own. With another one, every party begins a new journey, and the old ones wait for their map to come back. Names can be changed at any time.' });
    }
    const foot = new Setting(el); foot.addButton(b => b.setButtonText('Cancel').onClick(() => this.close()));
    foot.addButton(b => { b.setButtonText(this.had ? 'Save' : 'Make the world').setDisabled(!maps.length || this.reading).onClick(() => { this.close(); void this.done({ name: this.name, maps: inOrder(this.maps) }); }); if (maps.length) b.setCta(); });
  }

  /** Puts the files together in pairs and reads each. Half a pair waits for the other. */
  private async take(files: File[]) {
    this.faults = []; this.reading = true; this.draw(); const { json, svg } = this.halves;
    for (const f of files) { const kind = /\.json$/i.test(f.name) ? json : /\.svg$/i.test(f.name) ? svg : null; if (kind) kind.set(stem(f.name), { name: f.name, text: await f.text() }); else this.faults.push(`${f.name}: only .json and .svg files can be read.`); }
    const pairs = [...json.keys()].filter(k => svg.has(k)).map(k => [k, k]), a = [...json.keys()].filter(k => !svg.has(k)), b = [...svg.keys()].filter(k => !json.has(k)); if (a.length === 1 && b.length === 1) pairs.push([a[0], b[0]]); // one of each left over: they belong together, whatever they are called
    for (const [i, k] of pairs) {
      const one = json.get(i), two = svg.get(k); json.delete(i); svg.delete(k);
      try {
        const m = readMap(one.text, two.text), L = latticeOf(m), own = latticeOf(this.maps[0]), at = freeSeat(L, this.maps); if (this.maps.length && L !== own) throw Error(`The hexes of this map have a ${L.tops} top, and those of your world a ${own.tops} one. All maps of one world need the same.`); if (this.maps.some(o => o.seed === m.seed && o.origin === m.origin)) throw Error('This map is already there.'); if (!at) throw Error('All sixteen squares are taken.');
        m.at = at; this.maps.push(m);
      } catch (e) { console.error(e); this.faults.push(`${one.name}: ${(e as Error).message}`); }
    }
    this.reading = false; this.draw();
  }
}
