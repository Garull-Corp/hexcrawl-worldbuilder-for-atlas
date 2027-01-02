// A generated world in 2D without Atlas: the picture of the world, which can be moved and zoomed, with the weather, the fog and the party's flag over it, and the same bar as over an Atlas scene.
// It loads no three.js, and needs nothing of the website either: mountFlat fills any element with it. The picture of a large world takes 320 MB, so it is never there as a whole: a small one shows all of it, and sharp pieces are drawn of what is looked at (plates.ts).
import './over.css'; // before the map's own styles, which have the last word
import './hexcrawl.css';
import { homeOf, sheetsOf } from '../generator/chart';
import type { Chart } from '../generator/chart';
import { latticeOf } from '../generator/hex';
import { openIn } from '../generator/shards';
import type { Shards } from '../generator/shards';
import type { Almanac } from '../party/calendar';
import { partyOf, setOut, viewOf } from '../party/journey';
import type { Journey, State } from '../party/journey';
import { ART_STYLES, artInfo, artOf } from './art';
import type { ArtStyle } from './art';
import { flatOf } from './bridge';
import type { Bridge } from './bridge';
import { ClockBar } from './clockbar';
import { platesOf, seaOf } from './flat';
import type { Plates } from './flat';
import { flatMap } from './flatmap';
import type { FlatMap } from './flatmap';
import { esc, fill } from './markup';
import { Overcast } from './overcast';
import { SIDE, farthest, held, levelFor, named, onMap, onScreen, overview, piecesIn, zoomed } from './plates';
import type { Eye, Piece } from './plates';
import { RULES } from './rules';
import type { Rules } from './rules';
import { slices } from './slices';
import { ringsOf } from './tint';
import type { Drawing } from './tint';
import { tellNames, unfolded } from './travelbar';

export interface FlatView {
  /** Where the map is looked at, to begin there the next time. */
  eye(): Eye;
  /** The journey was changed elsewhere, as by the GM in another window: a player's map shows it as it is now. The GM's own map writes the journey, and does not read it again. */
  heed(): void;
  dispose(): void;
}
/** player: a screen for the players. Unexplored land is covered, there is no bar, the flag cannot be moved, and nothing is written. That hides things and guards nothing. own: the journey. near: where to look at first, or else at the party. worlds: goes back to where a world is chosen. */
/** own: the journey of no party. bridge: what the plugin has for the map, as for the 3D one: the parties, encounters, the travel log, character sheets and dungeons. It hears from the map, and can move its party. Notes on hexes are not shown here. art: how the map is drawn; onArt: hears when another style is chosen here. almanac: keeps the calendar of this world. */
export interface FlatOptions { player?: boolean; own: Journey; almanac: Almanac; rules?: Rules; shards?: Shards; near?: Eye; worlds?: () => void; bridge?: Bridge; art?: ArtStyle; onArt?: (art: ArtStyle) => void }

/** How near the map is at first, as in an Atlas scene. */
const NEAR = .7;
/** How many pixels the small picture of the whole may have, and how many pieces are kept, on a phone and elsewhere. */
const ROOM = { small: 2.5e6, large: 4e6 }, KEPT = { small: 40, large: 90 };
const FLAG = 38, FOG = '#000', TABLE: Record<ArtStyle, string> = { classic: '#72889e', parchment: '#cbb892', shadow: '#0f141c' }, KEYS: Record<string, [number, number]> = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, tool = (id: string, name: string, d: string) => `<button type="button" class="hexbtn" id="${id}" data-tip="${name}" aria-label="${name}">${svg(d)}</button>`;
const KIT = (worlds: boolean, other = '') => `<div id="note" class="mapcard" role="status" hidden></div><div id="kit" class="mapcard"><div id="tools">${tool('zin', 'Zoom in', 'M12 5v14M5 12h14')}${tool('zout', 'Zoom out', 'M5 12h14')}${tool('party', 'Go to the party', 'M7 21V4l11 4-11 4')}${tool('whole', 'See the whole map', 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}</div>
  <div id="gear" data-tip="Settings"><button type="button" class="hexbtn" id="settings" aria-expanded="false" aria-controls="layers" aria-label="Settings">${svg('M4 8h8M18 8h2M4 16h2M12 16h8M18 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z')}</button>
  <div id="layers" class="mapcard"><h2></h2>${worlds || other ? `<div class="gm">${worlds ? '<button type="button" class="hexbtn" id="worlds">Worlds</button>' : ''}${other && `<button type="button" class="hexbtn" id="bridge">${esc(other)}</button>`}</div>` : ''}<label class="pick-art">Art style<select id="art">${ART_STYLES.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label><label><input type="checkbox" id="weather">Weather</label></div></div></div>`;

