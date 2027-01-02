// A generated world where there is no Atlas: its 2D map or its 3D one, and the two buttons that go from the one to the other. Only one of them is ever there, and both read and write the same journey.
// The website and the plugin's tab both show a world with it, and each says how its two maps are made.
import type { Eye } from './plates';
import type { FlatView } from './viewer';

export interface Map3D { dispose(): void }
/** flat: whether it begins in 2D. alone: there is no going over to the other map, and no buttons for it. near: where the 2D map is looked at first. flipped: the other map was chosen. sheet: puts the 2D map in. solid: fetches what puts the 3D map in. fault: what to say when that could not be had. */
export interface Made { flat: boolean; alone?: boolean; near?: Eye; flipped: (flat: boolean) => void; sheet: (place: HTMLElement, near?: Eye) => FlatView; solid: () => Promise<(place: HTMLElement) => Map3D>; fault: string }
export interface Sides {
  /** The 2D map, while it is the one that shows. */
  readonly view: FlatView | null;
  /** The map begins again, and the 2D one where it was looked at. */
  again(): void;
  dispose(): void;
}

export function mountSides(element: HTMLElement, { flat, alone = false, near, flipped, sheet, solid, fault }: Made): Sides {
  const stage = createDiv(), place = createDiv(), flip = createDiv(), said = createDiv(); stage.className = 'hexcrawl-stage'; place.className = 'hexcrawl-tab'; flip.className = 'hexcrawl-flip'; flip.role = 'group'; flip.ariaLabel = 'Show the map in'; said.className = 'hexcrawl-fetching'; said.role = 'status'; stage.append(place); if (!alone) stage.append(flip); element.replaceChildren(stage);
  let map: Map3D | null = null, view: FlatView | null = null, turn = 0;
  const sides = ['2D', '3D'].map((text, i) => { const b = createEl('button'); b.type = 'button'; b.textContent = text; b.onclick = () => { if (flat === !i) return; flat = !i; flipped(flat); void show(); }; flip.append(b); return b; });
  async function show(eye?: Eye) {
    const now = ++turn; map?.dispose(); map = view = null; place.replaceChildren(); sides.forEach((b, i) => { b.ariaPressed = String(flat === !i); });
    if (flat) { map = view = sheet(place, eye); return; }
    said.textContent = 'Unrolling the map'; place.append(said);
    try { const put = await solid(); if (now === turn) map = put(place); } catch (e) { console.error(e); if (now === turn) said.textContent = fault; }
  }
  const sized = new ResizeObserver(() => { const { clientWidth: w, clientHeight: h } = stage, small = w <= 640 || h <= 480; flip.classList.toggle('corner', small); flip.classList.toggle('beside', !small && w <= 1020); }); sized.observe(stage); void show(near);
  return { get view() { return view; }, again() { void show(view?.eye()); }, dispose() { turn++; sized.disconnect(); map?.dispose(); stage.remove(); } };
}
