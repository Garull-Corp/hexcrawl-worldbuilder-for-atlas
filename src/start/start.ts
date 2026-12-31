// The page a world begins on, and the steps one is built in. First Azgaar's generator proposes worlds until one is agreed on; then that one is filled in with hexes; then the journey begins on it, on the 3D map.
import { esc, fill } from '../map/markup';
import './start.css';
import MakerWorker from '../azgaar/worker?worker';
import type { Overview } from '../azgaar/overview';
import { SEA } from '../azgaar/portrait';
import { MAP, homeOf, type Chart } from '../generator/chart';
import { FLAT, WIDE } from '../map/bridge';
import { smallOf } from '../map/flat';
import { hexCentre } from '../generator/hex';
import { nameMap } from './names';
import { stageOn, type Rect, type Scene } from './stage';
import type { Kept } from './worlds';

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const SHAPE = MAP.width / MAP.height, STEPS = ['World', 'Hexes', 'Journey'], KEPT = 6; // so many proposals can be gone back to
const PAPER: Scene = { sea: [247, 244, 235] }, DEEP: Scene = { sea: [74, 100, 127] }; // the empty page; and the water a world rises from
interface Made { id: string; name: string; map: HTMLCanvasElement; chart: Chart; overview: Overview }
/** The whole continent, as large as it goes beside the popup, or above it on a narrow screen. Its sea fills the rest. */
const place = (w: number, h: number): Rect => {
  if (w >= 760 && w > h) { const high = Math.min(h, (w - 384) / SHAPE), wide = high * SHAPE; return { x: Math.min((w - wide) / 2, w - 384 - wide), y: (h - high) / 2, w: wide, h: high }; }
  const room = Math.max(h - 310, h * .4), high = Math.min(room, w / SHAPE), wide = high * SHAPE; return { x: (w - wide) / 2, y: (room - high) / 2, w: wide, h: high };
};

/** The world as hexes, in the size it is shown here. begin: where on it the journey begins, as shares of its width and height. */
const inHexes = async (C: Chart, w: number, h: number): Promise<Scene & { begin: [number, number] }> => { const [x, y] = FLAT.to(...hexCentre(...homeOf(C))); return { map: await smallOf(C, w, h), sea: [127, 155, 179], cells: { wide: WIDE / FLAT.width, x: x / FLAT.width, y: y / FLAT.height }, begin: [x / FLAT.width, y / FLAT.height] }; };

