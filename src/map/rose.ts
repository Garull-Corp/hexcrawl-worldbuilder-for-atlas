// The way a GM adds a shard to a world: the directions in which there is one still closed, and then whether they are sure. The same in the 3D map's panel and in the bar over the flat one.
import { WAYS, type Shards, type Way } from '../generator/shards';
import type { Spot } from '../generator/types';
import { fill } from './markup';

const ROWS: (Way | null)[] = ['north-west', 'north', 'north-east', 'west', null, 'east', 'south-west', 'south', 'south-east'];
const short = (w: Way) => w.split('-').map(s => s[0].toUpperCase()).join('');
/** A compass with a button for each way that is open to the GM, and a gap for the others. */
export const compass = (ways: Way[]) => `<p>Which way?</p><div class="rose" role="group" aria-label="Add a shard to the">${ROWS.map(w => w && ways.includes(w) ? `<button type="button" data-way="${w}" title="${w[0].toUpperCase() + w.slice(1)}" aria-label="${w}"><svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${WAYS.indexOf(w) * 45}deg)"><path d="M12 20V5M6 11l6-6 6 6"/></svg>${short(w)}</button>` : '<span></span>').join('')}</div>`;

/** Fills el with the compass, as seen from this hex. done: closes it again. */
export function askWay(el: HTMLElement, shards: Shards, at: Spot, done: () => void) {
  const first = () => { el.querySelector('button')?.focus(); }, ask = () => { fill(el, compass(shards.ways(at))); for (const b of el.querySelectorAll<HTMLButtonElement>('[data-way]')) b.onclick = () => sure(b.dataset.way as Way); first(); };
  const sure = (way: Way) => {
    fill(el, `<p>Add the shard to the ${way}? It cannot be taken away again.</p><div class="act"><button type="button" class="hexbtn main yes">Add it</button><button type="button" class="hexbtn no">Back</button></div>`);
    el.querySelector<HTMLElement>('.yes').onclick = () => { done(); shards.add(at, way); }; el.querySelector<HTMLElement>('.no').onclick = ask; first();
  };
  ask();
}
