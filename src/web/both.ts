// A world on the website: its 2D map or its 3D one, and the two buttons that go from the one to the other. Only one of them is ever there, and both read and write the same journey.
// The 3D map, and three.js with it, is fetched when somebody first asks for it.
import { sheetsOf } from '../generator/chart';
import type { Chart } from '../generator/chart';
import { openIn, shardsOf } from '../generator/shards';
import { mountFlat } from '../map/viewer';
import type { FlatView } from '../map/viewer';
import type { Eye } from '../map/plates';
import type { Journey } from '../party/journey';

/** flat: whether it begins in 2D. flipped: the other map was chosen. changed: the world has one more shard. keeps: the world is kept in this browser. */
export interface Shown { own: Journey; flat: boolean; player: boolean; perf: boolean; keeps: boolean; worlds?: () => void; flipped: (flat: boolean) => void; changed: (chart: Chart) => void }
export interface Both { /** The world or its journey was changed in another window. */ heed(chart?: Chart): void; dispose(): void }

export function mountBoth(element: HTMLElement, chart: Chart, { own, flat, player, perf, keeps, worlds, flipped, changed }: Shown): Both {
  const stage = createDiv(), place = createDiv(), flip = createDiv(), said = createDiv(); stage.className = 'hexcrawl-stage'; place.className = 'hexcrawl-tab'; flip.className = 'hexcrawl-flip'; flip.role = 'group'; flip.ariaLabel = 'Show the map in'; said.className = 'hexcrawl-fetching'; said.role = 'status'; stage.append(place, flip); element.replaceChildren(stage);
  let map: { dispose(): void } | null = null, view: FlatView | null = null, turn = 0;
  const sides = ['2D', '3D'].map((text, i) => { const b = createEl('button'); b.type = 'button'; b.textContent = text; b.onclick = () => { if (flat === !i) return; flat = !i; flipped(flat); void show(); }; flip.append(b); return b; });
  const shards = () => shardsOf(chart, more => { chart = more; changed(more); void show(view?.eye()); });
  async function show(near?: Eye) {
    const now = ++turn; map?.dispose(); map = view = null; place.replaceChildren(); sides.forEach((b, i) => { b.ariaPressed = String(flat === !i); });
    if (flat) { map = view = mountFlat(place, chart, { player, own, shards: shards(), near, worlds }); return; }
    said.textContent = 'Unrolling the map'; place.append(said);
    try { const { mountHexcrawl } = await import('../index'); if (now === turn) map = mountHexcrawl(place, { maps: sheetsOf(chart), village: () => undefined, city: () => undefined, lies: openIn(chart), shards: shards() }, { player, perf, worlds, keeps, own }); }
    catch (e) { console.error(e); if (now === turn) said.textContent = 'The 3D map could not be loaded. Reload the page to try again.'; }
  }
  const sized = new ResizeObserver(() => { const { clientWidth: w, clientHeight: h } = stage, small = w <= 640 || h <= 480; flip.classList.toggle('corner', small); flip.classList.toggle('beside', !small && w <= 1020); }); sized.observe(stage); void show();
  return { heed(more) { if (more) { chart = more; void show(view?.eye()); } else view?.heed(); }, dispose() { turn++; sized.disconnect(); map?.dispose(); stage.remove(); } };
}