/** Where the worlds are kept: in this browser, or with the plugin. */
export interface Shelf { list(): Kept[]; keep(id: string, chart: Chart): boolean; forget(id: string): void }
export interface Start {
  shelf: Shelf; licence: string;
  /** Where a world opens; or open, where a page has no address of its own. */
  address?: (world: string) => string; open?: (id: string) => void;
  /** A new world is agreed on; id is null if it could not be kept. The popup waits until this is done. */
  ready: (chart: Chart, id: string | null) => void | Promise<void>; missing?: boolean;
  /** Another way to a world, below the button. */
  also?: { text: string; press: () => void };
}
export function startPage(element: HTMLElement, { shelf, licence, address = () => '#', open, ready, missing, also }: Start) {
  const root = createDiv(), $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s); root.className = 'start';
  fill(root, `<canvas role="img" aria-hidden="true"></canvas><div class="home"><main><p class="lost" role="status"${missing ? '' : ' hidden'}>That world is not in this browser.</p><button class="make" type="button">Generate world</button><ul class="kept" aria-label="Your worlds"></ul><button class="other also" type="button" hidden></button></main>
    <footer>Worlds are made with <a href="https://azgaar.github.io/Fantasy-Map-Generator/" target="_blank" rel="noopener">Azgaar's Fantasy Map Generator</a> (<a href="${licence}" target="_blank">licence</a>). The hexes follow <a href="https://watabou.itch.io/perilous-shores" target="_blank" rel="noopener">Perilous Shores</a> by Watabou, whose generators also draw the towns and dungeons.</footer></div>
    <div class="making" hidden><p role="status"></p><div class="bar"><i></i></div><button class="other" type="button">Cancel</button></div>
    <section class="popup" role="dialog" aria-labelledby="start-asks" aria-describedby="start-tells" hidden><ol class="steps" aria-label="Steps">${STEPS.map(s => `<li>${s}</li>`).join('')}</ol><h1 id="start-asks" tabindex="-1"></h1><p id="start-tells"></p><div class="does"></div></section>`);
  element.replaceChildren(root);
  const canvas = $<HTMLCanvasElement>('canvas'), stage = stageOn(canvas, place), seen: Made[] = [], middle = () => [root.clientWidth / 2, root.clientHeight / 2]; let at = -1; stage.to(PAPER, [0, 0], 0);
  let now = new AbortController(); const turn = () => { now.abort(); return (now = new AbortController()).signal; }; // whatever the page was busy with stops when it turns to something else
  const only = (part?: string) => { for (const s of ['.home', '.making', '.popup']) $(s).hidden = s !== part; }, see = (label: string) => { canvas.ariaHidden = label ? 'false' : 'true'; canvas.setAttribute('aria-label', label); };

  const list = () => {
    fill($('.kept'), shelf.list().map(w => `<li><a href="${esc(address(w.id))}" data-id="${esc(w.id)}">${esc(w.name)}</a>${w.stays ? '' : `<button type="button" data-id="${esc(w.id)}" aria-label="Delete ${esc(w.name)}">Delete</button>`}</li>`).join(''));
    for (const b of root.querySelectorAll<HTMLButtonElement>('.kept button')) { b.onclick = () => { if (b.classList.toggle('sure')) { b.textContent = 'Delete it and its journey?'; return; } shelf.forget(b.dataset.id); list(); }; b.onblur = () => { b.classList.remove('sure'); b.textContent = 'Delete'; }; }
    if (open) for (const a of root.querySelectorAll<HTMLElement>('.kept a')) a.onclick = e => { e.preventDefault(); open(a.dataset.id); };
  };
  const home = async (trouble = '') => { const signal = turn(); seen.length = 0; at = -1; see(''); only(); await stage.to(PAPER, middle(), .7); if (signal.aborted) return; $('.lost').hidden = !trouble; $('.lost').textContent = trouble; only('.home'); $('.make').focus(); };
  const busy = (text: string, share: number) => { $('.making p').textContent = text; $('.bar i').style.width = Math.max(2, share * 100) + '%'; };
  /** The popup: what it asks, what it tells, and what can be answered. The first answer is the way on. */
  const ask = (step: number, asks: string, tells: string, answers: [string, () => void][]) => {
    root.querySelectorAll('.steps li').forEach((li, i) => { li.classList.toggle('done', i < step); if (i === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    $('h1').textContent = asks; $('#start-tells').textContent = tells;
    $('.does').replaceChildren(...answers.map(([text, run], i) => { const b = createEl('button'); b.type = 'button'; b.className = i ? 'other' : 'make'; b.textContent = text; b.onclick = run; return b; })); only('.popup'); $('h1').focus({ preventScroll: true });
  };

  // Step 1: a world is proposed, as often as it takes.
  const propose = async () => {
    const id = String(1 + Math.floor(Math.random() * 999_999_999)), signal = turn(), worker = new MakerWorker(), size = stage.size, b = $('.make').getBoundingClientRect(), o = root.getBoundingClientRect(), back = () => at < 0 ? home() : agree(); signal.addEventListener('abort', () => worker.terminate());
    const from = at < 0 && b.width ? [b.x - o.x + b.width / 2, b.y - o.y + b.height / 2] : middle(); only('.making'); see(''); busy('Waking the generator', .02); $('.making button').onclick = back; stage.to(DEEP, from, .9).then(() => { if (!signal.aborted) stage.ripple(); });
    try {
      const made = await new Promise<Omit<Made, 'id' | 'map'> & { picture: Uint8ClampedArray<ArrayBuffer> }>((good, bad) => {
        worker.onmessage = ({ data }: MessageEvent<Omit<Made, 'id' | 'map'> & { picture: Uint8ClampedArray<ArrayBuffer>; failed?: string; text: string; share: number }>) => { if (signal.aborted) return; if (data.failed) bad(new Error(data.failed)); else if (data.chart) good(data); else busy(data.text, data.share); };
        worker.onerror = e => bad(new Error(e.message || 'the generator could not be loaded')); worker.postMessage({ seed: id, width: size.w, height: size.h });
      });
      worker.terminate(); if (signal.aborted) return; const { picture, name, chart, overview } = made, map = createEl('canvas'); map.width = size.w; map.height = size.h; map.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(picture, size.w, size.h), 0, 0); await nameMap(map, overview, size.dots);
      if (signal.aborted) return; seen.push({ id, name, chart, overview, map }); if (seen.length > KEPT) seen.shift(); at = seen.length - 1; agree(2);
    } catch (e) { worker.terminate(); if (signal.aborted) return; console.error(e); const trouble = 'The world could not be made. Try again.'; if (at < 0) home(trouble); else agree(.9, trouble); }
  };
  const agree = async (seconds = .9, trouble = '') => {
    const { name, map, overview: o } = seen[at], signal = turn(), go = (n: number) => () => { at += n; agree(); }, more: [string, () => void][] = []; if (at > 0) more.push(['Previous world', go(-1)]); if (at < seen.length - 1) more.push(['Next world', go(1)]);
    only(); see(`${name}, seen from above. Realms: ${o.realms.map(r => r.name).join(', ')}.`); await stage.to({ sea: SEA, map }, stage.at(.5, .5), seconds); if (signal.aborted) return;
    ask(0, 'Are you happy with this world?', trouble || `${name} has ${many(o.realms.length, 'realm', 'realms')}, ${many(o.towns, 'settlement', 'settlements')} and ${many(o.rivers, 'river', 'rivers')}.`, [['Yes, use this world', lay], ['No, generate another', propose], ...more, ['Cancel', () => home()]]);
  };

  // Step 2: the world agreed on is filled in with hexes. It is kept only when the journey begins.
  const lay = async () => {
    const { name, chart, overview: o } = seen[at], signal = turn(), { w, h } = stage.size; only(); see(`${name} in hexes, seen from above.`); const scene = await inHexes(chart, w, h); if (signal.aborted) return;
    await stage.to(scene, stage.at(...scene.begin), 2.6); if (signal.aborted) return;
    ask(1, 'Ready to set out?', `This is how ${name} will lie. ${many(o.dangers, 'dungeon waits', 'dungeons wait')} to be found.`, [['Begin the journey', begin], ['Back to the world', () => agree()]]);
  };

  // Step 3: the journey.
  const begin = () => {
    const { id, name, chart } = seen[at], signal = now.signal, go = async (id: string | null) => {
      const all = [...root.querySelectorAll<HTMLButtonElement>('.does button')]; for (const b of all) b.disabled = true; all[0].textContent = 'Setting out…';
      try { await ready(chart, id); } catch (e) { console.error(e); if (!signal.aborted) ask(1, 'Try again?', `The journey could not begin. ${e instanceof Error ? e.message : e}`, [['Try again', () => go(id)], ['Back to the world', () => agree()]]); }
    };
    if (shelf.keep(id, chart)) { void go(id); return; }
    ask(1, 'Set out anyway?', `${name} does not fit in this browser's storage. It is lost when you leave the page.`, [['Begin anyway', () => go(null)], ['Back to the world', () => agree()]]);
  };
  list(); $('.make').onclick = propose; if (also) { const b = $('.also'); b.hidden = false; b.textContent = also.text; b.onclick = also.press; }
  return { dispose() { now.abort(); stage.dispose(); root.remove(); } };
}