export function mountFlat(element: HTMLElement, chart: Chart, { player = false, own, almanac, rules = RULES, shards, near, worlds, bridge, art: style, onArt }: FlatOptions): FlatView {
  const end = new AbortController(), { signal } = end, gone = () => signal.aborted, L = latticeOf(chart), F = flatOf(chart), lies = openIn(chart), win = element.ownerDocument.defaultView, calm = win.matchMedia('(prefers-reduced-motion:reduce)').matches;
  const root = createDiv(), sheet = createEl('canvas'), g = sheet.getContext('2d'), kit = createDiv(); root.className = 'hexcrawl-stage'; sheet.className = 'hexcrawl-sheet'; sheet.tabIndex = 0;
  sheet.ariaLabel = `Map of ${chart.name}. Drag to move, scroll to zoom. Arrow keys move, plus and minus zoom.${player ? '' : ' Drag the flag to move the party.'}`;
  kit.className = `hexcrawl hexcrawl-over${player ? ' player' : ''}`; fill(kit, KIT(!!worlds && !player, bridge?.button?.text)); root.append(sheet); element.replaceChildren(root); const $ = <E extends HTMLElement = HTMLElement>(q: string) => kit.querySelector<E>(q);

  /* ---------- the journey ---------- */
  const sky = new Overcast({ land: () => sheetsOf(chart), grid: L, rules, lies });
  const roster = bridge?.roster, band = roster?.followed() ?? null, journey = band ? roster.journey() : own, encounters = bridge?.encounters;
  const kept = () => { const { state, view } = journey.read(), party = state && partyOf(state); return { state: party && Number.isInteger(party.q) ? party : null, view: { ...viewOf(state), ...view } }; };
  let watched: State | null = null; // what a player's map shows
  const look = () => { const { state, view } = kept(); return { ...view, ...state ?? setOut(homeOf(chart)) }; };
  let due = 0; const soon = () => { if (!due) due = win.setTimeout(() => { due = 0; refresh(); }, 0); };
  /** Tells the plugin where the party stands. */
  const stands = () => { if (bridge && !gone()) bridge.placed(...L.hexCentre(...map.at()), false); };
  const map: FlatMap | null = player ? null : flatMap(chart, { read: kept, write: S => { journey.write(S); bridge?.wrote?.(); soon(); } }, band && { id: band.id, name: band.name }, rules, encounters, () => { soon(); stands(); }, (S, t) => sky.at(S, t), bridge?.logs, band && bridge.sheets ? given => bridge.sheets.offer(band.id, given) : undefined, almanac);
  const state = () => map ? map.state() : watched ??= look();
  // For players' screens the same question is answered by a map that writes nothing.
  const still = map ?? flatMap(chart, { read: () => ({ state: structuredClone(state()), view: {} }), write() {} }, null, rules);
  const clock = player ? null : new ClockBar(root, () => {}); root.append(kit);

  /* ---------- what lies over the picture ---------- */
  let art = artOf(style);
  let party: [number, number] = [0, 0], drawings: { d: Drawing; path: Path2D }[] = [], veil: Path2D | null = null, seen = '', ready = false;
  const spot = (q: number, r: number) => F.to(...L.hexCentre(q, r));
  const trace = (path: Path2D, points: { x: number; y: number }[], shut: boolean) => { points.forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](p.x, p.y)); if (shut) path.closePath(); };
  function refresh() {
    if (gone()) return; const S = state(); party = spot(S.q, S.r);
    const now = S.fog === false ? '' : S.seen.join(' ') || ' '; if (now !== seen) { seen = now; veil = null; if (now) { veil = new Path2D(); veil.rect(0, 0, F.width, F.height); for (const ring of ringsOf(L, new Set(S.seen))) trace(veil, ring, true); } }
    clock?.show(map, { grid: L, rules, encounters, shards, dungeons: bridge?.dungeons, art, roster, almanac, look: (x, z) => fly(...F.to(x, z)) }); $<HTMLInputElement>('#weather').checked = S.weather !== false; if (!ready) { stir(); return; } // the first sky takes a moment, and the map is there before it
    const { omen, drawn } = sky.now(S, (q, r) => still.water(q, r)); drawings = drawn().filter(d => !player || !d.hidden || S.fog === false).map(d => { const path = new Path2D(); trace(path, d.points, !!d.fill); for (const hole of d.holes ?? []) trace(path, hole, true); return { d, path }; }); clock?.omen(omen); stir();
  }
  let telling = 0; const tell = (text: string) => { const note = $('#note'); note.textContent = text; note.hidden = false; win.clearTimeout(telling); telling = win.setTimeout(() => { note.hidden = true; }, 5000); };

  /* ---------- the picture ---------- */
  let plates: Plates | null = null, screen = { width: 0, height: 0 }, dpr = 1, small = false, eye: Eye = near ?? { x: 0, y: 0, z: NEAR }, goal = eye, whole: ImageBitmap | null = null, drawing = false, frame = 0, last = 0;
  const pieces = new Map<string, { at: Piece; image: ImageBitmap }>(), ruled = state().grid !== false, device = Math.min(win.screen.width, win.screen.height) <= 640 ? 'small' : 'large', share = overview(F, ROOM[device]);
  const wanted = () => piecesIn(eye, screen, F, levelFor(eye.z * dpr, share));
  /** Draws what is missing, one piece after another, with a frame between them. */
  async function work() {
    if (drawing || !plates || !screen.width) return; drawing = true;
    try {
      for (;;) {
        const from = plates, need = wanted(), next = need.find(p => !pieces.has(named(p)));
        if (next) { const [level, a, b] = next, c = await from.piece(a * SIDE, b * SIDE, SIDE, SIDE, level, ruled), image = await createImageBitmap(c); if (gone()) { image.close(); return; } if (from !== plates) { image.close(); continue; } pieces.set(named(next), { at: next, image }); trim(need); stir(); }
        else if (!whole) { const breath = slices(); try { const c = await from.piece(0, 0, Math.ceil(F.width * share), Math.ceil(F.height * share), share, ruled, async () => { await breath(); }), image = await createImageBitmap(c); if (gone()) { image.close(); return; } if (from !== plates) { image.close(); continue; } whole = image; } finally { breath.done(); } stir(); }
        else return;
        await new Promise(done => win.setTimeout(done, 0)); if (gone()) return;
      }
    } catch (e) { console.error(e); if (!gone()) tell('A part of the map could not be drawn.'); } finally { drawing = false; }
  }
  /** Makes the picture in the style that is chosen. The former one shows until this is ready to be drawn. */
  async function restyle() {
    const mine = art, breath = slices(); let made: Plates; try { made = await platesOf(chart, async () => { await breath(); }, mine); } finally { breath.done(); } if (gone() || mine !== art) return;
    plates = made; for (const p of pieces.values()) p.image.close(); pieces.clear(); whole?.close(); whole = null; stir();
  }
  /** Lets go of the pieces that were looked at longest ago. */
  function trim(need: Piece[]) { const now = new Set(need.map(named)); for (const k of now) { const p = pieces.get(k); if (p) { pieces.delete(k); pieces.set(k, p); } } for (const [k, p] of pieces) { if (pieces.size <= Math.max(KEPT[device], now.size)) break; if (now.has(k)) break; p.image.close(); pieces.delete(k); } }

  /* ---------- drawing ---------- */
  const stir = () => { if (!frame && !gone()) frame = win.requestAnimationFrame(paint); };
  function paint(now: number) {
    frame = 0; if (gone() || !screen.width) return; const dt = Math.min(.05, (now - last) / 1000); last = now; move(dt);
    const k = eye.z * dpr, left = screen.width * dpr / 2 - eye.x * k, top = screen.height * dpr / 2 - eye.y * k, line = (v: number, from: number) => Math.round(from + v * k); // edges on whole pixels, or a seam would show between two pieces
    g.resetTransform(); g.globalAlpha = 1; g.fillStyle = TABLE[art]; g.fillRect(0, 0, sheet.width, sheet.height); g.imageSmoothingQuality = 'high';
    const [x0, y0, x1, y1] = [line(0, left), line(0, top), line(F.width, left), line(F.height, top)]; g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.fillStyle = seaOf(art); g.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (whole) g.drawImage(whole, x0, y0, x1 - x0, y1 - y0);
    const level = levelFor(k, share); for (const { at: [l, a, b], image } of [...pieces.values()].filter(p => p.at[0] <= level).sort((p, q) => p.at[0] - q.at[0])) { const own = SIDE / l, u = line(a * own, left), v = line(b * own, top), w = line((a + 1) * own, left), h = line((b + 1) * own, top); if (w > 0 && h > 0 && u < sheet.width && v < sheet.height) g.drawImage(image, u, v, w - u, h - v); }
    g.setTransform(k, 0, 0, k, left, top); g.lineJoin = g.lineCap = 'round';
    // Atlas shows the GM what players do not see at half its strength, and the colours are made for that.
    for (const { d, path } of drawings) { g.globalAlpha = d.opacity * (d.hidden && !player ? .5 : 1); if (d.fill) { g.fillStyle = d.color; g.fill(path, 'evenodd'); } else { g.strokeStyle = d.color; g.lineWidth = d.width; g.stroke(path); } }
    if (veil) { g.globalAlpha = player ? 1 : .5; g.fillStyle = FOG; g.fill(veil, 'evenodd'); } g.globalAlpha = 1;
    if (carried) { const hex = under(...carried), [cx, cy] = L.hexCentre(...hex); g.beginPath(); for (let n = 0; n < 6; n++) g.lineTo(...F.to(cx + 50 * Math.cos((n - .5) * Math.PI / 3), cy + 50 * Math.sin((n - .5) * Math.PI / 3))); g.closePath(); g.lineWidth = Math.max(4, 3 / eye.z); g.strokeStyle = artInfo(art).labelFill; g.stroke(); }
    g.restore(); flag(...carried ?? party, k, left, top); if (rest()) void work(); else stir();
  }
  /** The party's flag, as its token is in a scene. From afar it stays large enough to be seen and taken hold of. */
  const wide = () => Math.max(FLAG, 15 / eye.z);
  function flag(x: number, y: number, k: number, left: number, top: number) {
    const s = wide() / FLAG * k; g.setTransform(s, 0, 0, s, left + x * k, top + y * k); g.beginPath(); g.arc(0, 0, FLAG - 2, 0, 7); g.fillStyle = '#f7f4eb'; g.shadowColor = '#1b202a88'; g.shadowBlur = 6 * dpr; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 3; g.strokeStyle = '#36110d'; g.stroke();
    g.fillStyle = '#3b2a1c'; g.fillRect(-13, -23, 3, 47); g.fillStyle = '#8a2822'; g.beginPath(); for (const [a, b] of [[-10, -22], [20, -22], [12, -11], [20, 0], [-10, 0]]) g.lineTo(a, b); g.fill(); g.resetTransform();
  }

  /* ---------- moving about ---------- */
  const rest = () => !keys.size && goal === eye, show = (to: Eye) => { eye = goal = held(to, screen, F); stir(); }, glide = (to: Eye) => { goal = held(to, screen, F); if (calm) eye = goal; stir(); };
  const fly = (x: number, y: number) => glide({ x, y, z: Math.max(eye.z, NEAR * .6) });
  function move(dt: number) {
    let [dx, dy, nearer] = [0, 0, 0]; for (const k of keys) { const to = KEYS[k]; if (to) { dx += to[0]; dy += to[1]; } else nearer += k === '-' ? -1 : 1; }
    if (keys.size) { const by = 700 * dt / eye.z; eye = goal = held({ x: eye.x + dx * by, y: eye.y + dy * by, z: eye.z * Math.exp(nearer * 1.6 * dt) }, screen, F); return; }
    if (goal === eye) return; const t = 1 - Math.exp(-dt * 11), z = eye.z * (goal.z / eye.z) ** t, to = (a: number, b: number) => a + (b - a) * t; eye = { x: to(eye.x, goal.x), y: to(eye.y, goal.y), z };
    if (Math.hypot(goal.x - eye.x, goal.y - eye.y) * goal.z < .5 && Math.abs(goal.z / eye.z - 1) < .002) eye = goal;
  }
  const keys = new Set<string>(), fingers = new Map<number, [number, number]>(); let carried: [number, number] | null = null, grip: [number, number] = [0, 0];
  const under = (x: number, y: number) => L.hexAt(...F.from(x, y)), at = (e: MouseEvent): [number, number] => [e.offsetX, e.offsetY], onFlag = (p: [number, number]) => { const [x, y] = onScreen(eye, screen, ...party); return !player && Math.hypot(p[0] - x, p[1] - y) <= Math.max(22, wide() * eye.z); };
  const on = <K extends keyof HTMLElementEventMap>(what: K, job: (e: HTMLElementEventMap[K]) => void, how = {}) => sheet.addEventListener(what, job, { signal, ...how }), cursor = () => { sheet.classList.toggle('drag', !!fingers.size && !carried); };
  const drop = () => { carried = null; stir(); };
  on('pointerdown', e => {
    if (e.button > 1) return; const p = at(e); sheet.setPointerCapture(e.pointerId); show(eye); fingers.set(e.pointerId, p); if (fingers.size > 1) drop(); // two fingers zoom, and take nothing along
    else if (!e.button && onFlag(p)) { const [x, y] = onMap(eye, screen, ...p); grip = [x - party[0], y - party[1]]; carried = [...party]; stir(); } cursor();
  });
  on('pointermove', e => {
    const was = fingers.get(e.pointerId), p = at(e); if (!was) { sheet.classList.toggle('flag', onFlag(p)); return; }
    if (carried) { const [x, y] = onMap(eye, screen, ...p); carried = [x - grip[0], y - grip[1]]; fingers.set(e.pointerId, p); stir(); return; }
    const mid = () => { const all = [...fingers.values()].slice(0, 2), n = all.length; return { x: all.reduce((s, a) => s + a[0], 0) / n, y: all.reduce((s, a) => s + a[1], 0) / n, far: n > 1 ? Math.hypot(all[0][0] - all[1][0], all[0][1] - all[1][1]) : 0 }; };
    const a = mid(); fingers.set(e.pointerId, p); const b = mid(); eye = { ...eye, x: eye.x - (b.x - a.x) / eye.z, y: eye.y - (b.y - a.y) / eye.z }; show(a.far && b.far ? zoomed(eye, b.far / a.far, [b.x, b.y], screen, F) : eye);
  });
  const lift = (e: PointerEvent) => {
    fingers.delete(e.pointerId); cursor(); const to = carried; if (!to) return; drop(); if (e.type !== 'pointerup') return; const hex = under(...to); if (hex[0] === state().q && hex[1] === state().r) return;
    const no = map.go(...hex); if (no) tell(no); else stands(); refresh();
  };
  on('pointerup', lift); on('pointercancel', lift); on('contextmenu', e => e.preventDefault());
  on('wheel', e => { e.preventDefault(); if (carried) return; show(zoomed(eye, Math.exp(-Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode ? 30 : 1))) * .0014), at(e), screen, F)); }, { passive: false });
  on('keydown', e => { const k = e.key === '=' ? '+' : e.key.toLowerCase(); if (k === 'escape' && carried) { drop(); return; } if (!(k in KEYS) && k !== '+' && k !== '-' || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); if (!keys.size) last = performance.now(); keys.add(k); stir(); });
  win.addEventListener('keyup', e => { keys.delete(e.key === '=' ? '+' : e.key.toLowerCase()); }, { signal }); win.addEventListener('blur', () => keys.clear(), { signal }); on('blur', () => keys.clear());

  /* ---------- the tools ---------- */
  const middle = (): [number, number] => [screen.width / 2, screen.height / 2], closer = (by: number) => { const from = goal; goal = zoomed(from, by, middle(), screen, F); if (calm) eye = goal; stir(); };
  $('#zin').onclick = () => closer(1.5); $('#zout').onclick = () => closer(1 / 1.5); $('#party').onclick = () => fly(...party); $('#whole').onclick = () => glide({ x: F.width / 2, y: F.height / 2, z: farthest(screen, F) });
  const settings = $('#settings'), fold = (shut: boolean) => { kit.classList.toggle('settings', !shut); unfolded(settings, !shut); }; settings.onclick = () => fold(kit.classList.contains('settings')); tellNames($('#kit'));
  kit.addEventListener('keydown', e => { if (e.key === 'Escape' && kit.classList.contains('settings')) { fold(true); settings.focus(); } }, { signal }); element.ownerDocument.addEventListener('pointerdown', e => { if (!$('#kit').contains(e.target as Node)) fold(true); }, { capture: true, signal });
  const toWorlds = $('#worlds'); if (toWorlds) toWorlds.onclick = worlds; const other = $('#bridge'); if (other) other.onclick = bridge.button.press;
  $<HTMLInputElement>('#weather').onchange = e => { const { checked } = e.target as HTMLInputElement; if (map) map.weather(checked); else { watched = { ...state(), weather: checked }; refresh(); } };
  const styles = $<HTMLSelectElement>('#art'), lost = (e: unknown) => { console.error(e); if (!gone()) tell('The map could not be drawn.'); }; styles.value = art; styles.onchange = () => { art = artOf(styles.value); onArt?.(art); refresh(); restyle().catch(lost); };

  /* ---------- the beginning ---------- */
  const fit = () => {
    const first = !screen.width, { clientWidth: width, clientHeight: height } = root; if (!width || !height) return; screen = { width, height }; dpr = Math.min(3, win.devicePixelRatio || 1); sheet.width = Math.round(width * dpr); sheet.height = Math.round(height * dpr);
    small = width <= 640 || height <= 480; kit.classList.toggle('phone', small); clock?.fit(small); show(first && !near ? { x: party[0], y: party[1], z: NEAR } : eye);
  };
  // A moment later, so that whoever put the map there has it in hand when it hears of it. gone: also where it was closed before that.
  if (bridge) { void Promise.resolve().then(() => { if (!gone()) bridge.ready(map); }); signal.addEventListener('abort', () => bridge.gone()); }
  refresh(); const sized = new ResizeObserver(fit); sized.observe(root); fit();
  signal.addEventListener('abort', () => { sized.disconnect(); win.cancelAnimationFrame(frame); win.clearTimeout(due); win.clearTimeout(telling); map?.end(); clock?.show(null, { grid: L, rules, shards, almanac, look() {} }); whole?.close(); for (const p of pieces.values()) p.image.close(); pieces.clear(); root.remove(); });
  void (async () => {
    await restyle(); if (gone()) return;
    await new Promise(done => win.setTimeout(done, 120)); ready = true; refresh();
  })().catch(lost);
  return { eye: () => eye, heed() { if (player) { watched = null; refresh(); } }, dispose() { end.abort(); } };
}
