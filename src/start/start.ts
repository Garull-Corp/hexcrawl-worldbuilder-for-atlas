// The page a world begins on, and the steps one is built in. First Azgaar's generator proposes worlds until one is agreed on; then that one is filled in with hexes; then the journey begins on it, on the 3D map.
import { esc, fill } from '../map/markup';
import './start.css';
import MakerWorker from '../azgaar/worker?worker';
import type { Overview } from '../azgaar/overview';
import { SEA } from '../azgaar/portrait';
import { toldOf } from '../generator/book';
import type { Trip } from '../generator/book';
import { chartedOpen, homeOf, mapOf, type Chart } from '../generator/chart';
import { WIDE, flatOf } from '../map/bridge';
import { ART_STYLES, artInfo, artOf, type ArtStyle } from '../map/art';
import { smallOf } from '../map/flat';
import { COLS, ROWS, endingOf, latticeOf, shareOf } from '../generator/hex';
import type { Size, Tops } from '../generator/hex';
import { nameMap } from './names';
import { stageOn, type Rect, type Scene } from './stage';
import type { Kept } from './worlds';

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const shapeOf = (size: Size) => { const { width, height } = mapOf(size); return width / height; }, SHAPE = shapeOf('large'), STEPS = ['World', 'Hexes', 'Journey'], KEPT = 6; // so many proposals can be gone back to
const PAPER: Scene = { sea: [247, 244, 235] }, DEEP: Scene = { sea: [74, 100, 127] }; // the empty page; and the water a world rises from
/** What can be chosen: a size, or a large world of which one shard is open. */
type Choice = Size | 'shard';
const inSize = (c: Choice): Size => c === 'shard' ? 'large' : c;
/** charts: the same world in either kind of hexes. */
interface Made { id: string; size: Choice; name: string; map: HTMLCanvasElement; charts: Record<Tops, Chart>; overview: Overview }
/** The whole continent, as large as it goes beside the popup, or above it on a narrow screen. Its sea fills the rest. */
const place = (w: number, h: number, shape = SHAPE): Rect => {
  if (w >= 760 && w > h) { const high = Math.min(h, (w - 384) / shape), wide = high * shape; return { x: Math.min((w - wide) / 2, w - 384 - wide), y: (h - high) / 2, w: wide, h: high }; }
  const room = Math.max(h - 310, h * .4), high = Math.min(room, w / shape), wide = high * shape; return { x: (w - wide) / 2, y: (room - high) / 2, w: wide, h: high };
};

/** The world as hexes, in the size it is shown here. begin: where on it the journey begins, as shares of its width and height. */
const inHexes = async (C: Chart, size: (shape?: number) => { w: number; h: number }, art: ArtStyle): Promise<Scene & { begin: [number, number] }> => {
  const L = latticeOf(C), F = flatOf(C), info = artInfo(art), shape = L.flat ? F.width / F.height : shapeOf(L.size), { w, h } = size(shape), [x, y] = F.to(...L.hexCentre(...homeOf(C))), begin: [number, number] = [x / F.width, y / F.height];
  return { map: await smallOf(C, w, h, art), sea: C.open ? info.paper : info.sea, shape, cells: { wide: WIDE / (L.flat ? F.height : F.width), x: begin[0], y: begin[1], flat: L.flat }, begin };
};
const TOPS: [Tops, string, string][] = [['pointy', 'Pointy top', '12 2.500 20.200 7.250 20.200 16.750 12 21.500 3.800 16.750 3.800 7.250'], ['flat', 'Flat top', '2.500 12 7.250 3.800 16.750 3.800 21.500 12 16.750 20.200 7.250 20.200']];

/** Each with how many hexes it is across and down. */
const SIZES: [Choice, string, string][] = [['shard', 'Shard', 'grows as you play'], ...([['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']] as [Size, string][]).map(([v, text]): [Size, string, string] => { const n = Math.sqrt(shareOf(latticeOf({ size: v }))) * 4; return [v, text, `${n * COLS} by ${n * ROWS}`]; })];

