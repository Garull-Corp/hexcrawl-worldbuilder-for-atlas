// The plugin's page in Obsidian's settings: the game system, the world, the size of its hexes and the rules it is travelled by.
import { AbstractInputSuggest, Notice, PluginSettingTab, Setting, normalizePath, requireApiVersion } from 'obsidian';
import type { DropdownComponent, SettingDefinitionRender } from 'obsidian';
import { dropTrip, keepTrip, toldOf, trips } from '../generator/book';
import type { Trip } from '../generator/book';
import { ART_STYLES, artInfo, artOf } from '../map/art';
import { BOUNDS, GAITS, LANDS, LINES, LONGEST, MOST, PACES, PER, SKIES, SPEED, SYSTEMS, THROUGH, UNIT, WHERE, WORDS, distance, many, mid, milesAt, one, overland, rightWord, systemOf } from '../map/rules';
import type { LandKind, Means, Rules, System, Unit, Where } from '../map/rules';
import { GROUNDS, REACH } from '../party/encounters';
import type { Ground } from '../party/encounters';
import { LISTED, spaceOf } from './added';
import type { Offer, VaultEncounters } from './encounters';
import { HEXES } from './hexes';
import { LOGS } from './logs';
import { FOLDER, folderOf } from './notes';
import type HexcrawlPlugin from './plugin';
import { DRAWN, idOf, nameOf } from './world';

type Numbers = keyof typeof BOUNDS;
type Switches = 'terrain' | 'storms' | 'lines' | 'effects' | 'paceEffects' | 'weatherSlows';
const SHARES = ['slower', 'faster']; // the numbers that are shown in hundredths
/** A number in a field. per: how many of what is shown make one of what is kept. */
interface Figure { name: string; unit: string; per: number; reach: readonly [number, number]; get: () => number; set: (v: number) => void }
const PACE: Record<string, string> = { 2: 'Fast', 1: 'Normal', 0: 'Slow', half: 'Half speed' };

