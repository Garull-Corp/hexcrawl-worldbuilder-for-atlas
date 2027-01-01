// What the map's tab shows for a world that is played in 2D only. Such a world is its Atlas scene and nothing else, so there is no map to put here: Atlas is off, or has not loaded yet.
import type { Hexcrawl } from '../index';

/** open: goes to the scene, or tells why it cannot. */
export function noticePage(el: HTMLElement, name: string, open: () => Promise<void>): Hexcrawl {
  const page = el.createDiv({ cls: 'hexcrawl-plain' }); page.createEl('h2', { text: `${name} is played in 2D only` });
  page.createEl('p', { text: 'Its map is a scene in Atlas VTT, which has to be turned on, in version 0.25 or newer. To see the world in 3D here instead, choose “2D and 3D” for it in the settings of this plugin. Its journey stays as it is.' });
  page.createEl('button', { text: 'Open the Atlas scene', cls: 'mod-cta', attr: { type: 'button' } }).onclick = () => void open().catch(e => console.error(e));
  return { dispose() { page.remove(); } };
}