const WAYS = [['both', '2D and 3D'], ['plain', '2D only']];
/** What a way to play comes to. able: Atlas is there, and 2D is a scene of its. */
export const wayTold = (plain: boolean, able: boolean) => !able ? plain ? 'A 2D map in a tab, and no 3D map is ever loaded. Rests, waits and journeys move the clock there too. Hex cards and the party window are only in 3D. You can change this in the settings.' : 'It opens in 3D in a tab, and “2D” at the top shows it flat. 3D takes a computer with good graphics. You can change this in the settings.'
  : plain ? 'An Atlas scene, and no 3D map is ever loaded. Rests, waits and journeys move the clock there too. Hex cards and the party window are only in 3D. You can change this in the settings.' : 'It opens as an Atlas scene in 2D, and “3D” lays a 3D map over it for you. That takes a computer with good graphics. You can change this in the settings.';

/** Where the worlds are kept: in this browser, or with the plugin. */
export interface Shelf { list(): Kept[]; keep(id: string, chart: Chart): boolean; forget(id: string): void }
export interface Start {
  shelf: Shelf; licence: string;
  /** Where a world opens; or open, where a page has no address of its own. */
  address?: (world: string) => string; open?: (id: string) => void;
  /** A new world is agreed on; id is null if it could not be kept. The popup waits until this is done. */
  ready: (chart: Chart, id: string | null, plain: boolean, art: ArtStyle) => void | Promise<void>; missing?: boolean;
  /** Where a world can be played in 2D only (plain, above), whether Atlas VTT is there to show it. Without this the page does not ask. */
  flat?: () => boolean;
  /** Another way to a world, below the button. */
  also?: { text: string; press: () => void };
  /** The finished land that is kept on this device, where this is the page to see it. */
  lands?: { list(): Promise<Trip[]>; drop(id?: string): Promise<void>; keep(id: string): Promise<void> };
}
export function startPage(element: HTMLElement, { shelf, licence, address = () => '#', open, ready, missing, flat, also, lands }: Start) {
  const root = createDiv(), $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s); root.className = 'start';
  fill(root, `<canvas role="img" aria-hidden="true"></canvas><div class="home"><main><p class="lost" role="status"${missing ? '' : ' hidden'}>That world is not in this browser.</p><button class="make" type="button">Generate world</button><ul class="kept" aria-label="Your worlds"></ul><button class="other also" type="button" hidden></button><section class="lands" aria-labelledby="start-lands" hidden><h2 id="start-lands">Land kept on this device</h2><p>It makes a map open much faster. Without it the map is made again, and the world and its journey stay as they are.</p><ul></ul><button class="all" type="button">Remove all</button></section></main>
    <footer>Worlds are made with <a href="https://azgaar.github.io/Fantasy-Map-Generator/" target="_blank" rel="noopener">Azgaar's Fantasy Map Generator</a> (<a href="${licence}" target="_blank">licence</a>). The hexes follow <a href="https://watabou.itch.io/perilous-shores" target="_blank" rel="noopener">Perilous Shores</a> by Watabou, whose generators also draw the towns and dungeons.</footer></div>
    <div class="making" hidden><p role="status"></p><div class="bar"><i></i></div><button class="other" type="button">Cancel</button></div>
    <section class="popup" role="dialog" aria-labelledby="start-asks" aria-describedby="start-tells" hidden><ol class="steps" aria-label="Steps">${STEPS.map(s => `<li>${s}</li>`).join('')}</ol><h1 id="start-asks" tabindex="-1"></h1><p id="start-tells"></p><fieldset class="tops sizes" hidden><legend>Size</legend>${SIZES.map(([v, text, hexes]) => `<label><input type="radio" name="size" value="${v}"><span>${text}<small>${hexes}</small></span></label>`).join('')}<small class="about">In hexes. A shard is one piece of a large world, and you add the others one by one, in the direction you choose. Another size is another world.</small></fieldset><fieldset class="tops kinds" hidden><legend>Hexes</legend>${TOPS.map(([v, text, points]) => `<label><input type="radio" name="tops" value="${v}"><span><svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="${points}"/></svg>${text}</span></label>`).join('')}<small>A world keeps the kind it is made with.</small></fieldset><fieldset class="tops styles" hidden><legend>Art style</legend>${ART_STYLES.map(s => `<label><input type="radio" name="art" value="${s.id}" aria-describedby="start-art"><span>${esc(s.name)}</span></label>`).join('')}<small id="start-art" aria-live="polite"></small></fieldset><fieldset class="tops ways" hidden><legend>Play in</legend>${WAYS.map(([v, text]) => `<label><input type="radio" name="ways" value="${v}" aria-describedby="start-way"><span>${text}</span></label>`).join('')}<small id="start-way" aria-live="polite"></small></fieldset><div class="does"></div></section>`);
  element.replaceChildren(root);
  const canvas = $<HTMLCanvasElement>('canvas'), stage = stageOn(canvas, place), seen: Made[] = [], kinds = [...root.querySelectorAll<HTMLInputElement>('.kinds input')], arts = [...root.querySelectorAll<HTMLInputElement>('.styles input')], ways = [...root.querySelectorAll<HTMLInputElement>('.ways input')], sizes = [...root.querySelectorAll<HTMLInputElement>('.sizes input')], middle = () => [root.clientWidth / 2, root.clientHeight / 2]; let at = -1, tops: Tops = 'pointy', art: ArtStyle = 'classic', large: Choice = 'large', plain = false; void stage.to(PAPER, [0, 0], 0);
  let now = new AbortController(); const turn = () => { now.abort(); return (now = new AbortController()).signal; }; // whatever the page was busy with stops when it turns to something else
  const only = (part?: string) => { for (const s of ['.home', '.making', '.popup']) $(s).hidden = s !== part; }, see = (label: string) => { canvas.ariaHidden = label ? 'false' : 'true'; canvas.setAttribute('aria-label', label); };

  const held = async (): Promise<void> => {
    const all = await lands?.list().catch((): Trip[] => []) ?? [], box = $('.lands'); box.hidden = !all.length; $('.lands .all').hidden = all.filter(t => t.order.length).length < 2; const again = (f: Promise<void>): void => { void f.catch(e => console.error(e)).then(held); };
    fill($('.lands ul'), all.map(t => `<li><span><b>${esc(t.name)}</b><small>${esc(toldOf(t))}</small></span><button type="button" data-id="${esc(t.id)}" aria-label="${t.keep ? 'Remove the land of' : 'Keep the land of'} ${esc(t.name)}">${t.keep ? 'Remove' : 'Keep'}</button></li>`).join(''));
    for (const b of root.querySelectorAll<HTMLButtonElement>('.lands li button')) { const t = all.find(t => t.id === b.dataset.id); b.onclick = () => again(t.keep ? lands.drop(t.id) : lands.keep(t.id)); } $('.lands .all').onclick = () => again(lands.drop());
  };
  const list = () => {
    void held();
    fill($('.kept'), shelf.list().map(w => `<li><a href="${esc(address(w.id))}" data-id="${esc(w.id)}">${esc(w.name)}</a>${w.stays ? '' : `<button type="button" data-id="${esc(w.id)}" aria-label="Delete ${esc(w.name)}">Delete</button>`}</li>`).join(''));
    for (const b of root.querySelectorAll<HTMLButtonElement>('.kept button')) { b.onclick = () => { if (b.classList.toggle('sure')) { b.textContent = 'Delete it and its journey?'; return; } shelf.forget(b.dataset.id); list(); }; b.onblur = () => { b.classList.remove('sure'); b.textContent = 'Delete'; }; }
    if (open) for (const a of root.querySelectorAll<HTMLElement>('.kept a')) a.onclick = e => { e.preventDefault(); open(a.dataset.id); };
  };
  const home = async (trouble = '') => { const signal = turn(); seen.length = 0; at = -1; see(''); only(); await stage.to(PAPER, middle(), .7); if (signal.aborted) return; $('.lost').hidden = !trouble; $('.lost').textContent = trouble; only('.home'); $('.make').focus(); };
  const busy = (text: string, share: number) => { $('.making p').textContent = text; $('.bar i').style.width = Math.max(2, share * 100) + '%'; };
  const way = () => { for (const k of ways) { k.checked = (k.value === 'plain') === plain; k.disabled = false; } $('#start-way').textContent = wayTold(plain, flat?.() ?? false); };
  const styleNote = () => { for (const k of arts) { k.checked = k.value === art; k.disabled = false; } $('#start-art').textContent = `${artInfo(art).note} You can change this at any time.`; };
  /** The popup: what it asks, what it tells, and what can be answered. The first answer is the way on. */
  const ask = (step: number, asks: string, tells: string, answers: [string, () => void][], choice?: 'size' | 'tops') => {
    $('.sizes').hidden = choice !== 'size'; $('.kinds').hidden = choice !== 'tops'; $('.styles').hidden = choice !== 'tops'; $('.ways').hidden = choice !== 'tops' || !flat; way(); styleNote(); for (const k of sizes) k.checked = k.value === large; for (const k of kinds) { k.checked = k.value === tops; k.disabled = false; }
    root.querySelectorAll('.steps li').forEach((li, i) => { li.classList.toggle('done', i < step); if (i === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    $('h1').textContent = asks; $('#start-tells').textContent = tells;
    $('.does').replaceChildren(...answers.map(([text, run], i) => { const b = createEl('button'); b.type = 'button'; b.className = i ? 'other' : 'make'; b.textContent = text; b.onclick = run; return b; })); only('.popup'); $('h1').focus({ preventScroll: true });
  };

  // Step 1: a world is proposed, as often as it takes.
  const propose = async () => {
    const id = String(1 + Math.floor(Math.random() * 999_999_999)), signal = turn(), worker = new MakerWorker(), sized = large, shape = shapeOf(inSize(sized)), size = stage.size(shape), b = $('.make').getBoundingClientRect(), o = root.getBoundingClientRect(), back = () => at < 0 ? home() : agree(); signal.addEventListener('abort', () => worker.terminate());
    const from = at < 0 && b.width ? [b.x - o.x + b.width / 2, b.y - o.y + b.height / 2] : middle(); only('.making'); see(''); busy('Waking the generator', .02); $('.making button').onclick = back; void stage.to(DEEP, from, .9).then(() => { if (!signal.aborted) stage.ripple(); });
    try {
      const made = await new Promise<Omit<Made, 'id' | 'size' | 'map'> & { picture: Uint8ClampedArray<ArrayBuffer> }>((good, bad) => {
        worker.onmessage = ({ data }: MessageEvent<Omit<Made, 'id' | 'size' | 'map'> & { picture: Uint8ClampedArray<ArrayBuffer>; failed?: string; text: string; share: number }>) => { if (signal.aborted) return; if (data.failed) bad(new Error(data.failed)); else if (data.charts) good(data); else busy(data.text, data.share); };
        worker.onerror = e => bad(new Error(e.message || 'the generator could not be loaded')); worker.postMessage({ seed: id, size: inSize(sized), shard: sized === 'shard', width: size.w, height: size.h });
      });
      worker.terminate(); if (signal.aborted) return; const { picture, name, charts, overview } = made, map = createEl('canvas'); map.width = size.w; map.height = size.h; map.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(picture, size.w, size.h), 0, 0); await nameMap(map, overview, size.dots);
      if (signal.aborted) return; seen.push({ id, size: sized, name, charts, overview, map }); if (seen.length > KEPT) seen.shift(); at = seen.length - 1; void agree(2);
    } catch (e) { worker.terminate(); if (signal.aborted) return; console.error(e); const trouble = 'The world could not be made. Try again.'; if (at < 0) void home(trouble); else void agree(.9, trouble); }
  };
  const agree = async (seconds = .9, trouble = '') => {
    const { name, map, overview: o } = seen[at], signal = turn(), shard = seen[at].size === 'shard', shape = shapeOf(inSize(seen[at].size)), go = (n: number) => () => { at += n; void agree(); }, more: [string, () => void][] = []; if (at > 0) more.push(['Previous world', go(-1)]); if (at < seen.length - 1) more.push(['Next world', go(1)]);
    large = seen[at].size; only(); see(`${name}, seen from above. Realms: ${o.realms.map(r => r.name).join(', ')}.`); await stage.to({ sea: shard ? PAPER.sea : SEA, map, shape }, stage.at(.5, .5, shape), seconds); if (signal.aborted) return;
    ask(0, 'Are you happy with this world?', trouble || `${shard ? `The first shard of ${name}` : name} has ${many(o.realms.length, 'realm', 'realms')}, ${many(o.towns, 'settlement', 'settlements')} and ${many(o.rivers, 'river', 'rivers')}.`, [['Yes, use this world', lay], ['No, generate another', propose], ...more, ['Cancel', () => home()]], 'size');
  };

  // Step 2: the world agreed on is filled in with hexes. It is kept only when the journey begins.
  const lay = async () => {
    const { name } = seen[at], signal = turn(); only(); if (!await cover(signal, 2.6)) return;
    ask(1, 'Ready to set out?', lies(name), [['Begin the journey', begin], ['Back to the world', () => agree()]], 'tops');
  };
  const lies = (name: string) => `This is how ${name} will lie. ${many(chartedOpen(seen[at].charts[tops]).dangers, 'dungeon waits', 'dungeons wait')} to be found.`;
  /** Shows the world in the hexes that are chosen. Tells whether it came to that. */
  const cover = async (signal: AbortSignal, seconds: number) => {
    const { name, charts } = seen[at]; see(`${name} in hexes with a ${tops} top, in the ${artInfo(art).name} style, seen from above.`); const scene = await inHexes(charts[tops], shape => stage.size(shape), art); if (signal.aborted) return false;
    await stage.to(scene, stage.at(...scene.begin, scene.shape), seconds); return !signal.aborted;
  };
  for (const k of sizes) k.onchange = () => { large = k.value as Choice; void propose(); };
  for (const k of kinds) k.onchange = () => { tops = k.value as Tops; $('#start-tells').textContent = lies(seen[at].name); void cover(turn(), 1.2); };
  for (const k of arts) k.onchange = () => { art = artOf(k.value); styleNote(); void cover(turn(), 1.2); };

  for (const k of ways) k.onchange = () => { plain = k.value === 'plain'; way(); };

  // Step 3: the journey.
  const begin = () => {
    const { name, charts } = seen[at], chart = charts[tops], id = seen[at].id + endingOf(chart), signal = now.signal, go = async (id: string | null) => {
      const all = [...root.querySelectorAll<HTMLButtonElement>('.does button')]; for (const b of [...all, ...kinds, ...arts, ...ways]) b.disabled = true; all[0].textContent = 'Setting out…';
      try { await ready(chart, id, plain, art); } catch (e) { console.error(e); if (!signal.aborted) ask(1, 'Try again?', `The journey could not begin. ${e instanceof Error ? e.message : e}`, [['Try again', () => go(id)], ['Back to the hexes', lay], ['Back to the world', () => agree()]]); }
    };
    if (shelf.keep(id, chart)) { void go(id); return; }
    ask(1, 'Set out anyway?', `${name} does not fit in this browser's storage. It is lost when you leave the page.`, [['Begin anyway', () => go(null)], ['Back to the world', () => agree()]]);
  };
  list(); $('.make').onclick = propose; if (also) { const b = $('.also'); b.hidden = false; b.textContent = also.text; b.onclick = also.press; }
  return { dispose() { now.abort(); stage.dispose(); root.remove(); } };
}