/** Offers the vault's tables and Atlas's folders of encounters while a link is typed. */
class TableSuggest extends AbstractInputSuggest<Offer> {
  constructor(private field: HTMLInputElement, private all: () => Offer[], private take: () => void, tables: VaultEncounters) { super(tables.app, field); this.limit = 30; }
  protected getSuggestions(typed: string) {
    const want = typed.toLowerCase().split(/[\s[\]#^/]+/).filter(Boolean); if (!want.length) return []; const at = (o: Offer) => o.name.toLowerCase().indexOf(want[0]);
    return this.all().filter(o => { const t = `${o.name} ${o.about}`.toLowerCase(); return want.every(w => t.includes(w)); }).sort((a, b) => (at(a) < 0 ? 99 : at(a)) - (at(b) < 0 ? 99 : at(b)) || a.name.length - b.name.length);
  }
  renderSuggestion(o: Offer, el: HTMLElement) { el.createDiv({ text: o.name }); el.createEl('small', { text: o.about, cls: 'hexcrawl-care' }); }
  selectSuggestion(o: Offer) { this.field.value = o.link; this.close(); this.take(); }
}

/** Obsidian 1.13 draws the page from its definitions, and finds in its search what is among them. Before that it calls display(), which draws the same ones. So every row is a name, what it does, and what puts its field in. */
type Row = SettingDefinitionRender & { render: (row: Setting) => void };
interface Group { type: 'group'; heading?: string; items: Row[] }
const row = (name: string, desc: string, render: (row: Setting) => void): Row => ({ name, desc, render: s => { render(s); } }); // it hands nothing back: Obsidian would call that to clean up

export class HexcrawlSettings extends PluginSettingTab {
  private changed = false; private system: DropdownComponent | null = null; private open = new Set<string>();
  /** Takes in the folders that were typed. */
  private typed: (() => void)[] = []; private leave = () => { const all = this.typed; this.typed = []; all.forEach(f => f()); };
  /** Tells again what each means of travel comes to at the other paces. */
  private reckon = () => {};
  constructor(private plugin: HexcrawlPlugin) { super(plugin.app, plugin); }

  /** A map on screen begins again only when the GM is done here. */
  hide() { this.leave(); if (this.changed) { this.changed = false; this.plugin.settled(); } super.hide(); }

  private touched() { this.changed = true; this.plugin.save(); this.system?.setValue(systemOf(this.plugin.rules)); this.reckon(); }
  private set<K extends keyof Rules>(k: K, v: Rules[K]) { this.plugin.rules[k] = v; this.touched(); }
  /** Another game system. The GM's own rules are put aside, and Custom brings them back. */
  private pick(to: System | 'custom') {
    const { plugin } = this, { rules } = plugin, now = systemOf(rules); if (to === now) return;
    if (to === 'custom') { if (plugin.custom) Object.assign(rules, structuredClone(plugin.custom)); else new Notice('Change anything about the rules below, and they become Custom.'); }
    else { if (now === 'custom') plugin.custom = structuredClone(rules); Object.assign(rules, structuredClone(SYSTEMS[to].rules)); }
    this.touched(); this.refresh();
  }

  /** A field for a number. It is taken as it is typed, once it can be, and put back when it cannot. */
  private figure(el: HTMLInputElement, { name, unit, per, reach: [least, most], get, set }: Figure) {
    const shown = (v: number) => String(+(v * per).toFixed(2)), value = () => el.valueAsNumber / per, right = () => value() >= least && value() <= most; el.type = 'number'; el.step = 'any'; el.ariaLabel = `${name}, ${unit}`; el.addClass('hexcrawl-number');
    el.value = shown(get()); el.oninput = () => { if (right()) set(value()); };
    el.onblur = () => { if (right()) return; new Notice(`${name}: a number from ${shown(least)} to ${shown(most)}.`); el.value = shown(get()); };
    el.insertAdjacentElement('afterend', createSpan({ text: unit, cls: 'hexcrawl-unit' }));
  }
  private number(name: string, k: Numbers, desc: string, unit: string) {
    const { rules, unit: u } = this.plugin, far = k === 'hex', per = far ? PER[u] : SHARES.includes(k) ? 100 : 1;
    return row(name, desc, s => { s.addText(t => this.figure(t.inputEl, { name, unit: far ? UNIT[u] : unit, per, reach: BOUNDS[k], get: () => rules[k], set: v => this.set(k, v) })); });
  }
  private toggle(name: string, k: Switches, desc: string) { return row(name, desc, s => { s.addToggle(t => t.setValue(this.plugin.rules[k]).onChange(v => { this.set(k, v); this.refresh(); })); }); }
  /** A word that sentences are made with. */
  private word(name: string, k: typeof WORDS[number], desc: string) {
    return row(name, desc, s => { s.addText(t => {
      const el = t.setValue(this.plugin.rules[k]).inputEl; el.maxLength = LONGEST.word; el.oninput = () => { if (rightWord(el.value)) this.set(k, el.value.trim()); };
      el.onblur = () => { if (!rightWord(el.value)) { new Notice(`${name}: this cannot be empty.`); el.value = this.plugin.rules[k]; } };
    }); });
  }
  private text(name: string, k: 'creature' | 'about', desc: string) { return row(name, desc, s => { s.addText(t => { const el = t.setValue(this.plugin.rules[k]).inputEl; el.maxLength = LONGEST.text; el.addClass('hexcrawl-wide'); el.oninput = () => this.set(k, el.value.trim()); }); }); }
  /** A folder, taken in when the GM is done typing. Only what was typed: it may have been renamed in Obsidian meanwhile. */
  private place(name: string, desc: string, usual: string, get: () => string, set: (to: string) => void) {
    return row(name, desc, s => { s.addText(t => {
      const { inputEl } = t.setPlaceholder(usual).setValue(get()); let was = get(); const take = () => {
        if (inputEl.value === was) return; const is = folderOf(inputEl.value), to = normalizePath(is);
        if (!is || /[:*?"<>|]/.test(to)) new Notice(`${name}: write the name of a folder in this vault.`); else if (to !== get()) set(to); t.setValue(was = get());
      }; this.typed.push(take); inputEl.onblur = take;
    }); });
  }
  /** A part of the page that opens, and stays open while the page is drawn anew. */
  private fold({ settingEl }: Setting, title: string) { settingEl.empty(); settingEl.addClass('hexcrawl-table'); const el = settingEl.createEl('details', { cls: 'hexcrawl-fold' }); el.open = this.open.has(title); el.ontoggle = () => { if (el.open) this.open.add(title); else this.open.delete(title); }; el.createEl('summary', { text: title }); return el; }

  /** The means of travel, one under the other, each with what it comes to at Slow and Fast. */
  private means(s: Setting) {
    s.settingEl.querySelector('.hexcrawl-means')?.remove(); // Obsidian draws a row anew in the same element
    const { rules, unit } = this.plugin, { means } = rules, table = s.settingEl.createDiv({ cls: 'hexcrawl-means' }), told: (() => void)[] = []; s.settingEl.addClass('hexcrawl-table');
    const line = (m: Means) => {
      const box = table.createDiv({ cls: 'hexcrawl-by' }), name = (box.role = 'group', box.ariaLabel = m.name, box.createEl('input', { type: 'text', value: m.name })), part = (cls = '') => box.createDiv({ cls: `hexcrawl-bit ${cls}` });
      name.ariaLabel = 'Name of a means of travel'; name.maxLength = LONGEST.word; name.oninput = () => { if (rightWord(name.value)) { m.name = name.value.trim(); this.touched(); } }; name.onblur = () => { if (!rightWord(name.value)) { new Notice('A means of travel needs a name.'); name.value = m.name; } };
      const speed = part(); this.figure(speed.createEl('input'), { name: 'Distance', unit: `${UNIT[unit]} in`, per: PER[unit], reach: SPEED.miles, get: () => m.miles, set: v => { m.miles = v; this.touched(); } });
      this.figure(speed.createEl('input'), { name: 'Time', unit: 'hours', per: 1, reach: SPEED.hours, get: () => m.hours, set: v => { m.hours = v; this.touched(); } });
      const where = part().createEl('select', { cls: 'dropdown' }); where.ariaLabel = 'Goes over'; for (const [value, text] of Object.entries(WHERE)) where.createEl('option', { value, text }); where.value = m.where; where.onchange = () => { m.where = where.value as Where; this.touched(); };
      const tick = (text: string, k: 'paces' | 'tires') => { const label = part().createEl('label'), box = label.createEl('input', { type: 'checkbox' }); label.appendText(text); box.checked = m[k]; box.onchange = () => { m[k] = box.checked; this.touched(); }; };
      tick('Slow and Fast', 'paces'); tick('Tires the party', 'tires');
      const off = part('is-last').createEl('button', { text: 'Remove' }); off.ariaLabel = `Remove ${m.name}`; off.disabled = means.length < 2; off.onclick = () => { means.splice(means.indexOf(m), 1); this.touched(); this.refresh(); };
      const note = box.createDiv({ cls: 'hexcrawl-worked' }), at = (pace: number) => distance(unit, milesAt(rules, m, pace));
      told.push(() => note.setText(m.paces ? `In the same time: Slow ${at(0)}, Fast ${at(2)}.` : 'One speed.' + (overland(m) ? ' Terrain and roads still change it.' : '')));
    };
    means.forEach(line); this.reckon = () => told.forEach(f => f()); this.reckon();
    const more = table.createEl('button', { text: 'Add a means of travel' }); more.disabled = means.length >= MOST;
    more.onclick = () => { let id = ''; do id = Math.random().toString(36).slice(2, 10); while (!id || means.some(m => m.id === id)); means.push({ id, name: 'New means of travel', miles: 24, hours: 8, where: 'land', paces: true, tires: true }); this.touched(); this.refresh(); };
  }
  private lands(s: Setting) {
    const { lands, lines } = this.plugin.rules, table = this.fold(s, 'Terrain table').createDiv({ cls: 'hexcrawl-lands' }); table.toggleClass('is-short', !lines); const heads = Object.entries(lines ? LINES : {}) as [keyof typeof LINES, string][];
    for (const text of ['Terrain', 'Best pace', ...heads.map(h => h[1])]) table.createEl('b', { text });
    for (const [k, name] of Object.entries(LANDS) as [LandKind, string][]) {
      const land = lands[k]; table.createSpan({ text: name });
      if (k === 'water') table.createSpan({ text: 'By water or air', cls: 'hexcrawl-none' }); else if (k === 'lava') table.createSpan({ text: 'Only by air', cls: 'hexcrawl-none' });
      else { const el = table.createEl('select', { cls: 'dropdown' }); el.ariaLabel = `${name}, best pace`; for (const p of PACES) el.createEl('option', { value: String(p), text: PACE[p] }); el.value = String(land.pace); el.onchange = () => { land.pace = PACES.find(p => String(p) === el.value); this.touched(); }; }
      for (const [line, head] of heads) { const el = table.createEl('input', { type: 'text', value: land[line] }); el.ariaLabel = `${name}, ${head}`; el.maxLength = LONGEST.text; el.oninput = () => { land[line] = el.value.trim(); this.touched(); }; }
    }
  }
  private skies(s: Setting) {
    const { skies } = this.plugin.rules, table = this.fold(s, 'Weather texts').createDiv({ cls: 'hexcrawl-skies' });
    for (const k of SKIES) { table.createSpan({ text: k }); const el = table.createEl('textarea', { text: skies[k] }); el.rows = 2; el.ariaLabel = `What it does: ${k}`; el.maxLength = LONGEST.text; el.oninput = () => { skies[k] = el.value.trim(); this.touched(); }; }
  }
  /** How fast the party is in each kind of weather. */
  private slowed(s: Setting) {
    const { weatherSpeed } = this.plugin.rules, table = this.fold(s, 'Speed in weather').createDiv({ cls: 'hexcrawl-skies' });
    for (const k of SKIES) { table.createSpan({ text: k }); this.figure(table.createDiv().createEl('input'), { name: `Speed in ${k}`, unit: '%', per: 100, reach: THROUGH, get: () => weatherSpeed[k], set: v => { weatherSpeed[k] = v; this.touched(); } }); }
  }
  private gaits(s: Setting) {
    const { paceTexts } = this.plugin.rules, table = this.fold(s, 'Pace texts').createDiv({ cls: 'hexcrawl-skies' });
    GAITS.forEach((k, p) => { table.createSpan({ text: PACE[p] }); const el = table.createEl('textarea', { text: paceTexts[k] }); el.rows = 2; el.ariaLabel = `What it does: ${PACE[p]}`; el.maxLength = LONGEST.text; el.oninput = () => { paceTexts[k] = el.value.trim(); this.touched(); }; });
  }
  /** When the party meets something, and the tables for it. */
  private encounters(): Row[] {
    const { plugin } = this, { checks } = plugin.encounters, touched = () => { this.changed = true; plugin.save(); };
    const number = (name: string, k: keyof typeof REACH, desc: string, unit: string) => row(name, desc, s => { s.addText(t => {
      const { inputEl } = t.setValue(String(checks[k])), [least, most] = REACH[k], right = () => inputEl.valueAsNumber >= least && inputEl.valueAsNumber <= most; inputEl.type = 'number'; inputEl.step = 'any'; inputEl.value = String(checks[k]); inputEl.ariaLabel = `${name}, ${unit}`; inputEl.addClass('hexcrawl-number');
      inputEl.oninput = () => { if (right()) { checks[k] = inputEl.valueAsNumber; touched(); } }; inputEl.onblur = () => { if (!right()) { new Notice(`${name}: a number from ${least} to ${most}.`); inputEl.value = String(checks[k]); } }; inputEl.insertAdjacentElement('afterend', createSpan({ text: unit, cls: 'hexcrawl-unit' }));
    }); });
    const all = [row('Random encounters', 'While the party travels or rests, the map rolls whether it meets something. It then stops, and a card shows what a table of yours says. Only you see it. In free travel nothing is met.', s => { s.addToggle(t => t.setValue(checks.on).onChange(v => { checks.on = v; touched(); this.refresh(); })); })];
    if (!checks.on) return all;
    all.push(row('A check', checks.by === 'watch' ? 'By the party\'s clock, on the road, at sea and in camp alike.' : 'On the way into each hex, however long it takes, and once in each long rest.', s => { s.addDropdown(d => d.addOption('watch', 'Every few hours').addOption('hex', 'For each hex').setValue(checks.by).onChange(v => { checks.by = v as typeof checks.by; touched(); this.refresh(); })); }));
    if (checks.by === 'watch') all.push(number('Hours between checks', 'every', 'They fall at the same hours each day: with 4, at 0:00, 4:00, 8:00 and so on.', 'hours'));
    all.push(number('Chance', 'chance', 'Of each check. 15 is 18 or more on a d20.', 'in 100'), row('Names in Atlas folders', 'Where a folder of Atlas encounters is linked, only those with these words in their name, such as “APL 5”. Left empty, all of them.', s => { s.addText(t => t.setValue(checks.names).onChange(v => { checks.names = v.trim(); touched(); })); }),
    row('Encounter tables', '', s => this.meets(s, touched))); return all;
  }
  private meets(s: Setting, touched: () => void) {
    const { plugin } = this, { checks } = plugin.encounters, table = this.fold(s, 'Encounter tables'), grid = table.createDiv({ cls: 'hexcrawl-meets' }); table.createEl('p', { cls: 'hexcrawl-care', text: 'Type a word to find a table in your notes or a folder of Atlas encounters. Where nothing is linked for the night, the one for the day counts, and where a terrain has none, the one for any terrain.' }); table.insertBefore(table.lastChild, grid);
    for (const text of ['', 'By day', 'By night']) grid.createEl('b', { text }); let all: Offer[] | null = null; const offers = () => all ??= plugin.encounters.offers();
    for (const [k, name] of Object.entries(GROUNDS) as [Ground, string][]) {
      grid.createSpan({ text: name });
      for (const when of ['day', 'night'] as const) {
        const field = grid.createEl('input', { type: 'text', value: checks.tables[k][when] }); field.ariaLabel = `${name}, by ${when}`; field.title = field.value; field.spellcheck = false; let was = field.value;
        const end = () => { field.scrollLeft = field.scrollWidth; }; table.addEventListener('toggle', end); field.addEventListener('blur', end); // links begin alike, and differ at the end
        const take = async () => {
          const typed = field.value; if (typed === was) return; was = typed;
          try { const link = await plugin.encounters.settle(typed); if (field.value !== typed) return; field.removeClass('is-wrong'); checks.tables[k][when] = field.value = field.title = was = link; touched(); }
          catch (e) { const { message } = e as Error; field.addClass('is-wrong'); field.title = message; new Notice(`${name}, by ${when}: ${message}`); }
        };
        field.onchange = () => void take(); new TableSuggest(field, offers, () => void take(), plugin.encounters);
      }
    }
  }

  /** The journeys whose finished land is on this device, and those it is not kept for. */
  private stored(s: Setting) {
    s.settingEl.querySelector('.hexcrawl-stored')?.remove(); const table = s.settingEl.createDiv({ cls: 'hexcrawl-stored' }); s.settingEl.addClass('hexcrawl-table');
    const again = (f: Promise<void>): void => { void f.catch((e: Error) => { new Notice(`The kept land could not be changed: ${e.message}`); }).then(draw); }, draw = async (): Promise<void> => {
      const all = await trips().catch((): Trip[] => []); table.empty(); if (!all.length) table.createDiv({ text: 'None yet. The 3D map asks when it opens.', cls: 'hexcrawl-care' });
      for (const t of all) {
        const line = table.createDiv({ cls: 'hexcrawl-by' }), about = line.createDiv({ cls: 'hexcrawl-whose' }); about.createDiv({ text: t.name }); about.createDiv({ text: toldOf(t), cls: 'hexcrawl-care' });
        const b = line.createEl('button', { text: t.keep ? 'Remove' : 'Keep' }); b.ariaLabel = `${b.textContent} the land of ${t.name}`; b.onclick = () => again(t.keep ? dropTrip(t.id) : keepTrip(t.id));
      }
      if (all.filter(t => t.order.length).length > 1) table.createEl('button', { text: 'Remove all' }).onclick = () => again(dropTrip());
    }; void draw();
  }

  /** The places that were added to open in 3D. */
  private added(s: Setting) {
    s.settingEl.querySelector('.hexcrawl-stored')?.remove(); const table = s.settingEl.createDiv({ cls: 'hexcrawl-stored' }), { places } = this.plugin; s.settingEl.addClass('hexcrawl-table');
    const drop = (...ids: string[]) => { this.changed = true; void places.remove(...ids).catch((e: Error) => { new Notice(`It could not be removed: ${e.message}`); }).then(draw); }, draw = () => {
      const all = places.list(), { worlds } = this.plugin; table.empty(); if (!all.length) table.createDiv({ text: 'None yet. In the 3D map, choose a village, town or city and press “Add 3D map”.', cls: 'hexcrawl-care' });
      for (const p of all) {
        const line = table.createDiv({ cls: 'hexcrawl-by' }), about = line.createDiv({ cls: 'hexcrawl-whose' }); about.createDiv({ text: p.name }); about.createDiv({ text: [worlds.find(w => w.id === p.world)?.name, spaceOf(p.bytes)].filter(Boolean).join(', '), cls: 'hexcrawl-care' });
        const b = line.createEl('button', { text: 'Remove' }); b.ariaLabel = `Remove the 3D map of ${p.name}`; b.onclick = () => drop(p.id);
      }
      if (all.length > 1) table.createEl('button', { text: `Remove all, ${spaceOf(all.reduce((n, p) => n + p.bytes, 0))}` }).onclick = () => drop(...all.map(p => p.id));
    }; draw();
  }

  /** Obsidian before 1.13 only. */
  display() { this.draw(); }
  private draw() {
    this.containerEl.empty(); for (const { heading, items } of this.getSettingDefinitions()) { if (heading) new Setting(this.containerEl).setName(heading).setHeading(); for (const { name, desc, render, visible } of items) if (typeof visible !== 'function' || visible()) render(new Setting(this.containerEl).setName(name).setDesc(desc)); }
  }
  /** The rows themselves have changed. */
  private refresh() { this.leave(); if (requireApiVersion('1.13.0')) this.update(); else this.draw(); }

  getSettingDefinitions(): Group[] {
    const { plugin } = this, { rules, world, drawn } = plugin, page: Group[] = [], part = (heading?: string) => { const items: Row[] = []; page.push({ type: 'group', heading, items }); return items; }; let all = part();
    all.push(row('Game system', 'Fills in all the rules below, the size of a hex included. Change one of them, and it becomes Custom. Your own rules are kept while you try another system.',
      s => { s.addDropdown(d => { for (const [k, s] of Object.entries(SYSTEMS)) d.addOption(k, s.name); this.system = d.addOption('custom', 'Custom').setValue(systemOf(rules)).onChange(v => this.pick(v as System | 'custom')); }); }));
    all.push(row('World', 'Each has journeys of its own, and a generated one its own Atlas scene. Opening that scene goes over to its world too.', s => {
      const { worlds } = plugin; if (!worlds.length) s.setDesc('None yet. Generate one, or add maps of your own.'); // looked up only when it is shown: Obsidian asks for the rows as it starts
      if (worlds.length > 1) s.addDropdown(d => { for (const w of worlds) d.addOption(w.id, w.name); d.selectEl.ariaLabel = 'World'; d.setValue(world.chart ? idOf(world.chart) : DRAWN).onChange(v => { plugin.choose(v); this.refresh(); }); }); else if (worlds.length) s.controlEl.createSpan({ text: nameOf(world) });
      s.addButton(b => { b.setButtonText('Generate a world').onClick(() => { (this.app as unknown as { setting: { close(): void } }).setting.close(); void plugin.make(); }); if (!worlds.length) b.setCta(); });
    }));
    all.push(row('Name of the world', 'Shown while the map loads, on its tab and on new Atlas scenes.' + (world.chart ? '' : ' Left empty, it is the name of the first map.'),
      s => { s.addText(t => t.setPlaceholder(world.maps[0]?.name ?? '').setValue(world.chart?.name ?? world.name).onChange(v => { if (!world.chart) world.name = v.trim(); else if (v.trim()) world.chart.name = v.trim(); this.changed = true; plugin.keepWorld(); })); }));
    all.push(row('Play in', 'For the world above. Its land and journey stay as they are.', s => {
      const { world, plain, atlas } = plugin; if (!world.chart) { s.setDesc('A world of your own maps always has its 3D map.'); return; } // looked up only when it is shown, as above
      s.setDesc(plain ? '2D only: an Atlas scene, and no 3D map is ever loaded. In 2D hex cards and the party window are missing.' : `${atlas.ready ? 'An Atlas scene in 2D, with a 3D map you can lay over it.' : 'Without Atlas VTT the world opens in 3D, in a tab. “2D only” needs Atlas VTT 0.25 or newer, turned on.'} The land and the journey stay as they are, whichever you choose.`);
      s.addDropdown(d => { d.addOption('both', '2D and 3D').addOption('plain', '2D only').setValue(plain ? 'plain' : 'both').onChange(v => { plugin.plain = v === 'plain'; this.refresh(); }); d.selectEl.ariaLabel = 'Play in'; d.selectEl.options[1].disabled = !plain && !atlas.ready; });
    }));
    all.push(row('Art style', 'How the world above is drawn in 2D and 3D. Changing it leaves the land, kept sheets and journeys as they are.', s => {
      s.setDesc(`${artInfo(plugin.art).note} Changing it leaves the land, kept sheets and journeys as they are.`);
      s.addDropdown(d => { for (const a of ART_STYLES) d.addOption(a.id, a.name); d.selectEl.ariaLabel = 'Art style'; d.setValue(plugin.art).onChange(v => { plugin.art = artOf(v); this.changed = true; this.refresh(); }); });
    }));
    all.push(row('Maps of your own', drawn.maps.length ? drawn.maps.map(m => m.name).join(', ') : 'None. Instead of a generated world, the land can be made from maps you draw in Watabou\'s Perilous Shores.',
      s => { s.addButton(b => { b.setButtonText(drawn.maps.length ? 'Change' : 'Add your maps').onClick(() => plugin.build(() => this.refresh())); }); }));
    all.push(row('Distances', 'Only how they are shown. Going over to the other changes no journey and no travel time.',
      s => { s.addDropdown(d => d.addOption('mi', 'Miles and feet').addOption('km', 'Kilometres and metres').setValue(plugin.unit).onChange(v => { plugin.unit = v as Unit; this.changed = true; this.refresh(); })); }));
    all.push(this.number('Size of a hex', 'hex', 'From one hex to the next. Distances and travel times follow from it. Atlas scenes made earlier keep the size they were made with.', ''));

    all = part('Travel');
    all.push(row('Way of travelling', rules.free ? 'The party goes straight to any charted hex, over land, water and mountains alike. No time goes by and nobody tires. Rests and waiting still move the clock.' : 'Distance, pace, terrain and roads decide how long a journey takes.',
      s => { s.addDropdown(d => d.addOption('rules', 'By the rules').addOption('free', 'Free travel').setValue(rules.free ? 'free' : 'rules').onChange(v => { this.set('free', v === 'free'); this.refresh(); })); }));
    if (!rules.free) {
      all.push(row('Means of travel', 'What the party can choose from on the map. For each, how far it goes in how many hours at Normal pace, and over what. Without “Slow and Fast” it has one speed. Without “Tires the party” it carries the party, and costs no stamina.', s => this.means(s)));
      all.push(this.number('Slow pace', 'slower', 'Of the Normal speed, whatever the party travels by.', '%')); all.push(this.number('Fast pace', 'faster', 'Of the Normal speed, whatever the party travels by.', '%'));
      all.push(this.toggle('Rules in the travel menu', 'paceEffects', 'What each pace does besides the speed. The map only tells it, and rolls nothing.')); if (rules.paceEffects) all.push(row('Pace texts', '', s => this.gaits(s)));
      all.push(this.toggle('Storms stop the party', 'storms', 'A journey stops when a storm reaches the party, so that you can ask what they do.'));
    }

    all = part('Terrain');
    if (!rules.free) {
      all.push(this.toggle('Terrain slows the party', 'terrain', 'Each terrain has a best pace, or halves the speed at any pace. Where Fast is the best over arctic land, it takes skis or similar, which you switch on in the GM panel.'));
      all.push(row('Roads', { fast: 'On a road the party goes at Fast pace, whatever is chosen, and at Normal pace where the terrain allows no more than Slow.', clear: 'On a road the terrain does not slow the party. It goes at the pace that is chosen.', none: 'A road is no help.' }[rules.roads],
      s => { s.addDropdown(d => d.addOption('fast', 'Faster').addOption('clear', 'As open ground').addOption('none', 'No help').setValue(rules.roads).onChange(v => { this.set('roads', v as Rules['roads']); this.refresh(); })); }));
    }
    all.push(this.toggle('Rules on the hex card', 'lines', 'For each terrain, what it takes to find the way, food and hidden things, and how far off others are met. Write them in the table below as they should read. A field left empty is not shown.'));
    if (rules.lines || !rules.free && rules.terrain) all.push(row('Terrain table', '', s => this.lands(s)));

    all = part('Weather');
    all.push(this.toggle('Rules on the sky dial', 'effects', 'What the weather over the party does. Without it, the dial only names the weather.')); if (rules.effects) all.push(row('Weather texts', '', s => this.skies(s)));
    if (!rules.free) {
      all.push(this.toggle('Weather slows the party', 'weatherSlows', 'A house rule, in none of the books. Each hex takes longer in the weather that lies over it when the party sets out for it, whatever it travels by. The time shown before a journey counts the weather as it lies then.'));
      if (rules.weatherSlows) all.push(row('Speed in weather', '', s => this.slowed(s)));
    }
    all.push(row('Moving weather in 2D', 'While the party stands in rain, snow, dust, fog or fire, Atlas lets its own weather move over the whole scene, for the players too. Weather you have set there yourself is left alone. Without it, the hexes are still tinted.',
      s => { s.addToggle(t => t.setValue(plugin.moving).onChange(v => { plugin.moving = v; this.changed = true; })); }));

    if (!rules.free) {
      all = part('Worn out');
      all.push(row('When the party is worn out', { saves: 'For each further hour, every player rolls the check below.', rest: `It goes no farther until it has taken ${one(mid(rules.longName))}.`, never: 'The party never tires, and has no stamina bar.' }[rules.tired],
      s => { s.addDropdown(d => d.addOption('saves', 'A check each hour').addOption('rest', 'It must rest').addOption('never', 'Never tires').setValue(rules.tired).onChange(v => { this.set('tired', v as Rules['tired']); this.refresh(); })); }));
      if (rules.tired !== 'never') all.push(this.number('Worn out after', 'day', 'So many hours of travel. It changes no speed.', 'hours'));
      if (rules.tired === 'saves') {
        all.push(this.word('Check', 'check', 'What every player rolls, such as “Constitution save”.')); all.push(this.word('Its number is called', 'target', 'Such as “DC”.')); all.push(this.number('First number', 'dc', 'For the first further hour.', ''));
        all.push(this.number('Added each time', 'step', `With each further check, until the next ${mid(rules.longName)}.`, '')); all.push(this.word('A failure costs', 'toll', 'Such as “1 level of Exhaustion”.'));
      }
    }

    all = part('Rests');
    all.push(this.word('Name of the short rest', 'shortName', 'In the rest menu of the travel bar.')); all.push(this.number('Length of the short rest', 'short', 'It moves the clock, and gives no stamina back by itself.', 'hours'));
    all.push(this.word('Name of the long rest', 'longName', 'In the rest menu of the travel bar, and wherever the map speaks of it.')); all.push(this.number('Length of the long rest', 'long', 'So many hours in a row without travel fill the stamina bar, whether anybody asked for a rest or not.', 'hours'));
    all.push(this.number(`Time between ${many(mid(rules.longName))}`, 'gap', 'From the end of one to the start of the next. Asked for sooner, the party waits until then. 0 lets it rest at any time.', 'hours'));

    all = part('Parties');
    all.push(this.place('Folder', 'Where the notes of the parties are. Choosing another moves none of them: move them in Obsidian, and each is known again by its id.', FOLDER, () => plugin.folder, to => { plugin.keepIn(to); this.changed = true; }));
    all.push(this.text('Characters and monsters', 'creature', 'The properties a note must have to be offered as a member, with commas between. Left empty, every note is.'));
    all.push(this.text('Shown of each', 'about', 'Properties in braces, in parts with commas between. A part is left out when the note has none of its properties. Left empty, only the name is shown.'));

    all.push({ ...row('Update character sheets', 'When the players\' party stops, a window offers to write its rests, and a level of Exhaustion for each failed save, to the sheets of its characters. Nothing is written until you say so there.', s => {
      const { sheets } = plugin; s.addToggle(t => t.setValue(sheets.on).onChange(v => { sheets.on = v; }));
    }), visible: () => plugin.sheets.there }); // asked each time the page is shown: the plugin that keeps the sheets may come and go

    all = part('Notes on hexes');
    all.push(row('Show them', 'Any note with the number of a hex, such as hex: "0412", among its properties is on the card of that hex and can have a marker on the map. Players get none of its text, and see only the markers you show them. Off, the notes stay as they are.',
      s => { s.addToggle(t => t.setValue(plugin.hexNotes).onChange(v => { plugin.hexNotes = v; this.changed = true; this.refresh(); })); }));
    if (plugin.hexNotes) all.push(this.place('Folder for new ones', 'For notes that are made on the map. A note can be linked wherever it is.', HEXES, () => plugin.hexFolder, to => { plugin.hexFolder = to; }));

    all = part('Travel log');
    all.push(row('Write a travel log', 'A note for each journey, with what happened on each day: the way, the weather, rests, checks and encounters. It is for you, not for the players. The plugin changes only its own box under each day, and what you write around it stays. Off, nothing is written down, and the notes stay as they are.',
      s => { s.addToggle(t => t.setValue(plugin.logging).onChange(v => { plugin.logging = v; this.changed = true; this.refresh(); })); }));
    if (plugin.logging) all.push(this.place('Folder for the log', 'For new logs. One that is there already can lie anywhere, under any name.', LOGS, () => plugin.logFolder, to => { plugin.logFolder = to; }));

    all = part('Encounters'); all.push(...this.encounters());

    all = part('Land on this device');
    all.push(row('Kept land', 'Finished land of the 3D map, kept in Obsidian\'s own storage and not in the vault, so it is not synced. It makes a map open much faster. Without it the land is made again, and worlds and journeys stay as they are.', s => this.stored(s)));
    all = part('Villages, towns and cities');
    all.push(row(LISTED, 'Villages, towns and cities you added files for. They are kept in the plugin\'s folder in this vault. Without its 3D map a place has its link again.', s => this.added(s)));

    all = part('Advanced');
    all.push(row('Rules of the book', 'Puts everything the game system fills in back to D&D 2024, and forgets your own rules.',
      s => { s.addButton(b => b.setButtonText('Reset').onClick(() => { Object.assign(rules, structuredClone(SYSTEMS.dnd2024.rules)); plugin.custom = undefined; this.touched(); this.refresh(); })); }));
    return page;
  }
}
