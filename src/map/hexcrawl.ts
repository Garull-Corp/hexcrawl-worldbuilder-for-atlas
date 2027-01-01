// Scene, hex grid, settlements, camera and travel for the 3D hexcrawl map.
import * as THREE from 'three';
import * as HEX from '../generator/hex';
import { REALMS, STYLES, kindOf, newWorld } from '../generator/world';
import { logOf, sizeOf } from '../generator/book';
import type { Title } from '../generator/book';
import { keeper, opened } from '../generator/keeper';
import type { Log } from '../generator/keeper';
import BuilderWorker from '../generator/worker?worker';
import { buildCity } from './city';
import { buildVillage } from './village';
import { Charting } from './charting';
import { SPAN, coastsBefore, cornerOf, inOrder, isCoast, ringsReady, ringsTo, sheetsOpen } from './rings';
import { askWay } from './rose';
import { camped, clock, daylight, hours as inHours, idled, longTold, owed, sailed, saveDC, spanAt, spell, stamina, walk, worn, type Walk } from './clock';
import { skyDial } from './dial';
import { stripOf } from './strip';
import { perch, type Rect, type Side } from './perch';
import { dot } from './dots';
import { banner } from './ribbon';
import { BARE, BARK, DRESS, DRESS_AT, DRESS_V, GRASS, LEAF, NEEDLE, ROCK, STONE, TILE, occlusion, surfaces } from './detail';
import { esc, fill } from './markup';
import { WEATHERED, downpour, inkOf, skyOver, veilUniforms, type Daylight } from './sky';
import { smoke, type Plume } from './smoke';
import { Quality, STEPS } from './quality';
import { Idle, arrived as still } from './idle';
import { drained } from './slices';
import { handOver } from './water';
import { readout } from './readout';
import { LANDS, LINES as TOLD, aboard, bestPace, brief as short, canGo, distance, height, hoursInto, inUnit, UNIT, many, meansOf, mid, miles, one, overland, paceEffect, type Best, type LandKind, type Means, type Rules, type Unit } from './rules';
import { PACE, byNow, effectsOf, stepTo, toldNow, waysOf } from './travelbar';
import { even, layRoads, noRoads, round, type Point } from './roads';
import { footing, frontsOver, iceOver, omenOf } from './omen';
import { clouded, effectOf, feltAt, harsh, markOf, nameOf, reach, speedIn, type Front } from './weather';
import { SHUT } from '../generator/shards';
import type { Shards } from '../generator/shards';
import type { City, Hex, MapSheet, Packed, PackedSheet, Round, Site, Spot, Tell, Things, Town, Village } from '../generator/types';
import { back as stepBack, meetStorm, stepOf, type Journey, type State } from '../party/journey';
import { SCALE, flatOf } from './bridge';
import type { Bridge, LiveMap } from './bridge';
import { ARM, DASH, LINES } from './pen';
import type { Pen } from './pen';
import type { Desk } from '../party/roster-panel';
import { markAt, shownAs, shownOn } from '../party/hexnotes';
import { stamp } from './flat';
import { drawnSign } from '../party/hexnotes-panel';
import type { HexDesk } from '../party/hexnotes-panel';
import { metOnWay, rest as rested, stay } from '../party/encounters';
import type { Met, Onward } from '../party/encounters';
import type { MeetDesk } from '../party/encounters-panel';

/** What is drawn, and how it is travelled. maps: the first is where a journey begins. lies: which hexes are on the map, all of them if nothing is said; the others are made and never shown. shards: what the GM can add to them. village, city: the data of a place that opens in 3D, fetched only when somebody goes in. adds: lets the GM add that data to a place without any, and tells whether it was done. */
export interface Land { name: string; maps: MapSheet[]; rules: Rules; unit?: Unit; lies?: (q: number, r: number) => boolean; shards?: Shards; village?(town: Town): (() => Promise<Village>) | undefined; city?(town: Town): (() => Promise<City>) | undefined; adds?(town: Town): (() => Promise<boolean>) | undefined }

/** What the map finds in its markup, by its id; whatever is not here is only an element. */
interface Parts {
  view: HTMLCanvasElement; save: HTMLDialogElement; waiting: HTMLFormElement; hours: HTMLInputElement; tlink: HTMLAnchorElement; needle: SVGSVGElement; 'pen-line': HTMLSelectElement;
  mode: HTMLButtonElement; rest: HTMLButtonElement; undo: HTMLButtonElement; short: HTMLButtonElement; long: HTMLButtonElement; wait: HTMLButtonElement; reload: HTMLButtonElement; reroll: HTMLButtonElement; dial: HTMLButtonElement; go: HTMLButtonElement; camp: HTMLButtonElement;
  tday: HTMLInputElement; tnight: HTMLInputElement; skis: HTMLInputElement; crew: HTMLInputElement; 'pen-color': HTMLInputElement; 'pen-opacity': HTMLInputElement; 'pen-width': HTMLInputElement;
  grid: HTMLInputElement; nums: HTMLInputElement; markers: HTMLInputElement; fine: HTMLInputElement; soft: HTMLInputElement; weather: HTMLInputElement; auto: HTMLInputElement; fog: HTMLInputElement;
}
/** The pictures of a sheet at one sharpness: 0 the sharpest, 2 the smallest, -1 while the sheet is still being made. */
interface Page { lvl: number; col: THREE.DataTexture; nrm: THREE.DataTexture; sdf: THREE.DataTexture }
/** What stands on a cluster of hexes. far: how many times as far off as a tree it is drawn. up: its meshes, while they are there. */
interface Stand { x: number; z: number; far: number; ball: THREE.Sphere; kinds: [string, Float32Array][]; up: THREE.InstancedMesh[] | null; seen: number }
interface Tile { t: number; m: THREE.Mesh; x: number; z: number; geo: Record<number, THREE.BufferGeometry>; ball: THREE.Sphere; n?: number }
/** A fine mesh, lent to whichever sheet is near. */
interface Patch { hgt: THREE.BufferAttribute; group: THREE.Group; tiles: Tile[]; s?: Sheet | null }
/** A region of the map, or as much of it as is charted. c: its middle. */
interface Named { name: string; keys: string[]; more?: boolean; c?: number[] }
/** A sheet of land as the page holds it. */
interface Sheet {
  sx: number; sy: number; ox: number; oz: number; H: Int16Array; shore: Int8Array; page: Page; low?: Page; sharp?: [Blob, Blob]; hexes: Hex[]; sites: Site[]; names?: Named[]; grown?: THREE.InstancedMesh[] | null; total?: number; whole?: boolean; tired?: number;
  clusters?: Packed['clusters'] | null; stands?: Stand[]; patch?: Patch | null; far?: THREE.Mesh; mat?: THREE.MeshStandardMaterial; uNrm?: { value: THREE.Texture | null }; uSdf?: { value: THREE.Texture | null };
}
/** A name on the map, a marker of the GM's, or another party. */
interface Label { el: HTMLElement; w: number; h: number; p: THREE.Vector3; pri: number; reach: number; hex?: Spot; names?: string[]; sign?: boolean; band?: boolean }
/** What another party's piece on the map carries. */
interface Tagged { label: Label }
/** A place in the list: its name, its kind, where the view goes and how near, its hex, and the hexes it is made of. */
type Listed = [name: string, kind: string, x: number, z: number, d: number, hex: Spot | null, keys?: string[]];
/** Something put into a material's shader after the piece of that name. */
interface Paint { id: string; uniforms?: Record<string, THREE.IUniform<unknown>>; head?: string; put: string[][] }
type Inner = Awaited<ReturnType<typeof buildVillage>> & Partial<Awaited<ReturnType<typeof buildCity>>>;
/** Where the camera looks, from how far, from which side and how steeply. */
interface Aim { x: number; z: number; d: number; yaw: number; tilt: number }
type Saved = State & Walk;
/** A town that has been opened. at: where its hex lies in the world. */
type Open = Inner & { flag?: THREE.Group; note?: string; at?: number[]; rain?: ReturnType<typeof downpour> };

// Runs one map inside root, which already holds its markup. Everything it starts ends with the signal; again() starts it afresh.
export async function runHexcrawl(root: HTMLElement, end: AbortSignal, again: () => void, journey: Journey, land: Land, bridge?: Bridge, party: { id: string; name: string } = null, desk?: Desk, pins?: HexDesk, meets?: MeetDesk, whose?: Title) {
const on = { signal: end }, gone = () => end.aborted;
// The map may stand in a second window of Obsidian's, whose frames count time from another start: every frame is told the one clock.
const win = root.ownerDocument.defaultView, onFrame = (f: (now: number) => void) => win.requestAnimationFrame(() => f(performance.now()));
let vw = root.clientWidth, vh = root.clientHeight; // the map fills its element, not the window
const $ = <K extends string>(id: K) => root.querySelector<K extends keyof Parts ? Parts[K] : HTMLElement>('#' + id), { maps: ATLAS, rules: BOOK, unit = 'mi', lies = () => true, shards } = land, L = HEX.latticeOf(ATLAS[0]), { hexCentre, hexAt, neighbours, num, frame: FRAME, onContinent, limit: LIMIT } = L, { key, sheetOf, clamp, mix, COLS, ROWS, HW } = HEX;
// Everything here counts in the land's own directions. Where north is at the top, or seems to be, it is turned to those of the map: with flat tops, north lies a quarter to the left of the land's own.
const NORTH = L.flat ? Math.PI / 2 : 0, EVEN = L.flat ? '1.' : '0.';
const shape = () => root.classList.toggle('phone', vw <= 640 || vh <= 480), phone = () => root.classList.contains('phone'); shape(); // a small map: narrow, or very low
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const say = (t: string, f: number) => { root.querySelector('#load small').textContent = t; root.querySelector<HTMLElement>('#load i').style.width = f * 100 + '%'; };

const N = 1025, CELL = 2000 / 1024, G = 513, gc = CELL * 2, SMALL = Math.min(vw, vh) < 600; // a sheet's cells, the ground's coarser grid, and whether this is a phone
const unkey = (k: string) => k.split(',').map(Number) as Spot;
// The known world, gathered from every sheet drawn so far.
// LAND is all that is made, HEXES as much of it as is on the map: the rest waits until its ring can be shown whole.
const LAND = new Map<string, Hex>(), HEXES = new Map<string, Hex>(), regionOf = new Map<string, string>(), roadPairs = new Set<string>(), roadHex = new Set<string>(), riverHex = new Set<string>(), canyonHex = new Set<string>(), roads = noRoads(), SHEETS: Sheet[] = [], SITES: Site[] = [], REGIONS: Named[] = [];
const exists = (q: number, r: number) => HEXES.has(key(q, r)), sheetAt = (x: number, z: number) => { const [a, b] = sheetOf(...hexAt(x, z)); return SHEETS.find(s => s.sx === a && s.sy === b); };
const bilinear = (A: ArrayLike<number>, x: number, z: number, t: { ox: number; oz: number; }) => { const u = clamp((x - t.ox + 1000) / gc, 0, G - 1.001), v = clamp((z - t.oz + 1000) / gc, 0, G - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * G + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + G] * (1 - a) + A[k + G + 1] * a) * b; };
const groundOf = (t: Sheet, x: number, z: number) => bilinear(t.H, x, z, t) / 64; // heights are kept in 64ths, on every second cell
const T = { heightAt: (x: number, z: number) => { const t = sheetAt(x, z); return t ? groundOf(t, x, z) : 0; }, sdAt: (x: number, z: number) => { const t = sheetAt(x, z); return t ? bilinear(t.shore, x, z, t) / 4 : 1; } };

/* ---------- the saved journey, and where the map begins to unroll ---------- */
// A generated world is planned in whole, every sheet of it, but charted like wild land: as the party needs it, and kept with the journey.
const seat = (m: MapSheet): Spot => m.at || [0, 0], planned = 'plan' in ATLAS[0], DRAWN = planned ? [] : ATLAS, drawn = (k: string) => DRAWN.some(m => seat(m).join() === k);
const HOME = seat(ATLAS[0]), charts = newWorld(ATLAS), home = (all => { for (const t of ['city', 'town', 'village']) { const h = all.find(h => h.town?.type === t); if (h) return h; } return all.find(h => h.t === 'plains') || all.find(h => h.t !== 'water'); })(charts.plan(...HOME).hexes); // some maps have no city, or nobody at all
const S: Saved = { q: home.q, r: home.r, t: 8, walked: 0, rested: 8, pushed: 0, still: 8, met: undefined, miles: 0, pace: 1, mode: 'foot', skis: undefined, crew: undefined, fog: true, grid: true, nums: true, markers: true, fine: !SMALL, soft: true, weather: !SMALL, auto: true, seen: [], sheets: [], v: 3, wild: 1 + Math.floor(Math.random() * 1e6), sky: 1 + Math.floor(Math.random() * 1e6) };
try { const { state: s, view } = journey.read(); Object.assign(S, { soft: view.fine ?? S.soft }, view); // soft shadows were once part of the fine detail: whoever had switched that off keeps both off
  if (s && Number.isInteger(s.q)) {
  if (!s.wild && [...(s.sheets || []), sheetOf(s.q, s.r).join()].some(k => !charts.plan(...unkey(k)))) S.wild = 0; // wild land charted before there were kinds of country stays as it was
  if (!s.v) { // saved when Galadran Shore still lay one map further east and one further south: whoever stood on it moves along
    const go = (q: number, r: number): Spot => sheetOf(q, r).join() === '2,-2' ? [q - COLS, r - ROWS] : [q, r]; [s.q, s.r] = go(s.q, s.r); s.seen = (s.seen || []).map(k => key(...go(...unkey(k)))); s.v = 2;
  }
  s.fog ??= false; // new journeys hide what is unexplored, and those begun before that go on as they were
  s.rested ??= Math.floor((s.t - 8) / 24) * 24 + 8; // saved when every day still began at 08:00
  s.still ??= s.t; // saved before hours without travel were counted
  if (!(s.v > 2)) { s.pushed = Math.max(0, Math.floor(s.walked - BOOK.day + .01)) || 0; s.v = 3; } // saved when it was hexes that were counted, not hours
  Object.assign(S, s); } } catch { /* a journey that cannot be read begins anew */ }
S.sheets = S.sheets.filter(k => LIMIT(...unkey(k)) && !drawn(k)); // a map now drawn may lie where land was once charted
// The first sheet is the drawn map the party stands on, or else the first map; it unrolls from the party's own hex.
const ashore = (hexes: Hex[]) => { hexes = hexes.filter(h => lies(h.q, h.r)); const here = hexes.find(h => h.q === S.q && h.r === S.r); if (!here) return; const by = meansOf(BOOK, S.mode, here.t === 'water' && !S.ice); S.mode = by.id; /* what it travelled by may have been taken off the list */ if (BOOK.free || by.where !== 'land' || here.t !== 'water' || S.ice) return; // the land has changed since this was saved: step ashore
  const h = hexes.filter(h => h.t !== 'water').map((h): [number, Hex] => [L.apart([h.q, h.r], [S.q, S.r]), h]).sort((a, b) => a[0] - b[0])[0]?.[1]; if (h) { Object.assign(S, { q: h.q, r: h.r }); S.seen = [...new Set([...S.seen, key(h.q, h.r), ...neighbours(h.q, h.r).filter(n => lies(...n)).map(n => key(...n))])]; } };
const START: Spot = charts.plan(...sheetOf(S.q, S.r)) ? sheetOf(S.q, S.r) : HOME; if (!S.sheets.length && START.join() !== sheetOf(S.q, S.r).join()) Object.assign(S, { q: home.q, r: home.r });
ashore(charts.plan(...START).hexes);
const FROM: Spot = sheetOf(S.q, S.r).join() === START.join() ? [S.q, S.r] : [home.q, home.r], parts: Round[] = []; let ring: (value?: unknown) => void = null;
/** Whether this land is to be kept on this device: answers what the builder asked. */
let decide: (keep: boolean) => void = () => {}, asks = () => {}, lost: (full: boolean) => void = () => {}, unsaid = false; const kept = S.sheets.slice();
const builder = (async () => {
  let W: Worker, job: { no(why: Error): void; part?(p: Round): unknown; ok(s: PackedSheet): void; tell: Tell }, asked = true; try { // the first sheet is asked for at once, before the page gets busy with its graphics
    W = new BuilderWorker(); end.addEventListener('abort', () => W.terminate());
    // Some hosts forbid workers, and say so only through an error event: wait for a sign of life before relying on it.
    await new Promise<void>((ok, no) => {
      W.onerror = e => { no(Error('no worker')); job?.no(Error(e.message)); }; W.onmessage = ({ data: d }: MessageEvent<{ up?: 1; ask?: 1; lost?: 1; full?: boolean; p?: Round; s?: PackedSheet; x?: string; t?: string; f?: number }>) => d.up ? ok() : d.ask ? (unsaid = true, asks()) : d.lost ? lost(d.full) : d.p ? job.part(d.p) : d.s ? job.ok(d.s) : d.x ? job.no(Error(d.x)) : job.tell(d.t, d.f);
      W.onmessageerror = () => job?.no(Error('the land could not be handed over')); window.setTimeout(no, 9000); decide = keep => W.postMessage({ keep }); W.postMessage({ maps: ATLAS, wild: S.wild, saved: kept, title: whose }); W.postMessage({ sx: START[0], sy: START[1], at: FROM });
    });
  } catch { W?.terminate(); const { make, decide: say } = keeper(ATLAS, S.wild, kept, whose ? logOf(whose, ATLAS, S.wild) : Promise.resolve<Log | null>(null), { ask: () => { unsaid = true; asks(); }, lost: full => lost(full) }); decide = say; const rest = () => new Promise(r => window.setTimeout(r, 12)); return (sx: number, sy: number, tell: Tell, at?: Spot, part?: (p: Round) => unknown): Promise<PackedSheet> => make(sx, sy, (t, f) => (tell(t, f), rest()), at, p => (part(p), rest())); }
  return (sx: number, sy: number, tell: Tell, at?: Spot, part?: (p: Round) => unknown) => new Promise<PackedSheet>((ok, no) => { job = { ok, no, tell, part }; if (!asked) W.postMessage({ sx, sy, at }); asked = false; });
})();
const opening = builder.then(b => b(...START, say, FROM, p => { parts.push(p); ring?.(); })), nextPart = async () => { while (!parts.length) await Promise.race([new Promise(r => ring = r), opening.then(() => { if (!parts.length) throw Error('the map ended early'); })]); return parts.shift(); };
opening.catch(() => {}); say('Unrolling the map', .03);


/* ---------- renderer and shared shader pieces ---------- */
const view = $('view');
let renderer: THREE.WebGLRenderer;
try { renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' }); }
catch { say('This browser could not start WebGL, which the 3D map needs.', 0); return; }
const FULL = Math.min(win.devicePixelRatio, 2), quality = new Quality(Math.max(1, STEPS.filter(s => FULL * s > .59).length - 1)), sharpness = () => renderer.setPixelRatio(FULL * (S.auto ? quality.scale : 1)); // never so coarse that the map cannot be read
sharpness(); const meter = readout($('perf'), renderer), idle = new Idle();
for (const what of ['pointermove', 'pointerdown', 'pointerup', 'pointerout', 'wheel', 'keydown', 'click', 'change']) root.addEventListener(what, () => idle.wake(), { ...on, capture: true, passive: true }); // whoever touches the map or its panels sees it answer at once
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 5, 12000);
const haze = scene.fog = new THREE.Fog(0x8ba0b3, 3200, 7600);

// One texel a hex: how hidden it is, and whether it has been drawn at all.
const [PAD, SILL] = cornerOf(L), CORNER = `vec2(${PAD}.5,${SILL}.5)`, LAST = SPAN - 1, fogData = new Uint8Array(SPAN * SPAN * 2), fogTex = new THREE.DataTexture(fogData, SPAN, SPAN, THREE.RGFormat), slot = (q: number, r: number) => ((r + SILL) * SPAN + q + PAD) * 2;
fogTex.unpackAlignment = 1; fogTex.needsUpdate = true;
// And what colour its water is: mostly the sea's own, but every kind of country has a cast of its own. Full strength means molten rock.
const tintData = new Uint8Array(SPAN * SPAN * 4), tintTex = new THREE.DataTexture(tintData, SPAN, SPAN, THREE.RGBAFormat); tintTex.magFilter = tintTex.minFilter = THREE.LinearFilter; tintTex.needsUpdate = true;
const digits = createEl('canvas'); digits.width = 396; digits.height = 64;
const figures = () => { const g = digits.getContext('2d'); g.clearRect(0, 0, 396, 64); g.fillStyle = '#fff'; g.font = '58px "Share Tech Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 11; i++) g.fillText(i < 10 ? String(i) : '-', i * 36 + 18, 35); }; figures();
const digTex = new THREE.CanvasTexture(digits); digTex.flipY = false; digTex.anisotropy = 8;
digits.ownerDocument.fonts?.load('40px "Share Tech Mono"').then(() => { figures(); digTex.needsUpdate = true; }).catch(() => {}); // the map does not wait for its typeface
const iceData = new Uint8Array(SPAN * SPAN), iceTex = new THREE.DataTexture(iceData, SPAN, SPAN, THREE.RedFormat); iceTex.unpackAlignment = 1; iceTex.needsUpdate = true;
const U = { uIce: { value: iceTex }, uFog: { value: fogTex }, uTint: { value: tintTex }, uDig: { value: digTex }, uHover: { value: new THREE.Vector2(-999, -999) }, uSel: { value: new THREE.Vector2(-999, -999) }, uGrid: { value: 1 }, uInk: { value: new THREE.Color(.045, .045, .025) }, uPen: { value: new THREE.Vector3(.45, 0, -1) }, uNums: { value: 1 }, uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uReach: { value: 1e6 }, uSkin: { value: surfaces() }, uFine: { value: 0 }, uTable: { value: new THREE.Color(0x7f95a9) }, ...veilUniforms() };

const DEEP = 60; // new land comes up from as far down as the table lies
const GL = `
uniform sampler2D uFog;
vec2 hexOf(vec2 p){ vec2 a=p-vec2(-930.977+${EVEN}*43.30127,-937.5); float q=(.57735027*a.x-a.y/3.)/50., r=a.y/75.; vec3 c=vec3(q,-q-r,r), n=floor(c+.5), d=abs(n-c);
  if(d.x>d.y&&d.x>d.z) n.x=-n.y-n.z; else if(d.z>=d.y) n.z=-n.x-n.y; return vec2(n.x+(n.z+${EVEN}-mod(n.z+${EVEN},2.))*.5,n.z); }
vec2 hexC(vec2 h){ return vec2(86.60254*(h.x+.5*mod(h.y+${EVEN},2.))-930.977,75.*h.y-937.5); }
vec2 cell(vec2 h){ ivec2 i=ivec2(floor(h+${CORNER})); return i.x<0||i.y<0||i.x>${LAST}||i.y>${LAST}?vec2(0.):texelFetch(uFog,i,0).rg; }
bool inMap(vec2 h){ return cell(h).g>.002; }
float up(float g){ return g*g*(3.-2.*g); } // how far a hex has come up since it was put on the map, where green goes from just over 0 to 1
float below(float g){ return ${DEEP}.*(1.-up(g)); }
float hexEdge(vec2 l){ l=abs(l); return 43.30127-max(l.x,dot(l,vec2(.5,.8660254))); }
vec2 across(vec2 l){ vec2 a=abs(l); return a.x>dot(a,vec2(.5,.8660254))?vec2(sign(l.x),0.):vec2(.5*sign(l.x),.8660254*sign(l.y)); }
// How hidden the land is at a spot, and how far it has come up.
vec2 landAt(vec2 p){ vec2 h=hexOf(p), l=p-hexC(h), c=cell(h), k=cell(hexOf(hexC(h)+across(l)*86.6)); float f=c.r, n=c.g;
  if(c.g<.002){ float m=1e9; for(int i=0;i<6;i++){ float g=float(i)*1.0471976; vec2 a=vec2(cos(g),sin(g))*86.6, e=cell(hexOf(hexC(h)+a)); float d=distance(l,a); if(e.g>.002&&d<m){ m=d; f=e.r; n=e.g; } } } // just off the edge: follow the nearest real hex
  else if(k.g>.002&&c.r>k.r) f=mix(k.r,c.r,smoothstep(0.,7.,hexEdge(l)));
  return vec2(f,n); }
float fogAt(vec2 p){ return landAt(p).x; }`;
const GLF = GL + `
uniform sampler2D uDig; uniform vec2 uHover,uSel; uniform float uGrid,uNums,uTime; uniform vec3 uInk,uPen; // uPen: half the line's width, its kind, and its opacity, or less than 0 for each surface's own
float hash2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 toMap(vec2 v){ return ${L.flat ? 'vec2(-v.y,v.x)' : 'v'}; } // as in hex.ts, and so are the numbers
vec2 printed(vec2 h){ return ${L.flat ? `vec2(${((L.first[1] + 1) * ROWS - 1).toFixed(1)}-h.y,h.x)` : 'h'}; }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
vec3 hexInk(vec3 c, vec2 p, float strong){ vec2 h=hexOf(p), l=p-hexC(h); float e=hexEdge(l), w=max(fwidth(p.x),fwidth(p.y));
  vec3 ink=vec3(.045,.045,.025);
  vec2 al=abs(l); float d=e, along=al.x>dot(al,vec2(.5,.8660254))?al.y:abs(dot(al,vec2(-.8660254,.5))); // from the middle of the nearest side
  if(uPen.y>1.5) d=length(vec2(max(${(25 - ARM).toFixed(3)}-along,0.),e)); else if(uPen.y>.5) d=length(vec2(max(abs(along-${DASH.middle.toFixed(3)})-${DASH.half.toFixed(3)},0.),e));
  c=mix(c,uInk,uGrid*(uPen.z<0.?strong:uPen.z)*(1.-smoothstep(uPen.x,uPen.x+w*1.1,d)));
  vec2 o=printed(h); float mq=o.x<-.5?1.:0., mr=o.y<-.5?1.:0., n=4.+mq+mr; vec2 t=(toMap(l)-vec2(0.,-32.5))/vec2(5.6,11.)+vec2(n*.5,.5); vec2 gx=toMap(dFdx(p))/vec2(61.6,11.), gy=toMap(dFdy(p))/vec2(61.6,11.);
  if(uNums>.5&&abs(o.y)<99.5&&t.x>0.&&t.x<n&&t.y>0.&&t.y<1.){ float i=floor(t.x)-mq, v; vec2 a=abs(o)+.5; if(i<-.5) v=10.; else if(i<.5) v=floor(a.x/10.); else if(i<1.5) v=mod(floor(a.x),10.); else { i-=2.+mr; v=i<-.5?10.:i<.5?floor(a.y/10.):mod(floor(a.y),10.); }
    c=mix(c,ink,.8*textureGrad(uDig,vec2((v+fract(t.x))/11.,t.y),gx,gy).a); }
  if(distance(h,uHover)<.1) c=mix(c,vec3(1.,.97,.85),.2);
  if(distance(h,uSel)<.1){ c=mix(c,vec3(1.,.97,.85),.12); c=mix(c,vec3(.25,.024,.015),1.-smoothstep(2.6,2.6+w,e)); c=mix(c,vec3(.93,.9,.8),(1.-smoothstep(4.2,4.2+w,e))*smoothstep(2.6,2.6+w,e)); }
  return c; }`;
// Unexplored ground lies flat as blank paper; "low" is where a thing sinks to when its hex is hidden.
// The sea is LEVEL: one sheet of it lies under many hexes, so it cannot come up with any of them.
// Trees and houses dwindle into the ground just before they are too far off to be drawn; houses hold out KEEP times as far.
const THINGS = -14, BUILT = '*1.0', LEVEL = '*0.', KEEP = '2.';
const bend = (low: number, only = '') => (sh: { vertexShader: string }) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GL + '\nvarying vec3 vW; varying float vF,vUp;' + (only === '*top' ? 'attribute float top;' : '') + (only === '*1.' ? '\n#define LAND\nattribute float hgt;' : '') + (low === THINGS ? '\nuniform vec3 uEye; uniform float uReach; attribute float skin; varying float vSkin,vRise;' + DRESS_V : ''))
    .replace('#include <project_vertex>', `vec4 mvPosition=vec4(transformed,1.);
#ifdef LAND
mvPosition.y+=hgt;
#endif
${low === THINGS ? DRESS_AT + 'vSkin=skin; vRise=transformed.y;' : ''}
#ifdef USE_INSTANCING
${low === THINGS ? `mvPosition.xyz*=1.-smoothstep(.78,1.,distance(uEye,instanceMatrix[3].xyz)/(uReach*${only === BUILT ? KEEP : '1.'}));` : ''}
mvPosition=instanceMatrix*mvPosition;
#endif
vec4 wp=modelMatrix*mvPosition; vec2 la=landAt(wp.xz); vF=la.x;${low === THINGS ? `
#ifdef USE_INSTANCING
vec2 own=cell(hexOf((modelMatrix*instanceMatrix[3]).xz)); la.y=own.r>.998?0.:own.g; // what stands comes up with its own hex. It is not there before, nor under blank paper, where it would stick out at the sides
#endif
` : ''} vUp=up(la.y); wp.y=mix(wp.y,${low.toFixed(1)},vF${only})${only === LEVEL ? '' : '-below(la.y)'};${low === THINGS ? ' if(la.y<.002) wp=vec4(0.,-900.,0.,1.);' : ''} vW=wp.xyz; mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;`)
    .replace('#include <worldpos_vertex>', 'vec4 worldPosition=wp;');
};
// What casts a shadow. Ground that is not on the map yet casts none.
const depthMat = (low: number, only: string) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uFog: U.uFog, uEye: U.uEye, uReach: U.uReach }); bend(low, only)(sh); if (only === '*1.') sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GL + '\nvarying vec3 vW;').replace('#include <map_fragment>', 'if(!inMap(hexOf(vW.xz))) discard;'); }; m.customProgramCacheKey = () => 'd' + low + only; return m; };
const material = (opts: THREE.MeshStandardMaterialParameters, low: number, frag?: Paint, only = '') => {
  const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, ...opts });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, frag?.uniforms); bend(low, only)(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLF + `\nvarying vec3 vW; varying float vF,vUp; uniform vec3 uTable; uniform sampler2D uIce; float iceAt(vec2 h){ ivec2 i=ivec2(floor(h+${CORNER})); return i.x<0||i.y<0||i.x>${LAST}||i.y>${LAST}?0.:texelFetch(uIce,i,0).r; }` + WEATHERED.head + (frag?.head || ''))
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat rime=iceAt(hexOf(vW.xz))*(1.-vF); if(rime>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.88,.95),rime*(.34+.3*smoothstep(.35,.75,vn(vW.xz*.07)*.6+vn(vW.xz*.31)*.4)));\n` + WEATHERED.white).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + WEATHERED.shade);
    for (const [a, b] of frag?.put || []) sh.fragmentShader = sh.fragmentShader.replace(`#include <${a}>`, `#include <${a}>\n${b}`);
    // New land fades in from the color of the table it comes up from. Just before the light falls on it, so that both are lit alike.
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `{ float in1=${low === THINGS ? 'vUp' : 'up(cell(hexOf(vW.xz)).g)'}; if(in1<1.){ diffuseColor.rgb=mix(uTable,diffuseColor.rgb,in1); diffuseColor.a*=in1; totalEmissiveRadiance*=in1; normal=normalize(mix((viewMatrix*vec4(0.,1.,0.,0.)).xyz,normal,in1)); } }\n#include <lights_physical_fragment>`);
  };
  m.customProgramCacheKey = () => (frag?.id || 'o') + low + only;
  return m;
};
const PAPER = 'vec3(.70,.62,.44)';

/* ---------- land, sea and the cut edge ---------- */
const tex = (data: Uint8Array | Uint16Array, fmt: THREE.PixelFormat, type: THREE.TextureDataType, srgb?: boolean) => { const n = Math.sqrt(data.length / (fmt === THREE.RedFormat ? 1 : 4)), t = new THREE.DataTexture(data, n, n, fmt, type); t.repeat.setScalar((n - 1) / n); t.offset.setScalar(.5 / n); t.magFilter = THREE.LinearFilter; t.minFilter = srgb ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = !!srgb; if (srgb) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; } t.needsUpdate = true; return t; };
// The ground's grid, which every sheet shares; only the heights differ. It is cut into 8 by 8 tiles, each drawn at every 1st, 2nd,
// 4th or 8th point as its distance asks. Round each tile hangs a skirt, so that no gap shows beside a coarser one.
const TILES = 8, TC = (G - 1) / TILES, SKIRT = 24;
const gridOf = (n: number, extra = 0) => { const c = 2000 / (n - 1), pos = new Float32Array((n * n + extra) * 3), nor = new Float32Array((n * n + extra) * 3), uv = new Float32Array((n * n + extra) * 2), used = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = i * c - 1000, z = j * c - 1000, [q, r] = hexAt(x, z); pos.set([x, 0, z], k * 3); nor[k * 3 + 1] = 1; uv.set([i / (n - 1), j / (n - 1)], k * 2); used[k] = q >= 0 && r >= 0 && q < COLS && r < ROWS ? 1 : 0; } return { pos, nor, uv, used }; };
const flat = (() => {
  const extra = TILES * TILES * 4 * (TC + 1), g = gridOf(G, extra), from = new Uint32Array(G * G + extra); let n = 0; for (; n < G * G; n++) from[n] = n;
  for (let t = 0; t < TILES * TILES; t++) for (let e = 0; e < 4; e++) for (let k = 0; k <= TC; k++, n++) { const a = (t / TILES | 0) * TC * G + t % TILES * TC + [k, TC * G + k, k * G, k * G + TC][e]; from[n] = a; for (let c = 0; c < 3; c++) { g.pos[n * 3 + c] = g.pos[a * 3 + c]; g.nor[n * 3 + c] = g.nor[a * 3 + c]; } g.uv[n * 2] = g.uv[a * 2]; g.uv[n * 2 + 1] = g.uv[a * 2 + 1]; }
  const cells: Record<string, THREE.BufferAttribute> = {}; // the triangles of tile t at stride s, worked out when first asked for
  const index = (t: number, s: number) => cells[t + ',' + s] ||= (() => {
    const ix: number[] = [], x0 = t % TILES * TC, y0 = (t / TILES | 0) * TC, any = (i: number, j: number) => { for (let b = 0; b <= s; b++) for (let a = 0; a <= s; a++) if (g.used[(y0 + j + b) * G + x0 + i + a]) return true; return false; };
    for (let j = 0; j < TC; j += s) for (let i = 0; i < TC; i += s) { if (!any(i, j)) continue; const a = (y0 + j) * G + x0 + i, b = a + s, c = a + s * G, d = c + s; (i + j) / s % 2 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
    if (ix.length) for (let e = 0; e < 4; e++) for (let k = 0; k < TC; k += s) { const a = G * G + (t * 4 + e) * (TC + 1) + k, b = a + s, A = from[a], B = from[b]; ix.push(A, a, B, B, a, b, A, B, a, B, b, a); }
    return new THREE.Uint32BufferAttribute(ix, 1);
  })();
  return { pos: new THREE.BufferAttribute(g.pos, 3), nor: new THREE.BufferAttribute(g.nor, 3), uv: new THREE.BufferAttribute(g.uv, 2), from, index };
})(), landDepth = depthMat(2, '*1.');
const R = 129, rough = (() => { const g = gridOf(R), ix: number[] = []; for (let j = 0; j < R - 1; j++) for (let i = 0; i < R - 1; i++) { const a = j * R + i, b = a + 1, c = a + R, d = c + 1; if (g.used[a] || g.used[b] || g.used[c] || g.used[d]) (i + j) % 2 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); } return { pos: new THREE.BufferAttribute(g.pos, 3), nor: new THREE.BufferAttribute(g.nor, 3), uv: new THREE.BufferAttribute(g.uv, 2), idx: new THREE.Uint32BufferAttribute(ix, 1) }; })();
// A sheet paints its own hexes, and a hair beyond them where another sheet takes over, so the join cannot gap.
const OWN = 'uniform vec2 uSheet; bool own(vec2 h){ h-=uSheet; return h.x>-.5&&h.x<21.5&&h.y>-.5&&h.y<25.5; }';
const landMat = (s: Sheet) => material({ map: s.page.col }, 2, { id: 'land', uniforms: { uNrm: s.uNrm, uSheet: { value: new THREE.Vector2(s.sx * COLS, s.sy * ROWS) } }, head: 'uniform sampler2D uNrm; uniform vec3 uEye; uniform float uReach;' + DRESS + OWN, put: [
  ['map_fragment', `vec2 mh=hexOf(vW.xz); float lap=max(.9,1.5*max(fwidth(vW.x),fwidth(vW.z))); if(!inMap(mh)) discard; if(!own(mh)){ vec2 ml=vW.xz-hexC(mh); if(hexEdge(ml)>lap||!own(hexOf(hexC(mh)+across(ml)*86.6))) discard; }
   float near=1.-smoothstep(300.,1500.,distance(cameraPosition,vW)); diffuseColor.rgb*=1.+near*((vn(vW.xz*.9)+vn(vW.xz*2.3)*.6)-.8)*.2;
   float trees=(1.-texture2D(uNrm,vMapUv).a)*smoothstep(.76,.98,distance(uEye,vW)/uReach); diffuseColor.rgb*=1.-trees*(.5+.22*(vn(vW.xz*.11)-.5)); // woods too far off for trees keep their dark
   diffuseColor.rgb=mix(diffuseColor.rgb,${PAPER}*(.93+.1*vn(vW.xz*.05)+.05*vn(vW.xz*.6)),smoothstep(.004,.08,vF)); float cut=smoothstep(.01,.1,vF)*(1.-smoothstep(.85,.97,vF)); diffuseColor.rgb*=1.-.22*cut;
   if(vW.y+below(cell(mh).g)>-.4&&cut<.5) diffuseColor.rgb=hexInk(diffuseColor.rgb,vW.xz,.55);`],
  ['normal_fragment_maps', `vec3 tn=texture2D(uNrm,vMapUv).xyz*2.-1.; normal=normalize((viewMatrix*vec4(mix(normalize(tn),vec3(0.,1.,0.),vF),0.)).xyz);
   if(uFine>.5&&vF<.99){ vec3 up=vec3(0.,1.,0.), g=vec3(1.), h=g, k=g; float rock=smoothstep(.93,.74,normalize(tn).y); // grass on the level, rock on the slopes
     vec3 a=mix((dress(up,vW,vec2(0.),${GRASS}.,1.,.55,g)+dress(up,vW.zyx,vec2(.4),${GRASS}.,2.7,.55,h))*.5,dress(up,vW,vec2(0.),${ROCK}.,1.,1.,k),rock);
     diffuseColor.rgb*=mix(vec3(1.),mix(g*.5+h*.5,k,rock),.55*(1.-vF)); normal=normalize(normal+(viewMatrix*vec4((a-up)*(1.-vF),0.)).xyz); }`],
  ['emissivemap_fragment', 'totalEmissiveRadiance+=diffuseColor.rgb*smoothstep(.05,.8,1.-sampledDiffuseColor.a)*1.5*(1.-vF);']] }, '*1.');
const BASE = -62;
const earth = new THREE.Mesh(new THREE.BufferGeometry(), material({ side: THREE.DoubleSide }, 2, { id: 'wall', put: [['map_fragment', `float s=vW.y+vn(vW.xz*.03)*14.+vn(vW.xz*.2)*2.; vec3 k=vec3(.34,.24,.13); k=mix(k,vec3(.52,.39,.22),step(.5,fract(s/19.))); k=mix(k,vec3(.22,.17,.11),step(.82,fract(s/31.))); k*=.86+.25*vn(vec2(vW.x+vW.z,vW.y*3.)*.25); diffuseColor.rgb=k;`]] }, '*top'));
earth.castShadow = true; earth.customDepthMaterial = depthMat(2, '*top');
const brim = new THREE.Mesh(new THREE.BufferGeometry(), material({ color: 0x6f8fae, transparent: true, opacity: .82, side: THREE.DoubleSide, roughness: .3 }, 0)); earth.frustumCulled = brim.frustumCulled = false; scene.add(earth, brim);
/** Upright strips: their corners, which way they face, which corners are the upper ones, and their triangles. */
type Strip = Record<'p' | 'n' | 't' | 'i', number[]>;
const rim = new Set<string>(); // the hexes that may have nothing beside them
function cutEdge() {
  const wall: Strip = { p: [], n: [], t: [], i: [] }, wet: Strip = { p: [], n: [], t: [], i: [] };
  const strip = (w: Strip, pts: number[][], nx: number, nz: number, lo: (x: number, z: number) => number, hi: (x: number, z: number) => number) => { const s = w.p.length / 3; pts.forEach(([x, z], k) => { w.p.push(x, hi(x, z), z, x, lo(x, z), z); w.n.push(nx, 0, nz, nx, 0, nz); w.t.push(1, 0); if (k) { const a = s + k * 2 - 2; w.i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }); };
  for (const k of rim) { const h = HEXES.get(k), [sx, sy] = sheetOf(h.q, h.r), t = SHEETS.find(t => t.sx === sx && t.sy === sy), [cx, cz] = hexCentre(h.q, h.r), H = (x: number, z: number) => groundOf(t, x, z); let open = false;
    for (let s = 0; s < 6; s++) {
      const a = s * Math.PI / 3, nx = Math.cos(a), nz = Math.sin(a); if (exists(...hexAt(cx + nx * 86.6, cz + nz * 86.6))) continue; open = true;
      // Kept a hair inside the hex, so each point rises and sinks with its own hex and not the one next door.
      const P = (k: number) => { const b = a + (k - .5) * Math.PI / 3; return [cx + 49.96 * Math.cos(b), cz + 49.96 * Math.sin(b)]; }, A = P(1), B = P(0), pts: number[][] = [];
      for (let k = 0; k <= 26; k++) pts.push([mix(A[0], B[0], k / 26), mix(A[1], B[1], k / 26)]);
      strip(wall, pts, nx, nz, () => BASE, H);
      if (pts.some(p => H(p[0], p[1]) < 0)) strip(wet, pts.map(p => [p[0] - nx * .4, p[1] - nz * .4]), nx, nz, (x, z) => Math.min(0, H(x, z)), () => 0);
    } if (!open) rim.delete(k); }
  for (const [m, w] of [[earth, wall], [brim, wet]] as [THREE.Mesh, typeof wall][]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(w.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(w.n, 3)); g.setAttribute('top', new THREE.Float32BufferAttribute(w.t, 1)); g.setIndex(w.i); m.geometry.dispose(); m.geometry = g; }
}
const waterFrag = (s: Sheet): Paint => ({ id: 'sea', uniforms: { uSdf: s.uSdf, uSheet: { value: new THREE.Vector2(s.sx * COLS, s.sy * ROWS) }, uAt: { value: new THREE.Vector2(s.ox, s.oz) } }, head: 'uniform sampler2D uSdf,uTint; uniform vec2 uAt;' + OWN, put: [
  ['map_fragment', `vec2 sh=hexOf(vW.xz); vec2 sc=cell(sh); if(!own(sh)||sc.g<.002||sc.g<1.&&sc.r>.5) discard; vec2 sz=vec2(textureSize(uSdf,0)); float dd=-texture2D(uSdf,((vW.xz-uAt+1000.)/2000.*(sz-1.)+.5)/sz).r; if(dd<-14.) discard;
   vec3 wc=mix(vec3(.42,.55,.62),vec3(.105,.185,.32),smoothstep(0.,120.,dd)); wc*=.93+.14*vn(vW.xz*.012+uTime*.01);
   vec2 tr=vec2(0.,(vW.z+937.5)/75.); tr.x=(vW.x+930.977)/86.60254-.25; vec4 tint=texture2D(uTint,(tr+${CORNER})/${SPAN}.); float melt=smoothstep(.62,.86,texelFetch(uTint,ivec2(floor(sh+${CORNER})),0).a);
   wc=mix(wc,pow(tint.rgb,vec3(2.2))*mix(1.25,.62,smoothstep(0.,120.,dd)),min(tint.a,.45)*(1.-melt)*(1.-smoothstep(25.,150.,dd)));
   float wob=vn(vW.xz*.05)*9.+vn(vW.xz*.16+uTime*.12)*3.; float ph=(dd+wob)/13.-uTime*.09, ln=abs(fract(ph)-.5)*13., fw=max(fwidth(dd)*1.1,.35);
   wc=mix(wc,vec3(.86,.91,.93),(1.-smoothstep(.45,.45+fw,ln))*smoothstep(58.,4.,dd)*.6); wc=mix(wc,vec3(.9,.94,.95),smoothstep(3.2,.6,dd+vn(vW.xz*.4+uTime*.3)*2.4)*.75);
   float heat=0.; if(melt>.01){ float m=vn(vW.xz*.045+uTime*.03)+.6*vn(vW.xz*.12-uTime*.05)+.25*vn(vW.xz*.4), crust=smoothstep(.95,1.2,m); vec3 lava=mix(vec3(1.,.42,.05),vec3(.75,.09,.01),smoothstep(.55,.95,m)); lava=mix(lava,vec3(.07,.035,.03),crust*.9); wc=mix(wc,lava,melt); heat=melt*(1.-crust*.92); }
   float ice=iceAt(sh)*(1.-melt)*(1.-vF); if(ice>0.){ float n1=vn(vW.xz*.035+7.), n2=vn(vW.xz*.11), far=1.-smoothstep(500.,2200.,distance(cameraPosition,vW)), cr=min(abs(vn(vW.xz*.045+3.)-.5),abs(vn(vW.xz*.03+vec2(40.,9.))-.5)); // drifts of snow on it, and cracks
     vec3 floe=mix(vec3(.19,.47,.72),vec3(.52,.75,.93),smoothstep(.3,.7,n1*.65+n2*.35)); floe=mix(floe,vec3(.07,.22,.34),(1.-smoothstep(.006,.022,cr))*far*.75); wc=mix(wc,floe,smoothstep(.1,.5,ice)); }
   diffuseColor.rgb=hexInk(wc,vW.xz,.42); diffuseColor.a=mix(mix(.62,.96,smoothstep(0.,55.,dd)),1.,max(melt,smoothstep(.1,.5,ice)));`],
  ['roughnessmap_fragment', 'roughnessFactor=mix(roughnessFactor,.5,ice);'],
  ['emissivemap_fragment', 'totalEmissiveRadiance+=diffuseColor.rgb*heat*.9*(1.-vF);'],
  ['normal_fragment_maps', `float zz=(1.-smoothstep(500.,2600.,distance(cameraPosition,vW)))*(1.-.92*smoothstep(.1,.5,ice)); vec2 q=vW.xz*.11; float e=.35, o=uTime*.35;
   float a0=vn(q+o)+vn(q*1.9-o*.8)*.5, a1=vn(q+vec2(e,0.)+o)+vn((q+vec2(e,0.))*1.9-o*.8)*.5, a2=vn(q+vec2(0.,e)+o)+vn((q+vec2(0.,e))*1.9-o*.8)*.5;
   normal=normalize((viewMatrix*vec4(normalize(vec3((a0-a1)*.5*zz,1.,(a0-a2)*.5*zz)),0.)).xyz);`]] });
const seaGeo = new THREE.PlaneGeometry(1990, 1990, 1, 1).rotateX(-Math.PI / 2);
const riverMat = material({ color: 0x86a9c0, vertexColors: true, roughness: .3, side: THREE.DoubleSide }, -4, { id: 'river', head: '', put: [['map_fragment', `if(!inMap(hexOf(vW.xz))) discard; diffuseColor.rgb*=.86+.4*vn(vW.xz*.35+uTime*.5); vec3 cool=diffuseColor.rgb;`],
  ['color_fragment', `float melt=(1.-vColor.g)*(1.-vF); diffuseColor.rgb=mix(cool,mix(vec3(1.,.4,.05),vec3(.6,.07,.01),smoothstep(.4,.9,vn(vW.xz*.2+uTime*.06))),melt);`], ['emissivemap_fragment', 'totalEmissiveRadiance+=diffuseColor.rgb*melt*.9;']] });
// Rivers: a ribbon laid in each valley, narrowing toward its spring.
function ribbon(rivers: number[][][]) {
  const p: number[] = [], ix: number[] = [], heat: number[] = [], lot = (c: number[]) => LAND.get(key(...hexAt(c[0], c[1]))), hot = new Set<number[][]>(rivers.filter(r => lot(r[r.length - 1])?.molten)); // what runs into a molten lake is molten as far up as the burning lands go
  for (const r of rivers) if (!hot.has(r) && [...hot].some(o => o.some(c => Math.hypot(c[0] - r[r.length - 1][0], c[1] - r[r.length - 1][1]) < 4))) hot.add(r);
  for (const r of rivers) { const s = p.length / 3, w = r.map(c => +(hot.has(r) && lot(c)?.land === 'lava')); w.forEach((_, i) => { const n = w.slice(Math.max(0, i - 4), i + 5), v = 1 - n.reduce((a, b) => a + b) / n.length; heat.push(1, v, v, 1, v, v); }); r.forEach((c, i) => { const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = c[2] * .62, nx = -(b[1] - a[1]) / l * w, nz = (b[0] - a[0]) / l * w;
    p.push(c[0] + nx, c[3] + .15, c[1] + nz, c[0] - nx, c[3] + .15, c[1] - nz); if (i) { const k = s + i * 2 - 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(heat, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, riverMat); m.receiveShadow = true; return m;
}
const table = new THREE.Mesh(new THREE.CircleGeometry(16000, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7f95a9, roughness: 1 })); table.position.y = BASE - 1; table.receiveShadow = true; scene.add(table);

/* ---------- trees, houses, roads: everything instanced ---------- */
// Each part is a shape, where it goes, how bright it is, and its surface if that is not the whole thing's.
const merge = (skin: number, list: [shape: THREE.BufferGeometry, at: THREE.Matrix4, shade?: number, skin?: number][]) => { const p: number[] = [], n: number[] = [], c: number[] = [], s: number[] = []; for (const [g0, m, shade = 1, own = skin] of list) { const g = g0.index ? g0.toNonIndexed() : g0.clone(); g.applyMatrix4(m); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) { c.push(shade, shade, shade); s.push(own); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('skin', new THREE.Float32BufferAttribute(s, 1)); return g; };
const at = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(sx, sy, sz));
const cone = (n: number) => new THREE.ConeGeometry(.5, 1, n), cyl = (n: number, t = .5, o = false) => new THREE.CylinderGeometry(t, .5, 1, n, 1, o), box = new THREE.BoxGeometry(1, 1, 1);
const prism = (() => { const g = new THREE.BufferGeometry(), v = [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [0, 1, -.5], [0, 1, .5]], f = [[0, 3, 5], [0, 5, 4], [1, 4, 5], [1, 5, 2], [0, 4, 1], [3, 2, 5]]; g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap(i => v[i]), 3)); g.computeVertexNormals(); return g; })();
const GEO: Record<string, THREE.BufferGeometry> = {
  fir: merge(NEEDLE, [[cone(6), at(0, .42, 0, 1, .62, 1), .82], [cone(6), at(0, .74, 0, .68, .56, .68), 1.12]]),
  bare: merge(BARK, [[cone(4), at(0, .5, 0, .16, 1, .16)], [cone(4), at(.16, .56, 0, .08, .5, .08, -.8)], [cone(4), at(-.14, .68, 0, .07, .42, .07, .85)]]),
  oak: merge(LEAF, [[cyl(5), at(0, .2, 0, .14, .4, .14), .5, BARK], [new THREE.IcosahedronGeometry(.5, 0), at(0, .6, 0, .86, .78, .86), 1.08], [new THREE.IcosahedronGeometry(.5, 0), at(.23, .45, .12, .6, .5, .6), .86], [new THREE.IcosahedronGeometry(.5, 0), at(-.2, .44, -.16, .62, .52, .62), .82]]),
  reed: merge(NEEDLE, [[cone(3), at(0, .5, 0, .11, 1, .11)], [cone(3), at(.2, .4, .08, .1, .8, .1, -.38), .9], [cone(3), at(-.2, .38, .05, .1, .76, .1, .42), 1.1], [cone(3), at(.03, .36, .24, .1, .72, .1, .15), .8], [cone(3), at(-.05, .42, -.22, .1, .84, .1, -.12)]]),
  bush: merge(LEAF, [[new THREE.IcosahedronGeometry(.5, 0), at(0, .36, 0, 1, .85, 1)]]),
  box: merge(STONE, [[box, at(0, .5, 0)]]), roof: merge(TILE, [[prism, at(0, 0, 0)]]), cyl: merge(STONE, [[cyl(10), at(0, .5, 0)]]), tip: merge(TILE, [[cone(10), at(0, .5, 0)]]), pyr: merge(STONE, [[new THREE.CylinderGeometry(.36, .7071, 1, 4).rotateY(Math.PI / 4), at(0, .5, 0)]]),
  palm: merge(NEEDLE, [[cyl(5, .32), at(0, .42, 0, .075, .84, .075), .72, BARK], ...[0, 1, 2, 3, 4, 5, 6].map((i): [THREE.BufferGeometry, THREE.Matrix4, number] => [cone(3).rotateZ(-1.95).translate(.23, -.04, 0).scale(1, .55, .3).rotateY(i * .8976), at(0, .87, 0, .95, 1, .95), i % 2 ? 1.12 : .9])]),
  shard: merge(ROCK, [[cone(5), at(0, .48, 0, .42, 1, .36, .12)], [cone(4), at(.24, .28, .06, .28, .62, .26, -.32), .85], [cone(4), at(-.2, .2, -.12, .24, .46, .22, .4), 1.12]]),
  dot: merge(BARE, [[new THREE.SphereGeometry(.5, 8, 5), at(0, 0, 0)]]),
};
// Stand-ins for the commonest trees, for when they are only a few pixels tall.
const AFAR: Record<string, THREE.BufferGeometry> = { fir: merge(NEEDLE, [[new THREE.ConeGeometry(.5, 1, 4, 1, true), at(0, .54, 0, .92, .98, .92), .95]]), oak: merge(LEAF, [[new THREE.OctahedronGeometry(.5), at(.02, .54, 0, 1.06, .98, 1.06), .96]]), bush: merge(LEAF, [[new THREE.OctahedronGeometry(.5), at(0, .36, 0, 1.08, .9, 1.08)]]) };
// Timber is told from stone by its colour. Crowns are darker below, where little of the sky gets in.
const SURFACE = { id: 'thing', head: 'varying float vSkin,vRise;' + DRESS_V + DRESS, put: [['normal_fragment_maps', `if(uFine>.5&&vSkin>-.5){ float kind=floor(vSkin+.5); if(kind==${STONE}.&&vColor.r>vColor.b*4.) kind=${BARK}.;
  normal=normalize((viewMatrix*vec4(dress(normalize(cross(dFdx(vP),dFdy(vP))),vP,vSeed,kind,1.,1.1,diffuseColor.rgb),0.)).xyz); if(kind<${BARK}.) diffuseColor.rgb*=mix(.6,1.12,smoothstep(.1,.85,vRise)); }`]] };
const built = (k: string) => /^(box|roof|cyl|tip|pyr)$/.test(k), objMat = ['', BUILT].map(o => material({ vertexColors: true, flatShading: true }, THINGS, SURFACE, o)), objDepth = ['', BUILT].map(o => depthMat(THINGS, o)), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), CO = new THREE.Color();
/* ---------- adding a sheet to the world ---------- */
const centroid = (g: Named) => { const p = g.keys.map(k => hexCentre(...unkey(k))), m = [0, 1].map(j => p.reduce((s, v) => s + v[j], 0) / p.length); return p.sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1]))[0]; };
function tinge(h: Hex) { // the banks of a molten lake reach into the hexes around it, so those count as molten too
  const i = slot(h.q, h.r) * 2, near = h.t === 'water' ? [] : neighbours(h.q, h.r).map(n => LAND.get(key(...n))), hot = h.molten || near.some(n => n?.molten) && !near.some(n => n?.t === 'water' && !n.molten);
  const c = hot ? '#f24e18' : h.land ? STYLES[h.land].water : '#5a7690'; tintData.set([1, 3, 5].map(j => parseInt(c.slice(j, j + 2), 16)), i); tintData[i + 3] = hot ? 255 : h.land && h.land !== 'lava' ? 115 : 0; tintTex.needsUpdate = true;
}
function chart(hexes: Hex[], sites: Site[]) { // this land is made; it is shown when its ring is
  for (const h of hexes) { LAND.set(key(h.q, h.r), h); tinge(h); if (h.molten) for (const n of neighbours(h.q, h.r)) { const o = LAND.get(key(...n)); if (o) tinge(o); } }
  for (const s of sites) { const k = key(s.q, s.r); standing.set(k, [...standing.get(k) ?? [], s]); } if (CENTRE) sortOut(hexes);
}
/* ---------- the rings ---------- */
// The map grows a ring of hexes at a time round the place where the party stood when it opened. A ring waits until all of it is made, so the sheets the land is made in are never seen.
const standing = new Map<string, Site[]>(), ahead: Hex[][] = [], RIPPLE = 45, RISE = 1000, rising = new Map<number, number>(); // the hexes still coming up, and since when
let CENTRE: Spot = null, ringsOf: (k: string) => number = null, spreading = 0, pending = (): string[] => [], arrived = () => {};
const sortOut = (hexes: Iterable<Hex>) => { for (const h of hexes) if (lies(h.q, h.r)) (ahead[L.apart([h.q, h.r], CENTRE)] ||= []).push(h); };
/** How far all land is made: no farther than the sheets still to come, nor than the first one has been filled in. */
const made = () => { let n = ringsReady(pending(), ringsOf); if (first.hexes.length < first.total) for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) { const h: Spot = [first.sx * COLS + q, first.sy * ROWS + r]; if (!LAND.has(key(...h))) n = Math.min(n, L.apart(h, CENTRE) - 1); } return n; };
/** Puts these hexes on the map. They come up in a second, unless there is nobody to see it. */
function bring(hexes: Hex[], still = calm || !shown || root.ownerDocument.hidden) { const now = performance.now();
  for (const h of hexes) { const k = key(h.q, h.r), i = slot(h.q, h.r); if (HEXES.has(k)) continue; HEXES.set(k, h); rim.add(k); fogData[i] = S.fog && !seen.has(k) ? 255 : 0; fogData[i + 1] = still ? 255 : 1; if (!still) rising.set(i + 1, now); const s = standing.get(k); if (s) SITES.push(...s); }
  fogTex.needsUpdate = stir = dim = true; cutEdge();
}
/** Shows the next ring, and the others after it, for as long as their land is there. at once: without a pause between them. */
function spread(atOnce = false) {
  if (spreading || !CENTRE || gone()) return; if (posing) { spreading = win.setTimeout(() => { spreading = 0; spread(); }, 200); return; }
  const far = made(), next = () => { const n = ahead.findIndex(a => a?.length); return n >= 0 && n <= far ? n : -1; }; let n = next(); if (n < 0) return;
  if (atOnce || calm || !shown || root.ownerDocument.hidden) { const all: Hex[] = []; for (; n >= 0; n = next()) all.push(...ahead[n].splice(0)); bring(all, true); } else bring(ahead[n].splice(0));
  if (next() < 0) { kindle(); arrived(); } else spreading = win.setTimeout(() => { spreading = 0; spread(); }, clamp(3000 / (Math.min(far, ahead.length) - n), RIPPLE, 160)); // a few rings take their time, many do not keep anybody waiting
}
function lore(s: Pick<PackedSheet, 'roadPaths' | 'roads' | 'riverHexes' | 'canyonHexes' | 'regions'>): Named[] { // roads, rivers, canyons and the names of regions
  layRoads(L, roads, s.roadPaths, s.roads);
  for (const k of s.riverHexes) riverHex.add(k); for (const k of s.canyonHexes) canyonHex.add(k);
  for (const p of s.roadPaths) p.forEach((h, i) => { roadHex.add(key(...h)); if (i) { roadPairs.add(key(...p[i - 1]) + '|' + key(...h)); roadPairs.add(key(...h) + '|' + key(...p[i - 1])); } });
  return s.regions.map(g => { const keys = g.hexes.filter(h => lies(...h)).map(h => key(...h)); keys.forEach(k => regionOf.set(k, g.name)); return { name: g.name, keys, more: g.more }; }).filter(g => g.keys.length);
}
/* ---------- how closely each sheet is held ---------- */
// Lazy loading, in three parts. A sheet's pictures come at three sharpnesses: the smallest always stay, the others are opened from
// their Blobs for the few sheets seen from close by, and let go again. Its ground has a rough mesh, and borrows one of a few fine,
// tiled ones when near. What stands on it is raised a cluster of 61 hexes at a time, and only as far off as a tree can be made out.
const page = (lvl: number, col: Uint8Array, nrm: Uint8Array, sdf: Uint16Array): Page => ({ lvl, col: tex(col, THREE.RGBAFormat, THREE.UnsignedByteType, true), nrm: tex(nrm, THREE.RGBAFormat, THREE.UnsignedByteType), sdf: tex(sdf, THREE.RedFormat, THREE.HalfFloatType) });
const PICS = ['col', 'nrm', 'sdf'] as const, REACH = 3.2, SHARP = [2.2, 5.5], ROOM = SMALL ? [2, 7] : [6, 20]; // in world units to a pixel; and how many sheets may be that sharp at once
function show(s: Sheet, p: Page) { const o = s.page; s.page = p; s.uNrm.value = p.nrm; s.uSdf.value = p.sdf; if (s.mat) s.mat.map = p.col; if (o && o !== s.low) for (const k of PICS) o[k].dispose(); }
async function sharpen(s: Sheet, lvl: number) {
  loading = true; try {
    const b = await opened(s.sharp[lvl]), n = [N, G][lvl], a = n * n * 4, p = page(lvl, new Uint8Array(b, 0, a), new Uint8Array(b, a, a), new Uint16Array(b, a * 2, n * n));
    for (const k of PICS) p[k].onUpdate = () => { p[k].image.data = null; }; show(s, p); // once the graphics card has it, the page's own copy can go
  } catch (e) { console.error(e); s.tired = performance.now() + 20000; } loading = false;
}
// A lost graphics context takes the sharp pictures with it. The small ones are still here; the rest is opened again.
view.addEventListener('webglcontextrestored', () => { for (const s of SHEETS) if (s.low) show(s, s.low); above?.again(); litAt = -9; light(S.t); });
const patches: Patch[] = [];
function lend(s: Sheet) { // a fine mesh for this sheet
  let p = patches.find(p => !p.s); if (!p) { p = { hgt: new THREE.BufferAttribute(new Float32Array(flat.from.length), 1), group: new THREE.Group(), tiles: [] }; patches.push(p); scene.add(p.group);
    for (let t = 0; t < TILES * TILES; t++) { if (!flat.index(t, 8).count) continue; const m = new THREE.Mesh(), w = TC * gc, x = (t % TILES + .5) * w - 1000, z = ((t / TILES | 0) + .5) * w - 1000; m.receiveShadow = m.castShadow = true; m.customDepthMaterial = landDepth; p.group.add(m); p.tiles.push({ t, m, x, z, geo: {}, ball: new THREE.Sphere(new THREE.Vector3(x, 40, z), w * .71 + 130) }); } }
  p.s = s; s.patch = p; p.group.position.set(s.ox, 0, s.oz); p.group.visible = true; if (s.far) s.far.visible = false; for (const t of p.tiles) { t.m.material = s.mat; stride(p, t, 8); } raise(s);
}
const raise = (s: Sheet) => { const h = s.patch.hgt; for (let i = 0; i < h.array.length; i++) h.array[i] = s.H[flat.from[i]] / 64 - (i < G * G ? 0 : SKIRT); h.needsUpdate = true; };
const giveBack = (s: Sheet) => { s.patch.group.visible = false; s.patch.s = null; s.patch = null; s.far.visible = true; };
function stride(p: Patch, t: Tile, n: number) { t.m.geometry = t.geo[n] ||= (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', flat.pos); g.setAttribute('normal', flat.nor); g.setAttribute('uv', flat.uv); g.setAttribute('hgt', p.hgt); g.setIndex(flat.index(t.t, n)); g.boundingSphere = t.ball; return g; })(); t.n = n; }
function lay(s: Sheet) { // the ground and water of a sheet
  s.uNrm = { value: null }; s.uSdf = { value: null }; show(s, s.page); s.mat = landMat(s);
  const sea = new THREE.Mesh(seaGeo, material({ transparent: true, roughness: .46 }, 0, waterFrag(s), LEVEL)); sea.position.set(s.ox, 0, s.oz); sea.receiveShadow = true; scene.add(sea);
}
function settleSheet(s: Sheet) { // a finished sheet can be drawn from afar
  const hgt = new Float32Array(R * R); for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) hgt[j * R + i] = s.H[(j * G + i) * 4] / 64;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', rough.pos); g.setAttribute('normal', rough.nor); g.setAttribute('uv', rough.uv); g.setAttribute('hgt', new THREE.BufferAttribute(hgt, 1)); g.setIndex(rough.idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1420);
  s.far = new THREE.Mesh(g, s.mat); s.far.position.set(s.ox, 0, s.oz); s.far.receiveShadow = s.far.castShadow = true; s.far.customDepthMaterial = landDepth; s.far.visible = !s.patch; scene.add(s.far);
  s.stands = s.clusters.flatMap(c => [false, true].map((b): Stand => ({ x: c.x, z: c.z, far: b ? +KEEP : 1, ball: new THREE.Sphere(new THREE.Vector3(c.x, 40, c.z), 460), kinds: Object.entries<Float32Array>(c.kinds).filter(([k, L]) => L.length && built(k) === b), up: null, seen: 0 }))).filter(c => c.kinds.length); s.clusters = null; s.whole = true;
}
const plant = (kinds: [string, ArrayLike<number>][], ball: THREE.Sphere) => kinds.filter(k => k[1].length).map(([k, L]) => {
  const n = L.length / 9, b = +built(k), m = new THREE.InstancedMesh(GEO[k], objMat[b], n), at = new THREE.Vector3(), sz = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const o = i * 9; m.setMatrixAt(i, M4.compose(at.set(L[o], L[o + 1], L[o + 2]), Q.setFromEuler(E.set(0, L[o + 6], L[o + 7])), sz.set(L[o + 3], L[o + 4], L[o + 5]))); m.setColorAt(i, CO.setHex(L[o + 8])); }
  m.name = k; m.castShadow = k !== 'dot'; m.receiveShadow = true; m.customDepthMaterial = objDepth[b]; m.boundingSphere = ball; scene.add(m); return m;
});
const fell = (meshes: THREE.InstancedMesh[]) => { for (const m of meshes) { scene.remove(m); m.dispose(); } };
let loading = false, behind = true, dim = false; const sight = new THREE.Frustum(), box3 = new THREE.Box3();
function tend(now: number, lens: THREE.PerspectiveCamera = camera, tall = vh * renderer.getPixelRatio()) { // looks at where the camera is, and fetches or lets go of what that asks for
  const eye = lens.position, unit = 2 * Math.tan(lens.fov * Math.PI / 360) / tall; // the size of a pixel, one unit away
  U.uEye.value.copy(eye); U.uReach.value = REACH / unit; sight.setFromProjectionMatrix(M4.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)); behind = false;
  const rank = SHEETS.map(s => { box3.min.set(s.ox - 960, -60, s.oz - 980); box3.max.set(s.ox + 960, 200, s.oz + 980); const d = box3.distanceToPoint(eye) * unit; return { s, d, u: sight.intersectsBox(box3) ? d : d * 1.5 + 1 }; }).sort((a, b) => a.u - b.u);
  rank.forEach(({ s, u }, i) => {
    if (!s.whole) { if (!s.patch) lend(s); return; } const has = s.page.lvl, near = (l: number) => i < ROOM[l] && u < SHARP[l] * (has <= l ? 1.25 : 1), want = near(0) ? 0 : near(1) ? 1 : 2;
    if (want < 2 && !s.patch) { lend(s); dim = true; } else if (want === 2 && s.patch) { giveBack(s); dim = true; }
    if (want === has) return; if (want === 2) show(s, s.low); else if (!loading && !(s.tired > now)) sharpen(s, want);
  });
  for (const p of patches) if (p.s) for (const t of p.tiles) { const u = Math.max(0, Math.hypot(p.s.ox + t.x - eye.x, eye.y, p.s.oz + t.z - eye.z) - 180) * unit, n = u < 1.9 ? 1 : u < 3.8 ? 2 : u < 7.6 ? 4 : 8; if (n !== t.n) stride(p, t, n); }
  const t0 = performance.now();
  for (const { s, d } of rank) if (s.stands) for (const c of s.stands) {
    const u = d < REACH * c.far * 1.2 ? Math.max(0, Math.hypot(c.x - eye.x, eye.y, c.z - eye.z) - 440) * unit : 1e9, seen = u < REACH * c.far * 1.2 && sight.intersectsSphere(c.ball); if (seen) c.seen = now;
    if (!c.up) { if (!seen || u > REACH * c.far) continue; if (performance.now() - t0 > 4) { behind = true; continue; } c.up = plant(c.kinds, c.ball); dim = true; }
    else if (u === 1e9 || u > REACH * c.far * 1.2 || now - c.seen > 6000) { fell(c.up); c.up = null; continue; }
    for (const m of c.up) { m.geometry = u > 1 && AFAR[m.name] || GEO[m.name]; m.castShadow = m.name !== 'dot' && u < 2.6 * c.far; }
  }
}
let shown = true, posing = false; // shown: a tab behind another has no size, and nothing is drawn for it. posing: the map's picture is being taken
function addSheet(made: PackedSheet) { const s = made as unknown as Sheet; // a finished sheet; its hexes are shown with their rings
  chart(s.hexes, s.sites); SHEETS.push(s); for (const g of lore(made)) { const o = g.more && REGIONS.find(o => o.name === g.name); if (o) o.keys.push(...g.keys); else if (!g.more || planned) REGIONS.push(g); }
  s.page = s.low = page(2, made.low.col, made.low.nrm, made.low.sdf); lay(s); settleSheet(s); scene.add(ribbon(made.rivers)); dim = true;
}
let stir = true, shaded = 0; const turning = new Map<number, number>();
/* ---------- the first sheet, laid out blank and filled in round by round ---------- */
const first: Sheet = { sx: START[0], sy: START[1], ox: START[0] * COLS * HW, oz: START[1] * ROWS * 75, H: new Int16Array(G * G), shore: new Int8Array(G * G), page: page(-1, new Uint8Array(N * N * 4), new Uint8Array(N * N * 4), new Uint16Array(N * N)), hexes: [], sites: [], names: [], grown: [], total: 1 };
SHEETS.push(first); lay(first); lend(first);
function addPart(p: Round) {
  const s = first;
  if (p.first) {
    Object.assign(s, { total: p.first.total }); REGIONS.push(...lore(p.first)); const d = p.first.sdf, o = s.page.sdf.image.data; for (let i = 0; i < d.length; i++) o[i] = THREE.DataUtils.toHalfFloat(d[i]); s.page.sdf.needsUpdate = true;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const v = clamp(d[(j * N + i) * 2] * 4, -127, 127); s.shore[j * G + i] = v > 0 ? Math.ceil(v) : Math.floor(v); } scene.add(ribbon(p.first.rivers));
  }
  if (p.rect) {
    const [x0, y0, x1, y1] = p.rect, w = x1 - x0 + 1, { col, nrm } = s.page; for (let y = y0; y <= y1; y++) { const a = (y - y0) * w * 4, k = (y * N + x0) * 4; nrm.image.data.set(p.nrm.subarray(a, a + w * 4), k); col.image.data.set(p.col.subarray(a, a + w * 4), k); }
    for (let j = Math.ceil(y0 / 2); j <= y1 / 2; j++) for (let i = Math.ceil(x0 / 2); i <= x1 / 2; i++) s.H[j * G + i] = Math.round(clamp(p.H[(j * 2 - y0) * w + i * 2 - x0], -500, 500) * 64); raise(s); nrm.needsUpdate = col.needsUpdate = true;
  }
  chart(p.hexes, p.sites); s.hexes.push(...p.hexes); s.sites.push(...p.sites); s.grown.push(...plant(Object.entries(p.kinds), new THREE.Sphere(new THREE.Vector3(s.ox, 0, s.oz), 1500)));
  dim = true; spread();
}
/** Whether the first sheet was kept on this device: then it comes in one piece, and is laid out here at once. */
async function entire() {
  const o = await Promise.race([opening.then(o => o.hexes ? o : null), new Promise<null>(r => { if (parts.length) r(null); else ring = () => r(null); })]); if (!o) return false;
  const s = first, { H, shore, sharp, clusters, hexes, sites, low } = o; Object.assign(s, { H, shore, sharp, clusters, hexes, sites, total: hexes.length }); chart(hexes, sites); REGIONS.push(...lore(o)); scene.add(ribbon(o.rivers));
  s.low = page(2, low.col, low.nrm, low.sdf); show(s, s.low); raise(s); settleSheet(s); s.grown = null; dim = true; return true;
}
// Takes in the rounds as they come, never two at once. After the last one the sheet is held like any other, and what stands on it comes and goes by the cluster.
async function unroll(each: (f: number) => void) {
  if (first.whole) return;
  while (first.hexes.length < first.total) { const p = await nextPart(), t = performance.now(); addPart(p); each(first.hexes.length / first.total); if (first.hexes.length < first.total) await new Promise(r => window.setTimeout(r, Math.max(16, (calm ? 0 : 110) - performance.now() + t))); }
  const s = first, o = await opening; Object.assign(s, { H: o.H, shore: o.shore, sharp: o.sharp, clusters: o.clusters }); s.low = page(2, o.low.col, o.low.nrm, o.low.sdf); settleSheet(s);
  behind = true; for (let i = 0; open && behind && i < 200 || i < 12; i++) await new Promise(r => window.setTimeout(r, 16)); fell(s.grown); s.grown = null; dim = true;
}

/* ---------- the party, its route, and the light ---------- */
const plain = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: .8, flatShading: true });
const pawn = new THREE.Group(), foot = new THREE.Group(), ship = new THREE.Group(), wings = new THREE.Group(); pawn.add(foot, ship, wings); scene.add(pawn); for (const g of [foot, ship, wings]) g.rotation.y = NORTH;
const part = (g: THREE.Group, geo: THREE.BufferGeometry, col: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) => { const m = new THREE.Mesh(geo, plain(col)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; g.add(m); return m; };
part(foot, cyl(20), '#f7f4eb', 0, 1, 0, 14, 2, 14); part(foot, cyl(20), '#892b21', 0, 2.4, 0, 11, 1.2, 11); part(foot, cyl(8), '#3b2a1c', 0, 16, 0, 1.2, 28, 1.2);
{ const s = new THREE.Shape([[0, 0], [15, 0], [11, -4.5], [15, -9], [0, -9]].map(p => new THREE.Vector2(...p))), f = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .8, bevelEnabled: false }), plain('#b3281a')); f.position.set(.4, 29.5, -.4); foot.add(f); }
part(ship, box, '#6b4527', 0, 1.5, 0, 20, 5, 7); part(ship, cone(4), '#6b4527', 13.5, 1.6, 0, 5, 7, 7).rotation.z = -Math.PI / 2; part(ship, cyl(8), '#3b2a1c', 0, 13, 0, 1, 24, 1); part(ship, box, '#f7f4eb', .8, 15, 0, .8, 13, 13); part(ship, box, '#b3281a', .9, 15, 0, 1, 3, 13.2);
for (const side of [1, -1]) { const s = new THREE.Shape([[0, 0], [5, 8], [15, 13], [28, 12], [24, 6], [17, 3], [15, -1], [8, -1], [6, -4]].map(p => new THREE.Vector2(...p))), m = plain('#f7f4eb'), w = new THREE.Mesh(new THREE.ShapeGeometry(s), m); m.side = THREE.DoubleSide; w.rotation.set(-1.1, 0, 0); w.position.set(side * 5, 3, 0); w.scale.x = side; w.castShadow = true; wings.add(w); }
// The other parties: the same flag, black for monsters and blue for other players.
const bands = new THREE.Group(), COLORS = { players: plain('#2b5a8c'), monsters: plain('#26241f') }; scene.add(bands);
const routeM = new THREE.InstancedMesh(new THREE.SphereGeometry(2.6, 10, 7), new THREE.MeshBasicMaterial({ color: 0xfffaf0 }), 900); routeM.count = 0; routeM.frustumCulled = false; scene.add(routeM);

/* ---------- weather and smoke ---------- */
// The fronts move with the party's clock and stand still when it does: what is seen coming leaves time to decide.
const fronted = frontsOver(ATLAS, S);
// Until all of the map is there, everything goes into making it: what only adds to its looks is off, and comes on afterwards as this device has it set.
const EXTRAS = ['fine', 'soft', 'weather', 'auto'] as const, extra = (k: typeof EXTRAS[number]) => !!complete && S[k]; let complete = 0, gathering = 0;
// The weather follows from the clock, so it is known from the start, and travel and the dial reckon with it. It is only drawn later, and gathers in a few seconds.
const GATHER = 2500, gathered = () => gathering < 1 ? fronts.map(f => ({ ...f, power: f.power * gathering })) : fronts;
let fronts: Front[] = [], driftedTo = NaN, above: ReturnType<typeof skyOver> = null, halted = '', /** Hours that weather cost on the last journey. */ delay = 0;
function drift(time: number) { if (time === driftedTo || !S.weather || !CENTRE) return; driftedTo = time; fronts = fronted(time); if (above) above.fronts = gathered(); mark(); chill(); if (!moving) omen(); else if (performance.now() - toldAt > 120) { toldAt = performance.now(); omen(pawn.position.x, pawn.position.z); } }
let toldAt = 0;
// The hexes that have weather over them, one texel each: tinted, and outlined where it ends. This lies over the clouds, or a storm would hide it.
const markData = new Uint8Array(SPAN * SPAN * 4), markTex = new THREE.DataTexture(markData, SPAN, SPAN, THREE.RGBAFormat);
function mark() { markData.fill(0); if (above) for (const { q, r, front } of reach(L, fronts).values()) { if (!exists(q, r)) continue; const c = parseInt(markOf(front).slice(1), 16); markData.set([c >> 16, c >> 8 & 255, c & 255, 255], slot(q, r) * 2); } markTex.needsUpdate = true; }
// The hexes a deep freeze has hold of, one texel each: their ground is white, and their water ice.
function chill() { let some = false; const now = S.weather ? iced.then(driftedTo) : null; if (!now?.size && !frosty) return; iceData.fill(0); now?.forEach((v, k) => { const [q, r] = unkey(k); if (!exists(q, r)) return; iceData[slot(q, r) / 2] = 90 + 165 * clamp(v); some = true; }); frosty = some; iceTex.needsUpdate = true; }
let frosty = false; const iced = iceOver(L, t => S.weather ? t === driftedTo ? fronts : fronted(t) : []), water = (q: number, r: number) => { const h = LAND.get(key(q, r)); return h?.t === 'water' && !h.molten; };
/** Whether there is ice in a hex that bears the party. */
const icy = (q: number, r: number, t = S.t) => !!S.weather && water(q, r) && iced.holds(q, r, t);
const MARKS = { uniforms: { uFog: U.uFog, uMark: { value: markTex } }, head: GL + `
uniform sampler2D uMark; vec4 markAt(vec2 h){ ivec2 i=ivec2(floor(h+${CORNER})); return i.x<0||i.y<0||i.x>${LAST}||i.y>${LAST}?vec4(0.):texelFetch(uMark,i,0); }
vec3 paint(vec3 c, vec3 p, float px){ vec2 h=hexOf(p.xz); vec4 k=markAt(h); if(k.a<.5||p.y<-4.) return c; vec2 l=p.xz-hexC(h), m=hexC(h); float rim=1e3;
  for(int i=0;i<6;i++){ float g=float(i)*1.0471976; vec2 a=vec2(cos(g),sin(g)); vec4 n=markAt(hexOf(m+a*86.6)); if(n.a<.5||distance(n.rgb,k.rgb)>.01) rim=min(rim,43.30127-dot(l,a)); }
  float w=max(1.3,px*1.5); c=mix(c,k.rgb,.13+.2*exp(-max(rim,0.)/9.)); return mix(c,k.rgb,.8*(1.-smoothstep(w,w+px*1.2,rim))); }` };
/** The storm the party is in. */
const harshHere = () => { if (!S.weather) return null; drift(S.t); const f = feltAt(L, fronts, ...hexCentre(S.q, S.r)); return f && harsh(f.front) ? f.front : null; };
// The dial shows what lies over the party. Its words, for whoever points at it, also tell what can be seen coming, and a press goes there.
let sign: { x: number; z: number; r: number } = null;
function omen(...at: number[]) {
  const el = $('dial'), [x, z] = at.length ? at : hexCentre(S.q, S.r), o = S.weather ? omenOf(L, fronts, x, z, BOOK, moving ? '' : footing(S, icy, BOOK)) : null, f = o?.front ?? null; sign = f;
  dial.weather(o?.over ? nameOf(f) : S.weather && clouded(fronts, x, z) ? 'Clouds' : 'Clear', phone());
  const text = o ? `${o.words} ${o.effect}`.trim() : '';
  if (el.title !== text) { el.title = text; $('omen').textContent = text; } el.setAttribute('aria-disabled', String(!f));
}
$('dial').onclick = () => { if (sign) { fly(sign.x, sign.z, clamp(sign.r * 6, 1300, 2400)); hold(); } };
function raiseSky() {
  if (extra('weather') && !above) above = skyOver(renderer, scene, U, SMALL, calm); else if (!S.weather) { above?.off(); above?.free(); above = null; fronts = []; chill(); } driftedTo = NaN; litAt = -9; light(S.t); omen();
}
// Hearths in every settlement, and black smoke over molten rock.
const hearths = smoke('(inMap(hexOf(spot))?fogAt(spot):1.)', GL, { uFog: U.uFog }); scene.add(hearths.mesh);
function kindle() {
  const out: Plume[] = []; for (const s of SITES) if (s.kind !== 'danger') for (let i = 0, n = { city: 7, town: 4, village: 2 }[s.kind as string]; i < n; i++) { const a = HEX.hash(s.x, s.z, i) * 6.28, d = s.rad * .7 * Math.sqrt(HEX.hash(s.x, s.z, i + 20)), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; out.push({ x, y: T.heightAt(x, z) + 8, z, size: 4 + 2 * HEX.hash(s.x, s.z, i + 40) }); }
  for (const h of HEXES.values()) if (h.molten && HEX.hash(h.q, h.r, 9) < .5) { const [x, z] = hexCentre(h.q, h.r); out.push({ x, y: 2, z, size: 17, ash: 1 }); } hearths.set(out.slice(0, 900)); mark(); chill(); // new land may lie under weather already
}

const sun = new THREE.DirectionalLight(0xffffff, 3), sky = new THREE.HemisphereLight(0xffffff, 0x888888, 1.4); sun.castShadow = true;
sun.shadow.mapSize.setScalar(SMALL ? 2048 : 4096); sun.shadow.bias = -.00025; scene.add(sun, sun.target, sky);
const DAY: [number, string, number, string, string, number, string][] = [ // hour, sun colour, strength, sky, ground bounce, sky strength, backdrop
  [0, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#27324a'], [5, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#2c3850'], [6.5, '#ffb37a', 2.0, '#b7a9b8', '#6b5a4a', 1.25, '#8f8794'], [8, '#ffe8c6', 3.3, '#cfdcec', '#9b8763', 1.45, '#8ba0b3'], [12, '#fff3dc', 3.5, '#dbe6f2', '#a8956e', 1.6, '#93a8ba'], [16, '#ffe2b0', 3.3, '#d3dbe6', '#9b8763', 1.45, '#8fa1b1'], [18.5, '#ff9a5c', 2.3, '#c3a5a8', '#6b5a4a', 1.2, '#a08a8c'], [20, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#33405a'], [24, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#27324a']];
let litAt = -9; const sunDir = new THREE.Vector3(0, 1, 0), lit = { x: 1e9, z: 0, h: 1 }, cam: Aim & { goal: Aim } = { x: 0, z: 0, d: 2300, yaw: NORTH, tilt: .86, goal: { x: 0, z: 60, d: 2050, yaw: NORTH, tilt: .98 } };
const hours = daylight(S.sky), { sunup, sundown } = hours, dayTime = (t: number) => !spanAt(t, hours).night, dial = skyDial($('dial'), hours);
// Takes the full clock, days and all, and stretches that day onto the table above, where night ends at 5 and falls at 20.
function skyAt(time: number): Daylight {
  const d = Math.floor(time / 24), h = time - d * 24, P = [[0, 0], [sunup(d), 5], [sunup(d) + 1.4, 6.5], [12, 12], [sundown(d) - 2, 18], [sundown(d), 20], [24, 24]], n = P.findIndex(p => p[0] > h), [u, v] = [P[n - 1], P[n]];
  const hour = mix(u[1], v[1], (h - u[0]) / (v[0] - u[0])), i = DAY.findIndex(d => d[0] > hour), a = DAY[i - 1], b = DAY[i], t = (hour - a[0]) / (b[0] - a[0]), c = (k: 1 | 3 | 4 | 6) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
  const day = hour > 5.7 && hour < 19.4, p = day ? (hour - 5.7) / 13.7 : .3, az = mix(.42, -3.56, p), up = day ? .34 + .62 * Math.sin(p * Math.PI) : .75;
  return { sun: c(1), power: mix(a[2], b[2], t), sky: c(3), ground: c(4), fill: mix(a[5], b[5], t), back: c(6), night: 1 - clamp((hour - 5.2) / 1.4) * clamp((20 - hour) / 1.4), dir: new THREE.Vector3(Math.cos(az) * Math.cos(up), Math.sin(up), -Math.abs(Math.sin(az)) * Math.cos(up) * .8 - .12).normalize() };
}
/** The same over the land, whose sun goes round by the map's north. */
function overLand(time: number) { const s = skyAt(time), [x, z] = L.fromMap(s.dir.x, s.dir.z); s.dir.set(x, s.dir.y, z); return s; }
function light(time: number) { idle.wake(); // the clock runs, or what is lit has changed
  const s = overLand(time); dial.time(time, s); { const d = `Day ${clock(time).day}, by ${s.night > .5 ? 'night' : 'day'}`, el = $('dial'); if (el.ariaLabel !== d) el.ariaLabel = d; } drift(time); hearths.light(s.night); above?.light(s); if (posing || Math.abs(time - litAt) < .02) return; litAt = time; shine(s); shade(true);
}
function shine(s: ReturnType<typeof skyAt>) {
  sun.color = s.sun; sun.intensity = s.power; sky.color = s.sky; sky.groundColor = s.ground; sky.intensity = s.fill; scene.background = s.back; scene.fog.color = s.back; table.material.color = U.uTable.value = s.back.clone().multiply(new THREE.Color(.62, .74, .95));
  sunDir.copy(s.dir);
}
// The shadow map covers what is in view, and is redrawn only when the view has moved on enough.
function shade(force?: boolean) {
  const h = clamp(cam.d * 1.2, 700, 5000); if (!force && Math.hypot(cam.x - lit.x, cam.z - lit.z) < lit.h * .2 && h < lit.h * 1.2 && h > lit.h * .6) return;
  Object.assign(lit, { x: cam.x, z: cam.z, h }); Object.assign(sun.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 100, far: 12000 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = h / 950;
  sun.target.position.set(cam.x, 0, cam.z); sun.position.copy(sunDir).multiplyScalar(5500).add(sun.target.position); renderer.shadowMap.needsUpdate = true;
}

// One frame of blank paper, while the first hexes are still being made, so the graphics card has everything ready for them.
{ const stand = [ribbon([[[0, 0, 1, 0], [1, 0, 1, 0]]]), ...plant([['fir', [0, -900, 0, 1, 1, 1, 0, 0, 0]], ['box', [0, -900, 0, 1, 1, 1, 0, 0, 0]]], new THREE.Sphere(new THREE.Vector3(), 2600))]; scene.add(stand[0]); renderer.setSize(vw, vh, false); camera.position.set(0, 1500, 1500); camera.lookAt(0, 0, 0); light(S.t); await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => window.setTimeout(r, 4000))]); renderer.render(scene, camera); for (const m of stand) scene.remove(m); }
if (!await entire()) addPart(await nextPart()); if (gone()) { renderer.dispose(); return; }

/* ---------- travel (by a list of means of travel, each with a speed; that list, the paces, and what each terrain allows and asks for are in rules.ts) ---------- */
// Open ground in the snow is arctic: quick to cross only for a party with skis or the like, and there is little to eat.
const bestOn = (k: LandKind, skis = S.skis) => bestPace(BOOK.lands[k].pace, k === 'arctic', !!skis);
root.classList.toggle('free', BOOK.free); root.classList.toggle('untiring', BOOK.free || BOOK.tired === 'never');
let town: Open | null = null, past: string[] = [], sel: Spot = null, route: Spot[] = null, moving = false, open = false;
const seen = new Set(S.seen), save = () => { if (gone()) return; stir = true; S.seen = [...seen]; journey.write(S); bridge?.wrote?.(); };
const look = (q: number, r: number) => { stir = true; seen.add(key(q, r)); for (const n of neighbours(q, r)) if (lies(...n)) seen.add(key(...n)); };
if (!seen.size) look(S.q, S.r);
const there = (q: number, r: number) => lies(q, r) && LAND.has(key(q, r));
if (!there(S.q, S.r)) { await unroll(f => say('Unrolling the map', f)); open = true; }
for (const [i, k] of S.sheets.entries()) while (!there(S.q, S.r)) { // back to where the party stood, however many tries it takes: it must not lose its place
  try { await grown(k, (t, f) => say(`Returning to land ${i + 1} of ${S.sheets.length}`, (i + f) / S.sheets.length)); break; }
  catch (e) {
    console.error(e); say(`Land ${i + 1} of ${S.sheets.length} could not be charted. The party is still where it was.`, i / S.sheets.length);
    const b = $('reload'); b.hidden = false; if (!gone()) await new Promise(ok => { b.onclick = ok; end.addEventListener('abort', ok); }); b.hidden = true; if (gone()) { renderer.dispose(); return; }
  }
}
if (!there(S.q, S.r)) Object.assign(S, { q: home.q, r: home.r });
{ const at = key(S.q, S.r); ashore([...LAND.values()]); if (at !== key(S.q, S.r)) look(S.q, S.r); }
// All of the map is made, the sheets first that the next ring needs. A phone, which has less room, is given what lies around the party, and more when it gets near the edge.
CENTRE = [S.q, S.r]; ringsOf = ringsTo(L, CENTRE); if (planned && !S.sheets.includes(START.join())) S.sheets.unshift(START.join());
const charted = (a: number, b: number) => SHEETS.some(s => s.sx === a && s.sy === b), saved = [...S.sheets], ALL = sheetsOpen(L, lies), wanted = !SMALL ? ALL : planned ? ATLAS.map(seat).filter(at => ALL.includes(at.join()) && Math.hypot(at[0] - START[0], at[1] - START[1]) < 1.5).map(at => at.join()) : DRAWN.map(m => seat(m).join());
let jobs = inOrder(L, wanted, saved, planned, ringsOf).filter(k => !charted(...unkey(k))); pending = () => jobs.filter(k => !charted(...unkey(k)));
sortOut(LAND.values()); spread(true);
// A drawn map goes down before any land that touches it, so that the new land is the one to give way.
async function grown(k: string, tell: Tell) {
  const [a, b] = unkey(k), has = (x: number, y: number) => SHEETS.some(s => s.sx === x && s.sy === y); if (has(a, b)) return;
  for (const at of DRAWN.map(seat)) if (!has(...at) && at.join() !== k && Math.abs(at[0] - a) < 2 && Math.abs(at[1] - b) < 2) await grown(at.join(), tell);
  addSheet(await (await builder)(a, b, tell));
}
/** Open water, which a party on foot cannot enter. Ice is as good as land. */
const wet = (q: number, r: number, t = S.t) => HEXES.get(key(q, r)).t === 'water' && !icy(q, r, t), groundIn = (h: Hex) => icy(h.q, h.r) ? 'arctic' : kindOf(h);
/** What the party travels by. */
let by: Means | null = null; const means = () => by?.id === S.mode ? by : by = meansOf(BOOK, S.mode, wet(S.q, S.r) && !S.ice), ways = (at: boolean) => BOOK.means.filter(m => canGo(m, at)).map(m => esc(m.name)).join(', ');
const byRoad = (a: Spot, b: Spot) => !BOOK.free && overland(means()) && roadPairs.has(key(...a) + '|' + key(...b));
/** The best pace over a terrain, and what makes it better, for the hex card. */
const paceLine = (k: LandKind, best: Best, road: boolean) => {
  if (best === 'half') return 'Any, at half speed' + (road && BOOK.roads !== 'none' ? ', or full speed by road' : ''); if (best === 2) return PACE[2];
  const how = [bestOn(k, true) !== best && 'with skis', road && BOOK.roads === 'fast' && 'by road'].filter(Boolean).join(' or '); return PACE[best] + (how && `, ${PACE[best + 1].toLowerCase()} ${how}`) + (road && BOOK.roads === 'clear' ? ', any by road' : '');
};
const fairHours = (a: Spot, b: Spot): number => { const h = HEXES.get(key(...b)); return hoursInto(BOOK, means(), S.pace, wet(...a), { wet: wet(...b), molten: !!h.molten, best: bestOn(groundIn(h)), road: byRoad(a, b) }); };
/** Whether weather is a matter of time at all. */
const slowing = () => !!S.weather && BOOK.weatherSlows && !BOOK.free;
/** How fast the party gets into a hex in the weather that lies over it now, as a share of what it would be without. */
const speedInto = (b: Spot) => { if (!slowing()) return 1; drift(S.t); const f = feltAt(L, fronts, ...hexCentre(...b)); return f ? speedIn(f.front, BOOK) : 1; };
const legHours = (a: Spot, b: Spot) => fairHours(a, b) / speedInto(b);
/** What keeps the party from the next hex of its way, though it was open when it set out: ice comes and goes. Ice must still hold when it gets there. */
const barred = (a: Spot, b: Spot) => { if (BOOK.free || means().where === 'air') return ''; const h = legHours(a, b); return h === Infinity ? icy(...b) ? 'The water ahead has frozen over, and the party has stopped.' : 'The ice ahead has broken up, and the party has stopped.' : means().where === 'land' && icy(...b) && wet(...b, S.t + h) ? 'The ice ahead is cracking, and the party has stopped.' : ''; };
// The quickest way. Of two that take as long, the one with fewer hexes and more road. Weather does not count: it may have moved on by the time the party would be there.
function findRoute(to: Spot) {
  const from: Spot = [S.q, S.r], goal = key(...to), cost = new Map([[key(...from), 0]]), prev = new Map<string, Spot>(), open: [number, Spot][] = [[0, from]];
  while (open.length) {
    let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
    const [c, h] = open.splice(m, 1)[0], k = key(...h); if (k === goal) break; if (c > cost.get(k)) continue;
    if (!BOOK.free && means().where === 'water' && c > 0 && !wet(...h)) continue; // a ship cannot cross land
    for (const n of neighbours(...h)) { if (!exists(...n)) continue; const d = c + fairHours(h, n) + (byRoad(h, n) ? 1e-4 : 2e-4), j = key(...n); if (d < (cost.get(j) ?? Infinity)) { cost.set(j, d); prev.set(j, h); open.push([d, n]); } }
  }
  if (!cost.has(goal)) return null;
  const path = [to]; while (key(...path[0]) !== key(...from)) path.unshift(prev.get(key(...path[0])));
  return path.length > 1 ? path : null;
}
const LONG = mid(BOOK.longName);
// Every hour goes by at the same speed, by day and by night, on the road and in camp.
const HOUR = 250;
const pass = (from: number, to: number, each?: (k: number) => void, least = 1) => calm ? null : new Promise<void>(done => { const s = performance.now(), D = Math.max(least, (to - from) * HOUR); const f = (now: number) => { const k = clamp((now - s) / D); each?.(k); light(mix(from, to, k)); k < 1 ? onFrame(f) : done(); }; onFrame(f); window.setTimeout(done, D + 1500); });
const siteAt = ([q, r]: Spot) => SITES.find(s => s.q === q && s.r === r);
const spot = (q: number, r: number): Point => { const s = siteAt([q, r]); if (s) { const a = s.kind === 'danger' ? 1.9 : 1.6; const [x, z] = L.fromMap(Math.cos(a), Math.sin(a)); return [s.x + x * s.rad * 1.55, s.z + z * s.rad * 1.55]; } return roads.stops.get(key(q, r)) || hexCentre(q, r); };
const standY = (x: number, z: number) => T.sdAt(x, z) <= 0 ? 0 : Math.max(0, T.heightAt(x, z));
const swing = (a: number[], b: number[], c: number[], d: number[]) => Array.from({ length: 10 }, (_, k) => { const t = k / 9; return [0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as Point; });
// The way along a path, a line for each hex entered. On a road it is the road itself, up to a town and round its walls; elsewhere it swings from hex to hex.
const legsOf = (path: Spot[]): Point[][] => {
  const P = path.map(h => spot(...h)), n = P.length - 1, towns = path.map(siteAt), before: Point[][] = [], after: Point[][] = [], dry = (x: number, z: number) => T.sdAt(x, z) > 0;
  const road = path.slice(1).map((b, i) => { const w = byRoad(path[i], b) && roads.ways.get(key(...path[i]) + '|' + key(...b)), on = w && w.filter(p => [towns[i], towns[i + 1]].every(s => !s || Math.hypot(p[0] - s.x, p[1] - s.z) > s.rad * 1.1)); return on && on.length ? on : null; });
  towns.forEach((s, i) => {
    if (!s) return; const from = road[i - 1]?.at(-1), to = road[i]?.[0], ring = (a: Point, b: Point) => round([s.x, s.z], a, b, dry);
    if (from && to) { const r = even(ring(from, to), 6), m = r.length >> 1; before[i] = r.slice(0, m); after[i] = r.slice(m + 1); P[i] = r[m]; } // straight past, without a stop at its gate
    else if (from) before[i] = ring(from, P[i]); else if (to) after[i] = ring(P[i], to);
  });
  return road.map((w, i) => even(w ? [P[i], ...after[i] || [], ...w, ...before[i + 1] || [], P[i + 1]] : swing(P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(n, i + 2)]), 9.6));
};
function drawRoute() { dot(routeM, !route ? [] : legsOf(route).flatMap((l, i) => l.slice(i ? 1 : 3)).map(([x, z]) => [x, Math.max(standY(x, z), S.fog ? 2 : 0) + 3.6, z])); }

/* ---------- panels ---------- */
const hidden = (q: number, r: number) => S.fog && !seen.has(key(q, r)), unseen = (q: number, r: number) => !exists(q, r) || hidden(q, r), linkOf = (i: { link?: string }): string => /^https:\/\/watabou\.github\.io\//.test(i.link || '') ? i.link : '';
const tiring = () => means().where !== 'water' && !BOOK.free && BOOK.tired !== 'never'; // a ship carries the party
let vigor = 1; // how much of its stamina the party has left, as the bar shows it
const strip = () => { const s = stripOf(vigor, phone()), svg = $('stamina').querySelector('svg'); svg.setAttribute('width', String(s.width)); svg.setAttribute('height', String(s.height)); for (const [k, d] of [['bed', s.rim], ['left', s.left], ['marks', s.marks], ['end', s.end], ['rim', s.rim]]) svg.querySelector('.' + k).setAttribute('d', d); };
const drain = (walked = S.walked) => { const none = worn({ walked }, BOOK); vigor = none ? 0 : stamina({ walked }, BOOK); root.classList.toggle('worn', none); const el = $('stamina'), v = Math.round(vigor * 100); el.ariaValueNow = String(v); el.ariaValueText = none ? 'Worn out' : v > 66 ? 'High' : v > 33 ? 'Half' : 'Low'; strip(); };
// Three buttons of the travel bar open a menu above them, one at a time. A choice, Escape or a click beside it closes it again.
const MENUS = { mode: 'ways', rest: 'rests', places: 'groups' } as const, OPENERS = ['mode', 'rest', 'places'] as const;
// On a phone the places and the tools stand on their own, and in a town the tools are in the bar that is there.
const arrange = () => { const small = phone(), put = (el: HTMLElement, home: HTMLElement, before: HTMLElement | null) => { if (el.parentElement !== home) home.insertBefore(el, before); }; put($('spots'), small ? root : $('bar'), small ? $('note') : $('undo').parentElement); put($('kit'), small ? root : root.classList.contains('town') ? $('tbar') : $('bar'), small ? $('parties') : null); };
/** back: whether the button it came from takes the keyboard again. */
function fold(back = false) { for (const k of OPENERS) { const menu = $(MENUS[k]); if (menu.hidden) continue; menu.hidden = true; $(k).ariaExpanded = 'false'; if (back) $(k).focus(); } }
function unfold(k: keyof typeof MENUS) {
  fold(); const menu = $(MENUS[k]); if (k === 'mode') fill(menu, waysOf(BOOK.means, means().id, S.pace) + effectsOf(BOOK, means(), S.pace));
  menu.hidden = false; $(k).ariaExpanded = 'true'; (menu.querySelector<HTMLElement>('[aria-pressed=true]') ?? menu.querySelector<HTMLElement>('button, summary'))?.focus();
}
let drawnRose = () => {}; // the way a shard is added counts from where the party is
function drawBar() {
  drain(); drawnRose(); $('undo').disabled = !past.length || moving; for (const k of ['short', 'long', 'wait', 'mode', 'rest'] as const) $(k).disabled = moving; if (moving) fold();
  const by = means(), told = toldNow(by, S.pace), does = by.paces ? paceEffect(BOOK, S.pace) : '', b = $('mode'); if (b.ariaLabel !== told) { b.ariaLabel = told; b.setAttribute('aria-description', does); $('by').dataset.tip = told + (does && `\n${does}`); fill(b.firstElementChild, byNow(by, S.pace)); }
  $('short').title = inHours(BOOK.short); $('long').title = longTold(S, BOOK);
}
function drawInfo() {
  const el = $('info'); el.hidden = !sel; U.uSel.value.fromArray(sel || [-999, -999]); if (!sel) { if (!phone()) el.classList.remove('more'); route = null; drawRoute(); listPlaces(); stand(); return; }
  const show = () => { // the same for land and for what nobody has charted
    if (el.dataset.of !== key(...sel)) { el.dataset.of = key(...sel); side = undefined; if (phone()) el.classList.remove('more'); } // on a phone another hex begins short again; beside its hex an open card stays open
    const more = () => { const b = $('more'), all = el.classList.contains('more'); b.textContent = all ? 'Less' : 'Details'; b.ariaExpanded = String(all); surveyed = 0; stand(); }; more();
    $('more').onclick = () => { el.classList.toggle('more'); more(); if (!phone()) $('close').focus({ preventScroll: true }); };
    $('close').onclick = () => { if (phone()) { sel = null; drawInfo(); view.focus({ preventScroll: true }); return; } el.classList.remove('more'); more(); $('more').focus({ preventScroll: true }); };
  };
  if (!exists(...sel)) {
    const k = sheetOf(...sel).join(), busy = jobs.includes(k) || there(...sel), rest = missing(k); route = null; drawRoute(); listPlaces();
    const act = `<div class="act go"><button class="hexbtn main" id="chart" ${busy && !charting.stuck ? 'disabled' : ''}>${busy ? charting.stuck ? 'Try again' : 'Charting…' : onContinent(...unkey(k)) ? 'Chart this land' : 'Chart this coast'}</button><button class="hexbtn" id="more"></button></div>`; el.classList.add('wild');
    fill(el, `<button id="close" aria-label="Close">×</button><h2>Uncharted</h2><p class="where">Hex ${num(...sel)}</p><p class="tag">${busy ? charting.stuck ? 'The land before this one could not be charted.' : 'This land is still being charted.' : onContinent(...unkey(k)) ? 'Nobody has mapped this land yet.' : 'The continent ends around here.'}</p>${act}<div class="body"><p class="first">${busy ? charting.stuck ? 'The land before this one could not be charted, and it waits for that.' : 'This land is still being charted. It shows once all the land nearer to where the party began is there.' : onContinent(...unkey(k)) ? `Nobody has mapped this land yet. It is about ${(m => m < 20 ? m : Math.round(m / 10) * 10)(inUnit(unit, miles(BOOK, COLS)))} ${UNIT[unit]} across, and it will join what you already know.` : 'The continent ends around here. Beyond a last stretch of coast there is only open sea.'}</p><div class="act other">${rest.length > 1 ? `<button class="hexbtn" id="between">${PARTLY ? 'Chart the rest' : 'Chart the whole continent'}</button>` : ''}</div></div>`);
    show(); $('chart').onclick = () => { if (busy) retry(); else ask(k); drawInfo(); }; if ($('between')) $('between').onclick = () => { rest.forEach(ask); drawInfo(); }; return;
  }
  const [q, r] = sel, h = HEXES.get(key(q, r)), ice = icy(q, r), kind = groundIn(h), best = bestOn(kind), here = q === S.q && r === S.r, hid = hidden(q, r), place = h.town || h.danger, reg = regionOf.get(key(q, r)), link = place && (h.town || !root.classList.contains('player')) && linkOf(place); // a dungeon's map tells its secrets: only the GM gets it
  route = here || moving ? null : findRoute(sel); drawRoute();
  const [x, z] = hexCentre(q, r), ft = Math.max(0, T.heightAt(x, z) * 110);
  let trip: string, brief = '', soon = '', far = false; el.classList.remove('wild'); // far: more than the party can do today without a save. brief: what a phone shows of it at first
  const late = delay * 60 >= 1 ? `The weather cost the party ${spell(delay)}.` : '';
  if (here) trip = `The party is here.${late && ` ${late}`}`;
  else if (!route) trip = means().where === 'water' && icy(S.q, S.r) ? 'The ice holds the ship fast. The party can go on foot, or wait for the thaw.' : means().where === 'water' ? 'No way there by water. The party can sail water hexes and land at the shore.' : h.molten ? 'Molten rock. Only those who fly can cross it.' : h.t === 'water' && !ice && !canGo(means(), true) ? `Open water.${(by => by && ` It can be crossed by other means of travel: ${by}.`)(ways(true))}` : means().where === 'both' ? 'No way there.' : 'No way there over land.';
  else {
    const legs = route.slice(1).map((b, i) => legHours(route[i], b)), hrs = legs.reduce((a, b) => a + b), wait = hrs - route.slice(1).reduce((n, b, i) => n + fairHours(route[i], b), 0), on = walk(S, legs, false, BOOK), dawn = () => clock(walk(S, legs, true, BOOK).t).day; far = tiring() && (BOOK.tired === 'rest' ? worn(walk(S, legs.slice(0, -1), false, BOOK), BOOK) : on.pushed > S.pushed); brief = `${distance(unit, miles(BOOK, legs.length))}${BOOK.free ? '' : `, ${spell(hrs)}`}`;
    soon = BOOK.free ? 'No time goes by' : far ? 'Too far for one day' : `Arrive on day ${clock(S.t + hrs).day}`; trip = `<b>${brief}</b><br>${legs.length} hex${legs.length > 1 ? 'es' : ''}.${BOOK.free ? ' No time goes by.' : far ? `${BOOK.tired === 'rest' ? `<br>Too far without ${esc(one(LONG))}.` : `<br>Straight on: day ${clock(on.t).day}, with ${esc(many(BOOK.check))} up to ${esc(BOOK.target)} ${saveDC({ pushed: on.pushed - 1 }, BOOK)}.`}<br>With ${esc(many(LONG))}: day ${dawn()}.` : ` Arrive on day ${clock(S.t + hrs).day}.`}${wait * 60 >= 1 ? `<br>${spell(wait)} of it is due to the weather${legs.length > 1 ? ' as it lies now, which can change on the way' : ''}.` : ''}`;
  }
  // The tag says it in a few words: how far it is or why the party cannot go, and whether somebody or something is there.
  const why = trip.split('.')[0], count = (n: number, what: string, all: string) => n ? `${n} ${n > 1 ? all : what}` : '', about = [count(desk?.parties().filter(p => !p.here && p.at[0] === q && p.at[1] === r).length, here ? 'other party' : 'party', here ? 'other parties' : 'parties'), count(pins && !hid ? pins.notes().filter(n => n.at[0] === q && n.at[1] === r).length : 0, 'note', 'notes')].filter(Boolean).join(' and ');
  const tag = `<b>${halted || brief || why}</b>${[!halted && (soon || /^(Open water|Molten rock)$/.test(why) && 'No way there'), about && `${about} here`].filter(Boolean).join('<br>')}`;
  const felt = S.weather && feltAt(L, fronts, x, z);
  const marks = [roadHex.has(key(q, r)) && 'road', riverHex.has(key(q, r)) && 'river on its edge', canyonHex.has(key(q, r)) && 'canyon'].filter(Boolean).join(', ');
  const goes = `${route ? '<button class="hexbtn main" id="go">Travel here</button>' : ''}<button class="hexbtn" id="more"></button>`;
  const other = `${far ? `<button class="hexbtn" id="camp">Travel with ${esc(many(LONG))}</button>` : ''}${h.town && !hid && (land.village?.(h.town) || land.city?.(h.town)) ? `<button class="hexbtn" id="enter">Open ${h.town.type} map</button>` : link && !hid ? `<a class="hexbtn" href="${esc(link)}" target="_blank" rel="noopener">${h.town ? `Open ${h.town.type} map` : 'Open dungeon map'}</a>` : ''}${h.town && !hid && land.adds?.(h.town) ? '<button class="hexbtn" id="add3d">Add 3D map</button>' : ''}${S.fog ? `<button class="hexbtn" id="veil">${hid ? 'Reveal hex' : 'Hide hex'}</button>` : ''}`;
  fill(el, `<button id="close" aria-label="Close">×</button><h2>${hid ? 'Unexplored' : esc(place ? place.name : h.rocks ? 'Sea rocks' : ice ? 'Frozen water' : LANDS[kind])}</h2><p class="where">Hex ${num(q, r)}${!hid ? onMap(q, r) : ''}${!hid && reg ? ', ' + esc(reg) : ''}</p><p class="brief">${halted || brief || trip}</p><p class="tag">${tag}</p><div class="act go${route ? '' : ' none'}">${goes}</div><div class="body">` +
    (!hid && place ? `<p class="first">${esc(h.town ? h.town.info.replace(/happyness/g, 'happiness') : `A dangerous site.${link ? ' Its dungeon map is ready to open.' : ''}`)}</p>` : '') +
    `<div id="trip" class="first">${halted ? `<strong>${halted}</strong>${late && ` ${late}`}<br>` : ''}${trip}</div>${desk ? desk.lines(q, r) : ''}<div class="act other">${other}</div>${pins && !hid ? '<section class="hexnotes"></section>' : ''}` +
    (hid ? '' : (facts => facts && `<dl>${facts}</dl>`)(`${felt ? `<dt>Weather</dt><dd>${nameOf(felt.front)}${(v => v < 1 ? `, travel at ${+(v * 100).toFixed(1)}% speed` : '')(speedIn(felt.front, BOOK))}</dd>` : ''}${h.land && h.t !== 'water' ? `<dt>Country</dt><dd>${REALMS[h.land].title}</dd>` : ''}${place ? `<dt>Terrain</dt><dd>${LANDS[kind]}</dd>` : ''}${h.t !== 'water' ? `<dt>Height</dt><dd>about ${height(unit, ft)}</dd>` : ''}${h.t !== 'water' || ice ? `${BOOK.terrain && !BOOK.free ? `<dt>Best pace</dt><dd>${paceLine(kind, best, roadHex.has(key(q, r)))}</dd>` : ''}` : ''}${marks ? `<dt>Features</dt><dd>${marks}</dd>` : ''}${BOOK.lines ? Object.entries(TOLD).map(([k, name]) => (text => text && `<dt>${name}</dt><dd>${esc(text)}</dd>`)(BOOK.lands[kind][k as keyof typeof TOLD].trim())).join('') : ''}`)) + '</div>');
  listPlaces(); if ($('go')) $('go').onclick = () => travel(false); if ($('camp')) $('camp').onclick = () => travel(true); if ($('enter')) $('enter').onclick = () => enter(h); if ($('add3d')) $('add3d').onclick = () => void land.adds(h.town)().then(yes => { if (!yes || gone()) return; drawInfo(); void enter(h); });
  const notes = el.querySelector<HTMLElement>('.hexnotes'); if (notes) pins.fill(notes, sel);
  show(); el.querySelectorAll('[data-party]').forEach((b: HTMLElement) => b.onclick = () => desk.openParty(b.dataset.party));
  if ($('veil')) $('veil').onclick = () => { hid ? seen.add(key(q, r)) : seen.delete(key(q, r)); save(); drawInfo(); $('veil')?.focus(); };
}
// The tag and the card stand beside their hex and follow it. What else lies on the map is only measured a few times a second.
let surveyed = 0, clear: Rect[] = [], room: Rect = null, sized = { w: 0, h: 0 }, side: Side | undefined, away = false;
const OTHERS = ['dial', 'stamina', 'ribbon', 'places', 'groups', 'note', 'keepland', 'met', 'bar', 'ways', 'rests', 'settings', 'layers', 'tools'] as const;
function survey() {
  const o = root.getBoundingClientRect(), el = $('info'), head = parseFloat(win.getComputedStyle(root).getPropertyValue('--head')) || 0; surveyed = performance.now();
  clear = [...OTHERS.map(k => $(k)), ...root.closest('.hexcrawl-stage')?.querySelectorAll('.hexcrawl-flip') ?? []].map(e => e.getBoundingClientRect()).filter(b => b.width && b.height).map(b => ({ left: b.left - o.left, top: b.top - o.top, right: b.right - o.left, bottom: b.bottom - o.top }));
  room = { left: 8, top: head + 8, right: vw - 8, bottom: vh - 8 }; sized = { w: el.offsetWidth, h: el.offsetHeight };
}
function stand() {
  const el = $('info'), tip = $('tip'); away = false; if (!sel || phone() || town) { el.style.transform = el.style.visibility = ''; tip.hidden = true; side = undefined; return; }
  if (performance.now() - surveyed > 250) survey(); const [cx, cz] = hexCentre(...sel), v = new THREE.Vector3(), on = (x: number, y: number, z: number): Point => { v.set(x, y, z).project(camera); return [(v.x * .5 + .5) * vw, (.5 - v.y * .5) * vh]; };
  const ground = (x: number, z: number) => hidden(...sel) ? 2 : standY(x, z), [mx, my] = on(cx, ground(cx, cz), cz), behind = v.z > 1, rim = [0, 1, 2, 3, 4, 5].map(i => { const a = (i + .5) * Math.PI / 3, x = cx + Math.cos(a) * 50, z = cz + Math.sin(a) * 50; return on(x, ground(x, z), z); });
  const near = (v: number, m: number) => clamp(v, m - 110, m + 110), xs = rim.map(p => near(p[0], mx)), ys = rim.map(p => near(p[1], my)), hex: Rect = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }; // of a hex that fills the map, the middle
  const open = el.classList.contains('more'), out = behind || hex.right < 0 || hex.left > vw || hex.bottom < room.top || hex.top > vh; away = out && !open && !halted; el.style.visibility = away ? 'hidden' : ''; if (away) { tip.hidden = true; return; }
  const party = on(pawn.position.x, pawn.position.y, pawn.position.z), seen = v.z < 1 && (moving || !(sel[0] === S.q && sel[1] === S.r)), left = seen && party[0] > mx; // the card stands on the side away from the party, and so from the route
  const at = perch(sized, hex, open ? left ? ['left', 'right', 'above', 'below'] : ['right', 'left', 'above', 'below'] : ['above', 'below', 'right', 'left'], room, seen ? [...clear, { left: party[0] - 20, right: party[0] + 32, top: party[1] - 44, bottom: party[1] + 6, light: true }] : clear, side); side = at.side;
  el.style.transform = `translate(${Math.round(at.x)}px,${Math.round(at.y)}px)`; tip.hidden = !at.tip || out; if (!at.tip) return;
  const [dx, dy, turn] = { above: [0, 6, 0], below: [0, -6, 180], right: [-6, 0, 90], left: [6, 0, -90] }[at.side]; tip.style.transform = `translate(${Math.round(at.tip[0] + dx) - 14}px,${Math.round(at.tip[1] + dy) - 8}px) rotate(${turn}deg)`;
}
// On a further map, also give the number printed on the original drawing.
const onMap = (q: number, r: number) => { const [a, b] = sheetOf(q, r), m = DRAWN.find(m => m.at && m.at[0] === a && m.at[1] === b); return m ? ` (${num(q + (L.first[0] - a) * COLS, r + (L.first[1] - b) * ROWS)} on ${esc(m.name)})` : ''; };
const kindName = (s: Site) => s.kind === 'danger' ? 'Dungeon' : s.kind[0].toUpperCase() + s.kind.slice(1);
let places: Listed[] = [];
const gather = () => { for (const g of REGIONS) g.c ||= centroid(g); const by = (a: Listed, b: Listed) => a[0] < b[0] ? -1 : 1; places = [...(SHEETS.length > 1 ? DRAWN.flatMap((m): Listed[] => { const [a, b] = m.at || [0, 0], s = SHEETS.find(s => s.sx === a && s.sy === b); return s ? [[m.name, 'Map', s.ox, s.oz, 2050, null, s.hexes.map(h => key(h.q, h.r))]] : []; }) : []), ...SITES.map((s): Listed => [s.name, kindName(s), s.x, s.z, 430, [s.q, s.r]]).sort(by), ...REGIONS.map((g): Listed => [g.name, 'Region', ...g.c as Point, 900 + g.keys.length * 3, null, g.keys]).sort(by)]; };
gather();
const GROUPS = { Cities: 'City', Towns: 'Town', Villages: 'Village', 'Points of interest': 'Dungeon', Regions: 'Region', Maps: 'Map' };
const listPlaces = () => {
  const el: HTMLElement = $('groups'), on = places.map(p => !(p[5] ? unseen(...p[5]) : p[6].filter(k => !unseen(...unkey(k))).length < 3)), is = on.map((v, i) => v ? places[i][0] : '').join('|'); if (el.dataset.on === is) return; el.dataset.on = is;
  const open = new Set([...el.querySelectorAll<HTMLElement>('details[open]')].map(d => d.dataset.group));
  fill(el, Object.entries(GROUPS).map(([name, kind]) => { const own = places.map((p, i): [Listed, number] => [p, i]).filter(([p, i]) => on[i] && p[1] === kind); return own.length ? `<details data-group="${name}" ${open.has(name) ? 'open' : ''}><summary>${name}<span>${own.length}</span></summary><ul>${own.map(([p, i]) => `<li><button data-i="${i}">${esc(p[0])}${kind === 'Dungeon' ? `<span>${kind}</span>` : ''}</button></li>`).join('')}</ul></details>` : ''; }).join(''));
};
$('groups').onclick = e => { const b = (e.target as Element).closest('button'); if (!b) return; const [, , x, z, d, h] = places[b.dataset.i as unknown as number]; fold(); shut(); fly(x, z, d); if (h) { sel = h; drawInfo(); } };

/* ---------- what opens and closes ---------- */
// On a phone the places, the travel bar and the settings are sheets over the map, of which one is open at a time.
const turn = (which: 'travel' | 'settings', on: boolean) => { if (which === 'travel') fold(); root.classList.toggle(which, on); $(which).ariaExpanded = String(on); };
const shut = (but = '') => { if (!phone()) return; if (but !== 'places') fold(); for (const k of ['travel', 'settings'] as const) if (but !== k) turn(k, false); };
for (const k of ['travel', 'settings'] as const) $(k).onclick = () => { const on = !root.classList.contains(k); shut(k); turn(k, on); };
for (const k of OPENERS) $(k).onclick = () => { if (!$(MENUS[k]).hidden) { fold(true); return; } if (k === 'places') shut(k); unfold(k); };
const within = (at: EventTarget | null) => (at as Element | null)?.closest?.('.pick');
win.addEventListener('pointerdown', e => { if (!within(e.target)) fold(); }, on);
root.addEventListener('focusout', e => { const open = root.querySelector('.menu:not([hidden])'); if (open && e.relatedTarget && within(open) !== within(e.relatedTarget)) fold(); }); // the menu just opened may take the keyboard from the other button
$('rests').addEventListener('click', () => fold(true), true);
root.addEventListener('keydown', e => {
  const b = e.target as HTMLElement, menu = within(b)?.querySelector<HTMLElement>('.menu'); if (!menu || menu.hidden) return;
  if (e.key === 'Escape') { fold(true); e.preventDefault(); e.stopPropagation(); return; } if (menu === $('groups')) return;
  const rows = [...menu.children].map(r => r.matches('button') ? [r as HTMLElement] : [...r.querySelectorAll('button')]), at = (x: HTMLElement) => Number(x.dataset.at ?? 1), row = rows.findIndex(r => r.includes(b)); if (row < 0) return;
  const to = stepTo(e.key, { row, at: at(b) }, rows.map(r => r.map(at))); if (to) { rows[to.row].find(x => at(x) === to.at).focus(); e.preventDefault(); }
});

/* ---------- new land ---------- */
const beside = (a: number, b: number) => SHEETS.some(s => Math.abs(s.sx - a) < 2 && Math.abs(s.sy - b) < 2);
const wayTo = (a: number, b: number) => { const p = sheetOf(S.q, S.r), [x, y] = L.toMap(a - p[0], b - p[1]), v = (y < 0 ? 'north' : y > 0 ? 'south' : '') + (x < 0 ? 'west' : x > 0 ? 'east' : ''); return v ? 'to the ' + v : 'around you'; };
// Every sheet not charted yet: first the continent's own, then the coasts and sea around it, and those nearest k first.
function missing(k: string) {
  const [a, b] = unkey(k), out: Spot[] = [], far = (p: Spot) => Math.hypot(p[0] - a, p[1] - b) + (onContinent(...p) ? 0 : 99);
  for (let y = FRAME.y0 - 1; y <= FRAME.y1 + 1; y++) for (let x = FRAME.x0 - 1; x <= FRAME.x1 + 1; x++) if (!charted(x, y) && !jobs.includes(x + ',' + y) && ALL.includes(x + ',' + y)) out.push([x, y]);
  return out.sort((p, q) => far(p) - far(q)).map(p => p.join());
}
// One bar for all of the map: the sheets that are there, and how much there is of the next one.
const progress = (f = 0) => { const note = $('note'), n = SHEETS.length, all = n + pending().length; note.hidden = false; fill(note, `Unrolling the map<i style="width:${Math.round((n - 1 + f) / Math.max(1, all - 1) * 100)}%"></i>`); };
const charting = new Charting(jobs, {
  charted: k => charted(...unkey(k)),
  async chart(k) { progress(); await grown(k, (_, f) => progress(f)); },
  after(k) { if (!drawn(k) && !S.sheets.includes(k)) S.sheets.push(k); save(); $('note').hidden = !jobs.length; if (sel && !exists(...sel) && !moving) drawInfo(); spread(); },
  failed(k) { // the journey keeps the land it has saved, in its place, and the land after it waits
    const note = $('note'); note.hidden = false; fill(note, `<span>The ${drawn(k) ? 'map' : onContinent(...unkey(k)) ? 'land' : 'coast'} ${wayTo(...unkey(k))} could not be charted</span><button class="hexbtn" id="retry">Try again</button>`); $('retry').onclick = () => { retry(); view.focus({ preventScroll: true }); }; if (!moving) drawInfo();
  },
}); ({ jobs } = charting);
arrived = () => { gather(); label(); listPlaces(); whereabouts(); muster(); if (!moving) drawInfo(); }; // the rings have come as far as they can for now
function retry() { void charting.retry(); if (!moving) drawInfo(); }
function ask(k: string) { if (ALL.includes(k)) for (const o of [...planned ? coastsBefore(L, k, saved) : [], k]) charting.ask(o); }
// Six hexes from an unmapped edge is a day and a half on foot: time enough to have the next land ready.
const scout = () => { for (const [a, b] of [[6, 0], [-6, 0], [0, 6], [0, -6], [6, 6], [-6, 6], [6, -6], [-6, -6]]) ask(sheetOf(S.q + a, S.r + b).join()); };
$('reroll').hidden = planned; // there is no wild land in a generated world
// New wild lands: the drawn maps and the clock stay, everything between and around them is dealt afresh. Asks once more before it does.
{ const b = $('reroll'); let sure = 0; b.onclick = () => {
  if (!sure) { sure = win.setTimeout(() => { sure = 0; b.textContent = 'New wild lands'; }, 4000); b.textContent = 'Replace them all?'; return; }
  if (moving) return; const kept = (k: string) => drawn(sheetOf(...unkey(k)).join()); for (const k of [...seen]) if (!kept(k)) seen.delete(k); if (!kept(key(S.q, S.r))) { Object.assign(S, { q: home.q, r: home.r }); look(S.q, S.r); }
  S.sheets = []; S.wild = 1 + Math.floor(Math.random() * 1e6); save(); again();
}; }

// The party is worn out: nobody goes on until every player has rolled. Closing the window without an answer leaves the party where it is.
const saving = $('save'), keep = () => past.push(JSON.stringify(stepOf({ ...S, seen: [...seen] })));
const rollSaves = (n = 1) => new Promise<'on' | 'rest' | ''>(done => {
  fill(saving, `<h2 id="stitle">The party is worn out</h2><p>Nobody can go any farther until each player rolls ${n > 1 ? `${n} ${esc(many(BOOK.check))}` : esc(one(BOOK.check))}.</p><div><b>${esc(BOOK.target)} ${saveDC(S, BOOK)}${n > 1 && BOOK.step ? `${n > 2 ? '–' : ', '}${saveDC({ pushed: S.pushed + n - 1 }, BOOK)}` : ''}</b><span>One ${esc(short(BOOK.check))} for each hour past a day of travel. Each failure gives that character ${esc(BOOK.toll)}${BOOK.step ? `, and the ${esc(mid(BOOK.target))} goes up by ${BOOK.step} with every ${esc(short(BOOK.check))}` : ''}.</span></div><div class="act"><button class="hexbtn main" value="on">Everyone rolled, go on</button><button class="hexbtn" value="rest">${esc(BOOK.longName)}</button></div>`);
  saving.returnValue = ''; saving.onclose = () => done(saving.returnValue as 'on' | 'rest' | ''); saving.onclick = e => { const b = (e.target as Element).closest('button'); if (b) saving.close(b.value); }; saving.showModal();
});
// The party rests, and the sky turns meanwhile. Gives whether something was met, which breaks the rest off at that hour; on: what there is then still to do, given the hours that are left.
const make = async (camp: Walk, on: (left: number) => Onward | null) => {
  const { to, met, left } = stay(S, camp, wary() ? meets.checks : null, BOOK), from = S.t, tired = S.walked, long = to.rested !== S.rested;
  await pass(from, to.t, k => long && drain(tired * (1 - k))); Object.assign(S, to); drawBar(); if (!met || gone()) return false; await meet(on(left)); return true;
};

/* ---------- encounters ---------- */
// In free travel no time goes by, and nothing is met.
const wary = () => !!meets?.checks.on && !BOOK.free;
const rolled = async () => { const kind = groundIn(HEXES.get(key(S.q, S.r))), night = !dayTime(S.t); return { ...await meets.roll(kind, night), kind, night, at: [S.q, S.r], t: S.t } as Met; };
async function meet(on: Onward | null) { const met = await rolled(); if (gone()) return; S.met = on ? { ...met, on } : met; halted = 'The party has met something, and has stopped.'; }
/** The GM is done with an encounter. It stays in the journey, so that Undo finds it again. */
const parted = () => { if (S.met && !S.met.gone) S.met = { ...S.met, gone: true }; tellMet(); }, tellMet = () => meets?.tell(S.met && !S.met.gone && wary() ? S.met : null);
if (meets) Object.assign(meets, {
  onclose() { parted(); save(); view.focus({ preventScroll: true }); },
  async onagain() { const was = S.met; if (moving || !was) return; const now = await rolled(); if (gone() || moving || S.met !== was) return; S.met = { ...now, t: was.t, ...was.on && { on: was.on } }; tellMet(); save(); },
  ongo() {
    const on: Onward = S.met?.on; if (moving || !on) return;
    if ('to' in on) { if (town) leave(); sel = on.to; halted = ''; drawInfo(); if (route) void travel(on.rests); else { parted(); save(); } } else if ('long' in on) $('long').click(); else void rest(idled(S, on.hours, BOOK));
  },
} satisfies Partial<MeetDesk>);
async function travel(rests: boolean) {
  if (!route || moving) return; const path = route, way = legsOf(path); { const f = harshHere(); if (f) meetStorm(S, f.kin); } if (halted) { halted = ''; drawInfo(); } moving = true;
  delay = 0; keep(); parted(); drawBar(); if ($('go')) $('go').disabled = true; if ($('camp')) $('camp').disabled = true; if ($('info').classList.contains('more')) $(phone() ? 'more' : 'close').click(); // the map shows again
  const land = () => { moving = false; settle(); moving = true; drawBar(); }, on: Onward = { to: path.at(-1), rests };
  for (let i = 1; i < path.length; i++) {
    const shut = barred(path[i - 1], path[i]); if (shut) { halted = shut; break; }
    const due = tiring() ? owed(S, legHours(path[i - 1], path[i]), BOOK) : 0;
    if (tiring() && worn(S, BOOK)) {
      if (rests) { if (means().where === 'land' && icy(S.q, S.r) && !icy(S.q, S.r, camped(S, BOOK).t)) { halted = `The ice here will not last ${esc(one(LONG))}, and the party has stopped.`; break; } const met = await make(camped(S, BOOK), () => on); if (gone()) return; if (met) break; } else if (BOOK.tired === 'rest') { halted = 'The party is worn out, and goes no farther without ' + esc(one(LONG)) + '.'; break; } else if (due) { land(); const said = await rollSaves(due); if (gone()) return; if (said !== 'on') { if (said) await make(camped(S, BOOK), left => left > .01 ? { long: true } : null); if (gone()) return; break; } }
    }
    const late = barred(path[i - 1], path[i]); if (late) { halted = late; break; }
    const line = way[i - 1], h = legHours(path[i - 1], path[i]), fair = fairHours(path[i - 1], path[i]), tired = S.walked, set = S.t;
    const st = tiring() ? walk(S, [h], false, BOOK) : sailed(S, h, means().where === 'water' && S.crew !== false, BOOK), slept = st.rested !== S.rested; // where nobody tires, those on land count as a crew at work
    await pass(S.t, st.t, k => { if (tiring()) drain(tired + h * k); else if (slept) drain(tired * (1 - k)); const u = k * (line.length - 1), a = Math.min(line.length - 2, u | 0); place(mix(line[a][0], line[a + 1][0], u - a), mix(line[a][1], line[a + 1][1], u - a), Math.atan2(line[a + 1][1] - line[a][1], line[a + 1][0] - line[a][0])); cam.goal.x = pawn.position.x; cam.goal.z = pawn.position.z; }, BOOK.free ? 180 : 1);
    delay += h - fair; Object.assign(S, st, { q: path[i][0], r: path[i][1] }); S.ice = icy(S.q, S.r) || undefined; S.miles = +(S.miles + BOOK.hex).toFixed(2); look(S.q, S.r); drawBar(); whereabouts();
    const now = harshHere(), left = i < path.length - 1, storm = now && meetStorm(S, now.kin) && BOOK.storms && !BOOK.free && left ? `A ${nameOf(now).toLowerCase()} has reached the party, and it has stopped.` : '';
    if (wary() && metOnWay(meets.checks, set, S.t)) { await meet(left ? on : null); if (gone()) return; if (storm) halted = `${storm} ${halted}`; break; } if (storm) { halted = storm; break; }
  }
  moving = false; settle(); drawInfo();
}
function place(x: number, z: number, turn?: number) {
  const { where } = means(), air = where === 'air', over = T.sdAt(x, z) <= 0, w = !air && (where === 'water' ? over || water(...hexAt(x, z)) : over && !icy(...hexAt(x, z))); wings.visible = air; foot.position.y = wings.position.y = air && (moving || over) ? 16 : 0; // on land, whoever flies comes down to rest
  bridge?.placed(x, z, moving); pawn.position.set(x, standY(x, z) + (w ? .4 : .2), z); foot.visible = !w; ship.visible = w; if (w && turn != null) ship.rotation.y = -turn;
}
function settle() { place(...spot(S.q, S.r)); light(S.t); omen(); drawBar(); tellMet(); save(); scout(); whereabouts(); }
$('undo').onclick = () => { const o = past.pop(); if (!o) return; halted = ''; delay = 0; const p = JSON.parse(o) as State; stepBack(S, p); // charted land stays charted, and settings as they are
  seen.clear(); p.seen.forEach(k => seen.add(k)); S.mode = means().id; settle(); drawInfo(); cam.goal.x = pawn.position.x; cam.goal.z = pawn.position.z; };
async function rest(to: Walk, long = false) { if (moving) return; halted = ''; delay = 0; keep(); parted(); moving = true; drawBar(); await make(to, left => rested(left, long)); if (gone()) return; moving = false; settle(); drawInfo(); }
$('short').textContent = BOOK.shortName; $('long').textContent = BOOK.longName; $('short').onclick = () => rest(idled(S, BOOK.short, BOOK)); $('long').onclick = () => rest(camped(S, BOOK), true);
$('waiting').onsubmit = e => { e.preventDefault(); const h = +$('hours').value; if (h > 0) rest(idled(S, h, BOOK)); };
const otherwise = () => { if (!moving) place(...spot(S.q, S.r)); save(); drawBar(); drawInfo(); };
$('ways').onclick = e => { const b = (e.target as Element).closest('button'); if (!b) return; const m = BOOK.means[Number(b.dataset.way)]; S.mode = m.id; if (m.paces) S.pace = Number(b.dataset.at); fold(true); otherwise(); }; // what has one speed leaves the pace as it was, for when the party steps ashore
// In an Atlas scene the grid is Atlas's: it is drawn as set there, and what is changed here is changed there.
let pen: Pen | null = null; const rule = () => { U.uGrid.value = +(pen ? pen.on : S.grid); if (pen) { U.uInk.value.setRGB(.045, .045, .025); if (pen.color) U.uInk.value.set(pen.color); U.uPen.value.set(pen.width / 2 / SCALE, LINES.indexOf(pen.line), pen.opacity); } };
const draw = (p: Pen) => { pen = p; $('grid').checked = p.on; $('pen').hidden = !p.on; $('pen-color').value = p.color ?? '#3b3b2c'; $('pen-line').value = p.line; $('pen-opacity').value = String(p.opacity); $('pen-width').value = String(p.width); rule(); };
for (const [n, f] of [['color', v => ({ color: v })], ['line', v => ({ line: v })], ['opacity', v => ({ opacity: +v })], ['width', v => ({ width: +v })]] as [string, (v: string) => Partial<Pen>][]) $('pen-' + n).oninput = () => bridge?.pen?.(f(($('pen-' + n) as HTMLInputElement).value));
const shadows = occlusion(renderer, MARKS, meter.part), layer = () => { idle.wake(); rule(); U.uNums.value = +S.nums; U.uFine.value = +extra('fine'); if (!extra('soft') && !extra('weather')) shadows.free(); raiseSky(); if (!extra('auto') && quality.step) { quality.reset(); sharpness(); behind = true; } };
$('markers').parentElement.hidden = !pins; for (const n of ['grid', 'nums', 'markers', 'fine', 'soft', 'weather', 'auto', 'fog'] as const) { $(n).checked = S[n]; $(n).onchange = () => { if (n === 'grid' && pen) { bridge?.pen?.({ on: $(n).checked }); return; } S[n] = $(n).checked; layer(); if (town) shelter(town); save(); drawInfo(); }; }
const boxes = () => { for (const k of EXTRAS) { const b = $(k), l = b.parentElement; b.checked = extra(k); b.disabled = !complete; l.dataset.title ??= l.title; l.title = complete ? l.dataset.title : 'Comes on by itself once all of the map is there'; } }; boxes();

// Skis or the like belong to the party. Without them nothing is kept, so a journey saved before there were any is still the same.
$('skis').checked = !!S.skis; $('skis').parentElement.hidden = BOOK.free || !BOOK.terrain || BOOK.lands.arctic.pace !== 2; $('skis').onchange = () => { S.skis = $('skis').checked || undefined; save(); drawInfo(); };
$('crew').checked = S.crew !== false; $('crew').parentElement.hidden = BOOK.free; $('crew').onchange = () => { S.crew = $('crew').checked ? undefined : false; save(); };

/* ---------- camera ---------- */
const PART = shards || ATLAS.some(m => 'plan' in m && m.plan.hexes.some(h => !lies(h.q, h.r))) ? ATLAS.flatMap(m => 'plan' in m ? m.plan.hexes : []).filter(h => h.t !== 'water' && lies(h.q, h.r)).map(h => hexCentre(h.q, h.r)) : null;
const PARTLY = PART && (() => { const [a, b] = [0, 1].map(i => PART.map(p => p[i])), x0 = Math.min(...a), x1 = Math.max(...a), z0 = Math.min(...b), z1 = Math.max(...b); return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: (x1 - x0) / (COLS * HW) + .4, h: (z1 - z0) / (ROWS * 75) + .4 }; })(); // what is open of a world of shards
const span = () => { if (PARTLY) return PARTLY; if (!SMALL) return { x: (FRAME.x0 + FRAME.x1) / 2 * COLS * HW, z: (FRAME.y0 + FRAME.y1) / 2 * ROWS * 75, w: FRAME.x1 - FRAME.x0 + 3, h: FRAME.y1 - FRAME.y0 + 3 }; const a = SHEETS.map(s => s.sx), b = SHEETS.map(s => s.sy), x0 = Math.min(...a), x1 = Math.max(...a), z0 = Math.min(...b), z1 = Math.max(...b); return { x: (x0 + x1) / 2 * COLS * HW, z: (z0 + z1) / 2 * ROWS * 75, w: x1 - x0 + 1, h: z1 - z0 + 1 }; };
const farOff = (sheets: number) => clamp(2330 / Math.min(1, camera.aspect * .8) * sheets, 1500, 4900 * sheets), wholeD = () => { const b = span(); return farOff(Math.max(b.w, b.h)); };
const fly = (x: number, z: number, d: number) => { const g = cam.goal; g.x = x; g.z = z; g.d = d; g.tilt = d < 700 ? .72 : .9; };
const vast = () => Math.max(1, town.half / 209); // how much larger the open town is than a village
const townD = () => 455 * vast() / Math.min(1, camera.aspect * .85);
// Looks at a place from so far, and a little past it, where the panels leave room.
const from = (x: number, z: number, d: number) => { const [a, b] = L.fromMap(vw >= 1000 ? d * -.04 : 0, d * .026); fly(x + a, z + b, d); cam.goal.tilt = .98; };
const wide = () => { if (town) { Object.assign(cam.goal, { x: 0, z: 0, d: townD(), tilt: .86 }); return; } const b = span(); from(b.x, b.z, wholeD()); };
const hold = () => { const g = cam.goal; if (town) { g.d = clamp(g.d, 14, 900 * vast()); g.tilt = clamp(g.tilt, .06, 1.5); g.x = clamp(g.x, -town.half, town.half); g.z = clamp(g.z, -town.half, town.half); return; } const b = span(); g.d = clamp(g.d, 130, 5200 * Math.max(b.w, b.h)); g.tilt = clamp(g.tilt, .2, 1.5); g.x = clamp(g.x, b.x - b.w * 953 - 200, b.x + b.w * 953 + 200); g.z = clamp(g.z, b.z - b.h * 975 - 200, b.z + b.h * 975 + 200); };
const ray = new THREE.Raycaster(), V2 = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const cast = (cx: number, cy: number) => { ray.setFromCamera(V2.set(cx / vw * 2 - 1, 1 - cy / vh * 2), camera); return ray.ray; };
const onPlane = (cx: number, cy: number) => cast(cx, cy).intersectPlane(plane, new THREE.Vector3());
function hexUnder(cx: number, cy: number, beyond?: boolean): Spot | undefined { // march the ray down until it meets the ground
  const { origin: o, direction: d } = cast(cx, cy); if (d.y > -.01) return null; let t = Math.max(0, (150 - o.y) / d.y); const by = Math.max(4, cam.d / 550);
  for (let i = 0; i < 900; i++, t += by) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, h = hexAt(x, z); if (exists(...h)) { if (y <= (hidden(...h) ? 2 : standY(x, z)) + .1) return h; } else if (y < 0) { const k = sheetOf(...h); return beyond && lies(...h) && (there(...h) || !charted(...k) && beside(...k)) && LIMIT(...k) ? h : null; } } return null;
}
const ptr = new Map<number, [number, number]>(); let moved = 0, pinch: number[] = null, hover: [number, number] | null = null;
view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('pointerdown', e => { view.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.offsetX, e.offsetY]); if (ptr.size === 1) moved = 0; pinch = null; view.classList.add('drag'); });
view.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId), g = cam.goal; if (!o) { hover = [e.offsetX, e.offsetY]; return; }
  const dx = e.offsetX - o[0], dy = e.offsetY - o[1]; moved += Math.abs(dx) + Math.abs(dy);
  if (ptr.size === 1) {
    if (e.buttons & 6 || e.ctrlKey || e.shiftKey) { g.yaw -= dx * .006; g.tilt += dy * .005; }
    else if (moved > 5) { const a = onPlane(o[0], o[1]), b = onPlane(e.offsetX, e.offsetY); if (a && b) { const l = Math.min(1, g.d * .25 / (a.distanceTo(b) || 1)); g.x += (a.x - b.x) * l; g.z += (a.z - b.z) * l; cam.x = g.x; cam.z = g.z; } }
    hold();
  }
  ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], L = Math.hypot(a[0] - b[0], a[1] - b[1]), A = Math.atan2(b[1] - a[1], b[0] - a[0]), my = (a[1] + b[1]) / 2; if (pinch) { g.d *= pinch[0] / L; let t = A - pinch[1]; if (Math.abs(t) > 3) t = 0; g.yaw += t; g.tilt += (my - pinch[2]) * .004; hold(); } pinch = [L, A, my]; }
});
const lift = (e: PointerEvent) => { const was = ptr.size; ptr.delete(e.pointerId); pinch = null; if (!ptr.size) view.classList.remove('drag'); if (e.type === 'pointerup' && was === 1 && moved <= 5 && e.button === 0 && !moving) { if (town) return; const h = hexUnder(e.offsetX, e.offsetY, true); sel = h && sel && !phone() && key(...h) === key(...sel) ? null : h; shut(); // a second click lets go of it
   drawInfo(); } };
view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift); view.addEventListener('pointerleave', () => hover = null);
const roll = (e: WheelEvent, x = e.offsetX, y = e.offsetY) => { e.preventDefault(); const g = cam.goal, a = onPlane(x, y), k = Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * .0014), d0 = g.d; g.d *= k; hold(); if (a && a.length() < 3000) { const f = 1 - g.d / d0; g.x += (a.x - g.x) * f; g.z += (a.z - g.z) * f; hold(); } };
view.addEventListener('wheel', e => roll(e), { passive: false });
$('info').addEventListener('wheel', e => { if (phone() || $('info').classList.contains('more')) return; const b = view.getBoundingClientRect(); roll(e, e.clientX - b.left, e.clientY - b.top); }, { passive: false }); // the tag may come to lie under the mouse while it zooms
$('info').addEventListener('keydown', e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); sel = null; drawInfo(); view.focus({ preventScroll: true }); });
const held = new Set<string>(); view.addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (/^(arrow.*|[wasdqe]|\+|=|-|r|f)$/.test(k) && !e.ctrlKey && !e.metaKey) { held.add(k); e.preventDefault(); } if (k === 'escape' && !town) { sel = null; drawInfo(); } }); win.addEventListener('keyup', e => held.delete(e.key.toLowerCase()), on); win.addEventListener('blur', () => held.clear(), on);
$('zin').onclick = () => { cam.goal.d *= .66; hold(); }; $('zout').onclick = () => { cam.goal.d *= 1.5; hold(); }; $('north').onclick = () => { const north = town ? 0 : NORTH; cam.yaw = ((cam.yaw - north + Math.PI) % 6.28318 + 6.28318) % 6.28318 - Math.PI + north; cam.goal.yaw = north; };
$('party').onclick = () => town ? fly(town.flag.position.x, town.flag.position.z, vast() > 1 ? 110 : 60) : fly(pawn.position.x, pawn.position.z, 480); $('whole').onclick = () => { wide(); };

/* ---------- labels ---------- */
const SKULL = '<svg viewBox="0 0 24 24"><path d="M12 2C6.500 2 3 5.800 3 10.500c0 2.800 1.200 4.700 3 6V20h12v-3.500c1.800-1.300 3-3.200 3-6C21 5.800 17.500 2 12 2z" fill="#f7f4eb" stroke="#3f4330" stroke-width="2"/><circle cx="8.500" cy="11" r="2.300" fill="#3f4330"/><circle cx="15.500" cy="11" r="2.300" fill="#3f4330"/><path d="M12 13.500l-1.300 2.500h2.600zM9.700 20v-2M14.300 20v-2" stroke="#3f4330" stroke-width="1.300" fill="#3f4330"/></svg>';
const labels: Label[] = [], named = new Set<Site | Named>();
function label() {
  const add = (l: Partial<Label> & Pick<Label, 'p' | 'pri' | 'reach'> & { cls: string; html: string }) => { l.el = createDiv(); l.el.className = 'lab ' + l.cls; fill(l.el, l.html); $('labels').append(l.el); l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; labels.push(l as Label); };
  for (const s of SITES) if (!named.has(s)) { named.add(s); add({ cls: s.kind === 'city' ? 'city' : '', html: (s.kind === 'danger' ? SKULL : '') + esc(s.name), p: new THREE.Vector3(s.x, s.y + (s.kind === 'city' ? 46 : s.kind === 'village' ? 20 : 34), s.z), hex: [s.q, s.r], pri: s.kind === 'city' ? 0 : 1, reach: { city: 16000, town: 4600, village: 3300, danger: 3300 }[s.kind] }); }
  for (const g of REGIONS) if (!named.has(g) && exists(...hexAt(g.c[0], g.c[1]))) { named.add(g); add({ cls: 'region', html: esc(g.name), p: new THREE.Vector3(g.c[0], T.heightAt(g.c[0], g.c[1]) + 26, g.c[1]), names: g.keys, pri: g.keys.length > 60 ? 2 : 3, reach: 1500 + g.keys.length * 48 }); }
  labels.sort((a, b) => a.pri - b.pri);
}
label();
const measure = () => labels.forEach(l => { l.el.hidden = false; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; });
root.ownerDocument.fonts?.ready.then(() => { measure(); if (gone()) return; banded = ''; title(town ? town.name : realm); });
function drawLabels() {
  const used: number[][] = [], v = new THREE.Vector3(), told = sel && !phone() && !away ? key(...sel) : ''; // the tag says the name of its hex
  for (const l of labels) {
    if (l.sign) { // a marker gives way to nothing, and nothing to it: it is small, and stands clear of the names
      v.copy(l.p).project(camera); const x = (v.x * .5 + .5) * vw - l.w / 2, y = (.5 - v.y * .5) * vh - l.h / 2, show = S.markers && !hidden(...l.hex) && v.z < 1 && x > -l.w && x < vw && y > -l.h && y < vh && cam.d < l.reach;
      if (l.el.hidden === show) l.el.hidden = !show; if (show) l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; continue;
    }
    const veil = l.band ? false : l.hex ? hidden(...l.hex) || key(...l.hex) === told : S.fog && l.names.filter(k => seen.has(k)).length < 3; v.copy(l.p).project(camera);
    let x = (v.x * .5 + .5) * vw - l.w / 2, y = (.5 - v.y * .5) * vh - l.h, show = !veil && v.z < 1 && x > -l.w && x < vw && y > -l.h && y < vh && (l.pri < 2 || cam.d > 620) && cam.d < l.reach;
    if (show && used.some(u => x < u[2] + 4 && x + l.w > u[0] - 4 && y < u[3] + 2 && y + l.h > u[1] - 2)) { y += l.h * 1.6; if (l.pri < 2 || used.some(u => x < u[2] && x + l.w > u[0] && y < u[3] && y + l.h > u[1])) show = false; }
    if (l.el.hidden === show) l.el.hidden = !show; if (show) { used.push([x, y, x + l.w, y + l.h]); l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
  }
}

/* ---------- stepping into a town ---------- */
const TOWNS: Record<string, Open> = {}, wait = (ms: number) => new Promise(r => window.setTimeout(r, ms)); let busy = false, back: Aim | null = null, realm = land.name, townHour = 8, townGoal = 8, townLit = -9;
const mist = async (on: boolean, text?: string) => { const m = $('mist'); if (text) m.textContent = text; m.classList.toggle('on', on); await wait(calm ? 30 : 480); };
const cloth = banner(root), title = (t: string) => { const is = t + phone(); if (banded === is) return; banded = is; root.style.setProperty('--grow', cloth(t, phone()) + 'px'); }; let banded = '';
// The banner names where the party is: its city, town, village or point of interest, or else the region.
const whereabouts = () => { if (!town) title(realm = placeOf(S.q, S.r)); };
// What the first picture of a town takes, its painted ground above all, goes to the graphics card beforehand, and the page goes on while that works on it.
async function ready(t: Inner): Promise<Open> {
  const gl = renderer.getContext() as WebGL2RenderingContext, pictures = new Set<THREE.Texture>(); t.scene.traverse((o: THREE.Object3D & { material?: THREE.MeshStandardMaterial }) => { for (const k of ['map', 'emissiveMap'] as const) if (o.material?.[k]) pictures.add(o.material[k]); });
  for (const p of pictures) { if (gone()) return t; await handOver(renderer, p); await drained(gl); } if (!gone()) await renderer.compileAsync(t.scene, camera); return t;
}
async function enter(h: Hex) {
  if (busy || moving || town) return; busy = true; const { name } = h.town, s = SITES.find(s => s.q === h.q && s.r === h.r);
  back = { x: cam.goal.x, z: cam.goal.z, d: cam.goal.d, yaw: cam.goal.yaw, tilt: cam.goal.tilt };
  if (!calm) { Object.assign(cam.goal, { x: s.x, z: s.z, d: 130, tilt: .8 }); await wait(620); }
  await mist(true, name); await wait(30);
  try {
    const V = await land.village?.(h.town)?.(), t = TOWNS[key(h.q, h.r)] ||= await ready(V ? await buildVillage(V, renderer, SMALL, U) : await buildCity(await land.city(h.town)(), renderer, SMALL, U)); if (gone()) return;
    if (!t.flag) { t.flag = foot.clone(); t.flag.scale.setScalar(V ? .17 : .34); const [x, z] = t.stand || (V.squares[0] || [0, 8]).slice(0, 2).map(v => v * .55); t.flag.position.set(x, t.heightAt(x, z) + .05, z); t.flag.traverse((o: THREE.Object3D & { isMesh?: boolean }) => o.castShadow = o.isMesh); t.scene.add(t.flag); }
    town = t; t.flag.visible = S.q === h.q && S.r === h.r; $('party').hidden = !t.flag.visible;
    townHour = townGoal = S.t % 24; townLit = -9; $(dayTime(S.t) ? 'tday' as const : 'tnight' as const).checked = true;
    town.name = name; town.note = V?.pop ? `Population ${V.pop}` : h.town.type[0].toUpperCase() + h.town.type.slice(1); townClock(); const link = linkOf(h.town); $('tlink').hidden = !link; if (link) $('tlink').href = link;
    title(name); root.classList.add('town'); arrange(); hover = null; held.clear(); ptr.clear();
    Object.assign(cam, { x: 0, z: 0, d: calm ? townD() : townD() * 1.7, yaw: back.yaw, tilt: calm ? .86 : 1.25 }); cam.goal.yaw = back.yaw; wide(); Object.assign(cam.goal, { d: Math.min(330, 210 / Math.min(1, camera.aspect)) * Math.sqrt(vast()), tilt: .62, z: 8 });
    t.at = [s.x, s.z]; shelter(t); await wait(120); $('leave').focus({ preventScroll: true });
  } catch (e) { console.error(e); town = null; root.classList.remove('town'); arrange(); Object.assign(cam.goal, back); drawInfo(); }
  busy = false; await mist(false);
}
async function leave() {
  if (busy || !town) return; busy = true; await mist(true, realm); town = null; $('party').hidden = false; root.classList.remove('town'); arrange(); title(realm);
  Object.assign(cam, back, { d: calm ? back.d : Math.min(back.d, 160), goal: { ...back } }); litAt = -9; light(S.t); stir = true; measure(); drawInfo(); await wait(80); ($('enter') || view).focus({ preventScroll: true }); busy = false; await mist(false);
}
$('leave').onclick = leave; win.addEventListener('keydown', e => { const at = e.target as Node; if (e.key === 'Escape' && town && (root.contains(at) || at === root.ownerDocument.body)) leave(); }, on); // not when it was meant for something beside the map
// The weather over a town is that of its hex: it falls evenly, greys the light and shortens the view.
const indoors = { amount: 0, storm: false, ash: false, next: 0, last: -9 };
function shelter(t: Open) {
  const w = S.weather ? feltAt(L, fronts, t.at[0], t.at[1]) : null, f = w?.front, a = w?.amount || 0, rains = f && f.kind !== 'fog' && f.kind !== 'frost'; Object.assign(indoors, { amount: f ? a * (harsh(f) ? 1 : .6) : 0, ash: f?.kind === 'ash', storm: !!f && harsh(f) && f.dry < .5, last: -9, next: performance.now() / 1000 + 2 });
  if (rains && !t.rain) { t.rain = downpour(U, SMALL ? 2500 : 7000); t.scene.add(t.rain.mesh); } if (t.rain) { t.rain.mesh.visible = !!rains; if (rains) t.rain.uniforms.uSoot.value = f.kind === 'ash' ? a : 0; if (rains) t.rain.uniforms.uEven.value.set(0, +(f.dry <= .5 && f.cold <= .5), +(f.dry <= .5 && f.cold > .5), +(f.dry > .5)).multiplyScalar(f.kind === 'ash' ? 0 : a * (f.kind === 'storm' ? 1 : .55)); }
  const [near, far] = !f ? [1e6, 2e6] : f.kind === 'fog' ? [15, 330] : f.dry > .5 ? [30, 500] : f.kind === 'ash' ? [40, 620] : f.kind === 'storm' ? [120, 1300] : [250, 2400]; const k = Math.max(1, t.half / 209); Object.assign(t.scene.fog, { near: near * k, far: far * k }); t.wind(1 + 1.2 * indoors.amount, -.3); townLit = -9;
}
const greyed = (s: Daylight): Daylight => { const k = indoors.amount, grey = new THREE.Color(indoors.ash ? '#5b3a2c' : '#77808a').multiplyScalar(1 - .75 * s.night); return { ...s, power: s.power * (1 - .72 * k), fill: s.fill * (1 - .12 * k), back: s.back.clone().lerp(grey, .6 * k) }; };
// The light may be set apart from the party's clock, to see the place by day or by night; the clock itself does not move.
const today = (h: number): number => Math.floor(S.t / 24) * 24 + h;
function townClock() { const c = clock(S.t), same = townGoal === S.t % 24; fill($('tclock'), `<b>${same ? `Day ${c.day}` : dayTime(today(townGoal)) ? 'By daylight' : 'After dark'}</b><span>${town.note}</span>`); }
$('tday').onchange = () => { townGoal = dayTime(S.t) ? S.t % 24 : 11; townClock(); }; $('tnight').onchange = () => { townGoal = dayTime(S.t) ? 22.5 : S.t % 24; townClock(); };
function townFrame(now: number, dt: number) {
  const y = town.heightAt(cam.x, cam.z) + 2, c = Math.cos(cam.tilt); camera.position.set(cam.x + Math.sin(cam.yaw) * c * cam.d, y + Math.sin(cam.tilt) * cam.d, cam.z + Math.cos(cam.yaw) * c * cam.d);
  camera.position.y = Math.max(camera.position.y, town.heightAt(camera.position.x, camera.position.z) + 1.7); camera.lookAt(cam.x, y, cam.z); camera.near = clamp(cam.d * .03, .3, 20); camera.far = cam.d + 4500; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  townHour = calm || Math.abs(townGoal - townHour) < .05 ? townGoal : townHour + (townGoal - townHour) * (1 - Math.exp(-dt * 3)); if (Math.abs(townHour - townLit) > .04 || (townHour === townGoal && townLit !== townGoal)) { townLit = townHour; const s = greyed(skyAt(today(townHour))); town.light(s, cam); if (town.rain) inkOf(s, town.rain.uniforms.uInk.value); }
  if (town.rain?.mesh.visible) { const r = town.rain.uniforms; r.uMid.value.set(cam.x, y - 2, cam.z); r.uBox.value = clamp(cam.d * 1.15, 40, 700); r.uTime.value = calm ? 40 : now / 1000 % 3600; }
  if (indoors.storm && !calm) { const t = now / 1000; if (t > indoors.next) { indoors.last = t; indoors.next = t + 2.5 + Math.random() * 9; } town.glow(t - indoors.last < 1 ? Math.exp((indoors.last - t) * 5.5) : 0); }
  town.shade(cam); if (!calm) town.tick(now / 1000); $('needle').style.transform = `rotate(${cam.yaw}rad)`; S.soft ? shadows.render(town.scene, camera, 2.4) : bare(town.scene);
}

/* ---------- the flat map, for whoever put this one on the page ---------- */
// Drawn a square at a time on the map's own canvas, by the light of noon. A lens far above tells what must be at hand; the picture itself has no perspective, so the squares meet.
// The sides of these hexes that no other of them shares, in the picture's pixels.
const F = flatOf(L), rimOf = (keys: string[]) => { const all = new Set(keys); return keys.flatMap(k => { const [x, y] = F.to(...hexCentre(...unkey(k))), R = 50 * SCALE; return neighbours(...unkey(k)).filter(n => !all.has(key(...n))).map(n => { const [u, v] = F.to(...hexCentre(...n)), a = Math.atan2(v - y, u - x); return [-1, 1].map(d => [x + Math.cos(a + d * Math.PI / 6) * R, y + Math.sin(a + d * Math.PI / 6) * R] as Point); }); }); };
async function picture() {
  while (!gone() && (moving || busy || posing || [...seen].some(k => !HEXES.has(k) && (LAND.has(k) || jobs.includes(sheetOf(...unkey(k)).join()))))) await wait(200); if (gone()) return null;
  const out = createEl('canvas'), g = out.getContext('2d'), side = 1024, w = side / SCALE, high = 20000; out.width = F.width; out.height = F.height; g.fillStyle = '#efdfb8'; g.fillRect(0, 0, out.width, out.height);
  const known = [...seen].filter(k => HEXES.has(k)), squares = new Set<string>(); for (const k of known) { const [x, y] = F.to(...hexCentre(...unkey(k))); for (const a of [-66, 66]) for (const b of [-66, 66]) if (x + a >= 0 && y + b >= 0 && x + a < out.width && y + b < out.height) squares.add([(x + a) / side | 0, (y + b) / side | 0].join()); }
  // Cut along the hexes' own outlines: the ground's grid is too coarse for that, so the land is drawn one hex further than it shows.
  const wider = new Set(known.flatMap(k => [k, ...neighbours(...unkey(k)).map(n => key(...n))])), cut = new Path2D(); for (const k of known) { const [x, y] = F.to(...hexCentre(...unkey(k))); for (let i = 0; i < 6; i++) { const a = (i + (L.flat ? 0 : .5)) * Math.PI / 3; cut[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * 50.4 * SCALE, y + Math.sin(a) * 50.4 * SCALE); } cut.closePath(); }
  const lens = new THREE.PerspectiveCamera(Math.atan(w / 2 / high) * 360 / Math.PI, 1, 100, high + 1000), top = new THREE.OrthographicCamera(-w / 2, w / 2, w / 2, -w / 2, 1, 3000); { const [x, z] = L.fromMap(0, -1); lens.up.set(x, 0, z); top.up.set(x, 0, z); }
  const tell = $('note'), idle = tell.hidden, away = [table, pawn, bands, routeM, hearths.mesh], were = away.map(o => o.visible), eyes = { sel: U.uSel.value.clone() }, dark = haze.near, deep = haze.far;
  const hide = () => { for (const h of HEXES.values()) fogData[slot(h.q, h.r)] = wider.has(key(h.q, h.r)) ? 0 : 255; fogTex.needsUpdate = true; };
  posing = true; for (const i of rising.keys()) fogData[i] = 255; rising.clear(); if (idle) { tell.hidden = false; tell.textContent = 'Updating the Atlas scene'; }
  try {
    for (const k of squares) {
      const [i, j] = unkey(k), [x, z] = F.from((i + .5) * side, (j + .5) * side); lens.position.set(x, high, z); lens.lookAt(x, 0, z); lens.updateMatrixWorld(); top.position.set(x, 1500, z); top.lookAt(x, 0, z); top.updateMatrixWorld();
      for (let n = 0, calmly = 0; calmly < 2 && n < 400; n++) { tend(performance.now(), lens, side); calmly = behind || loading ? 0 : calmly + 1; await wait(8); if (gone()) return null; }
      hide(); away.forEach(o => o.visible = false); above?.off(); haze.near = 1e8; haze.far = 2e8; U.uGrid.value = 0; U.uNums.value = 1; U.uHover.value.set(-999, -999); U.uSel.value.set(-999, -999); shine(overLand(12)); scene.background = new THREE.Color('#efdfb8');
      Object.assign(sun.shadow.camera, { left: -w, right: w, top: w, bottom: -w }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = w / 950; sun.target.position.set(x, 0, z); sun.position.copy(sunDir).multiplyScalar(5500).add(sun.target.position); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
      const sharp = renderer.getPixelRatio(); renderer.setDrawingBufferSize(side, side, 1); renderer.render(scene, top); g.save(); g.clip(cut); g.drawImage(view, i * side, j * side); g.restore();
      renderer.setPixelRatio(sharp); renderer.setSize(vw, vh, false); // and in the same breath the map as it was, so that nobody sees the square
      away.forEach((o, n) => o.visible = were[n]); haze.near = dark; haze.far = deep; rule(); U.uNums.value = +S.nums; U.uSel.value.copy(eyes.sel); litAt = -9; posing = false; light(S.t); posing = true;
      for (const h of HEXES.values()) fogData[slot(h.q, h.r)] = hidden(h.q, h.r) ? 255 : 0; fogTex.needsUpdate = true; if (shown) renderer.render(town ? town.scene : scene, camera);
    }
  } finally { posing = false; turning.clear(); stir = behind = dim = true; if (idle) tell.hidden = !jobs.length; }
  g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = '#3f4330'; g.fillStyle = '#f7f4eb';
  const write = (t: string, x: number, y: number, size: number, gap = 0) => { g.font = `${size}px Neucha, "Comic Sans MS", cursive`; g.letterSpacing = gap + 'px'; g.lineWidth = size / 4; g.strokeText(t, x, y); g.fillText(t, x, y); };
  g.lineWidth = 3; g.strokeStyle = '#8a744a'; g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .55; rimOf(known).forEach(([a, b]) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }); g.restore(); g.strokeStyle = '#3f4330';
  for (const r of REGIONS) { const keys = r.keys.filter(k => seen.has(k)); if (keys.length > 2) write(r.name, ...F.to(...centroid({ ...r, keys })), 34, 7); }
  for (const s of SITES) if (seen.has(key(s.q, s.r))) { const [x, y] = F.to(s.x, s.z); write(s.name, x, y - s.rad * 1.15 * SCALE, s.kind === 'city' ? 34 : 26); }
  stamp(g, L, shownOn(pins?.notes() ?? [], seen));
  return out;
}
// Somebody else moves the party: no time goes by, and Undo takes it back.
function go(q: number, r: number) {
  if (moving || busy) return 'The party is on its way.'; if (!exists(q, r) && there(q, r)) { bring([[q, r] as Spot, ...neighbours(q, r)].map(h => LAND.get(key(...h))).filter(h => h && lies(h.q, h.r))); arrived(); } // it does not wait for its ring
  if (!lies(q, r)) return SHUT; if (!exists(q, r)) return 'Nobody has charted that land yet.';
  if (q === S.q && r === S.r) return null; if (town) leave(); keep(); parted(); halted = ''; delay = 0; if (!BOOK.free) S.mode = aboard(BOOK, S.mode, wet(q, r)); Object.assign(S, { q, r, ice: icy(q, r) || undefined }); look(q, r); settle(); drawInfo(); Object.assign(town ? back : cam.goal, { x: pawn.position.x, z: pawn.position.z }); return null;
}
if (bridge?.button) { const b = createEl('button'), { text, press } = bridge.button; b.className = 'hexbtn'; b.id = 'bridge'; b.textContent = text; b.onclick = press; $('reroll').before(b); }
// A world of shards: the GM opens one more beside the party, and the map begins again with it.
if (shards) {
  const b = $('shard'), box = $('rose'), shutRose = () => { box.hidden = true; b.ariaExpanded = 'false'; }; b.hidden = false; b.onclick = () => { if (!box.hidden) { shutRose(); return; } if (moving || busy) return; box.hidden = false; b.ariaExpanded = 'true'; askWay(box, { ...shards, add: (at, way) => { if (moving || busy) return; save(); shards.add(at, way); } }, [S.q, S.r], () => { shutRose(); b.focus(); }); box.scrollIntoView({ block: 'nearest' }); };
  box.onkeydown = e => { if (e.key === 'Escape') { shutRose(); b.focus(); e.stopPropagation(); } }; drawnRose = () => { (b as HTMLButtonElement).disabled = moving; if (moving || !box.hidden) shutRose(); };
}
const placeOf = (q: number, r: number): string => SITES.find(s => s.q === q && s.r === r)?.name || regionOf.get(key(q, r)) || (!exists(q, r) ? '' : icy(q, r) ? 'Frozen water' : wet(q, r) ? 'Open water' : 'Wild lands');
const live: LiveMap = { party, at: () => [S.q, S.r], go, picture, draw, water, where: placeOf, state: () => ({ ...S, seen: [...seen] }), explored: () => [...seen].sort().join(' ') + '|' + [S.wild, ...ATLAS.map(m => m.seed + '@' + seat(m))].join() + shownAs(L, shownOn(pins?.notes() ?? [], seen)) }, cross = () => { muster(); bridge?.ready(live); };

/* ---------- loop ---------- */
const size = () => { shown = root.clientWidth > 0 && root.clientHeight > 0; if (!shown) return; vw = root.clientWidth; vh = root.clientHeight; idle.wake(); renderer.setSize(vw, vh, false); camera.aspect = vw / vh; camera.updateProjectionMatrix(); shape(); arrange(); strip(); surveyed = 0; banded = ''; title(town ? town.name : realm); omen(); measure(); };
const watch = new ResizeObserver(size); watch.observe(root); end.addEventListener('abort', () => { watch.disconnect(); above?.free(); meter.free(); renderer.dispose(); renderer.forceContextLoss(); }); size(); layer(); settle(); drawInfo(); if (bridge?.near) fly(pawn.position.x, pawn.position.z, 900); else from(pawn.position.x, pawn.position.z, farOff(1)); Object.assign(cam, cam.goal); // the map opens at rest over the party, and nearer to it when it takes over from a flat one
for (const h of HEXES.values()) fogData[slot(h.q, h.r)] = hidden(h.q, h.r) ? 255 : 0; fogTex.needsUpdate = true;
let last = performance.now(), beat = 0;
const bare = (what: THREE.Scene) => meter.part(renderer.shadowMap.needsUpdate ? 'Land, sun shade' : 'Land', () => renderer.render(what, camera));
const told = (): [string, string][] => [['Sharpness', Math.round(renderer.getPixelRatio() / FULL * 100) + '%' + (S.auto ? ' auto' : '')], ['Land sheets', String(SHEETS.length)], ['At rest', idle.resting(performance.now()) ? 'yes' : 'no']];
const gauge = () => { const yes = root.classList.contains('perf'); $('perf').hidden = !yes; meter.show(yes); }; gauge();
view.addEventListener('keydown', e => { if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'p') { root.classList.toggle('perf'); gauge(); e.preventDefault(); } });
// What moves of itself, and is to be seen moving smoothly. Travel, rests and passing time wake the map through light().
const astir = () => held.size || !still(cam, cam.goal) || (town ? townHour !== townGoal : turning.size || rising.size || stir || dim || behind || above && gathering < 1); // in a town the map's own work waits until the party leaves
function frame(now: number) {
  if (gone()) return; if (!shown || posing) { last = now; onFrame(frame); return; }
  if (astir()) idle.wake(now); if (!idle.due(now, town ? town.rain?.mesh.visible : above?.falling)) { last = now; onFrame(frame); return; } // last counts refreshes left out too, so that the first step out of a rest is no longer than any other
  if (extra('auto') && open && !busy && !idle.resting(now) && quality.feed(now - last)) { sharpness(); behind = true; } // before anything is drawn, for this empties the canvas
  meter.begin(); const dt = Math.min(.05, (now - last) / 1000); last = now; const g = cam.goal, e = calm ? 1 : 1 - Math.exp(-dt * 7);
  if (held.size) { const v = g.d * dt * .7, on = (...k: string[]) => k.some(x => held.has(x)) ? 1 : 0, fx = on('arrowright', 'd') - on('arrowleft', 'a'), fz = on('arrowdown', 's') - on('arrowup', 'w'), c = Math.cos(g.yaw), s = Math.sin(g.yaw); g.x += (fx * c + fz * s) * v; g.z += (fz * c - fx * s) * v; g.yaw += (on('q') - on('e')) * dt * 1.6; g.d *= 1 + (on('-') - on('+', '=')) * dt * 1.5; g.tilt += (on('r') - on('f')) * dt; hold(); }
  for (const k of ['x', 'z', 'd', 'yaw', 'tilt'] as const) cam[k] += (g[k] - cam[k]) * e;
  if (town) { townFrame(now, dt); meter.end(told); onFrame(frame); return; }
  const cy = clamp(T.heightAt(cam.x, cam.z), 0, 60) * clamp(1.4 - cam.d / 900), c = Math.cos(cam.tilt); camera.position.set(cam.x + Math.sin(cam.yaw) * c * cam.d, cy + Math.sin(cam.tilt) * cam.d, cam.z + Math.cos(cam.yaw) * c * cam.d);
  camera.position.y = Math.max(camera.position.y, standY(camera.position.x, camera.position.z) + 14); camera.lookAt(cam.x, cy, cam.z); camera.near = Math.max(2, cam.d * .04); camera.far = cam.d * 2 + 14000; camera.updateProjectionMatrix(); haze.near = 2600 + cam.d * 1.5; haze.far = 6200 + cam.d * 2.2; camera.updateMatrixWorld();
  if (!calm) U.uTime.value = now / 1000 % 3600;
  if (stir) { stir = false; turning.clear(); for (const h of HEXES.values()) { const i = slot(h.q, h.r), w = hidden(h.q, h.r) ? 255 : 0; if (fogData[i] !== w) turning.set(i, w); } }
  if (turning.size) { let some = false; for (const [i, w] of turning) { const v = fogData[i]; some = true; fogData[i] = calm ? w : w > v ? Math.min(w, v + Math.ceil(dt * 420)) : Math.max(w, v - Math.ceil(dt * 420)); if (fogData[i] === w) turning.delete(i); } if (some) fogTex.needsUpdate = dim = true; }
  if (rising.size) { for (const [i, t] of rising) { const v = clamp((now - t) / RISE) * 255; fogData[i] = Math.max(1, v); if (v >= 255) rising.delete(i); } fogTex.needsUpdate = dim = true; }
  else if (!complete && open && !spreading && (!jobs.length || charting.stuck)) { complete = now; layer(); boxes(); }
  if (above && gathering < 1) { gathering = calm ? 1 : clamp((now - complete) / GATHER); above.fronts = gathered(); }
  if (behind || ++beat % 5 === 0) tend(now); if (dim && now - shaded > 140) { dim = false; shaded = now; renderer.shadowMap.needsUpdate = true; } // shadows follow what changes, but not every frame
  table.position.x = cam.x; table.position.z = cam.z; shade();
  if (hover && !ptr.size) { U.uHover.value.fromArray(hexUnder(hover[0], hover[1]) || [-999, -999]); } else U.uHover.value.set(-999, -999);
  const big = clamp(cam.d / 620, 1, 7); pawn.scale.setScalar(big); for (const b of bands.children) { b.scale.setScalar(big); (b.userData as Tagged).label.p.y = b.position.y + 36 * big; } routeM.material.color.set(0xfffaf0);
  $('needle').style.transform = `rotate(${cam.yaw - NORTH}rad)`;
  hearths.uniforms.uTime.value = U.uTime.value; hearths.uniforms.uShow.value = extra('weather') ? 1 - HEX.step(2200, 3600, cam.d) : 0;
  if (above) meter.part('Cloud shade', () => above.ready(now / 1000, camera, cam.x, Math.max(0, cy), cam.z, cam.d, standY));
  extra('soft') || above ? shadows.render(scene, camera, extra('soft') ? 15 : 0, above && (d => above.draw(camera, d, haze))) : bare(scene); stand(); drawLabels(); meter.end(told); onFrame(frame);
}
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__map = { S, cam, brew: (list: Front[]) => { fronts = list; iced.forget(); if (above) above.fronts = list; mark(); chill(); omen(); drawInfo(); }, get fronts() { return fronts; }, T, enter, leave, get town() { return town; }, hexUnder, findRoute, renderer, quality, idle, get falling() { return above?.falling; }, fly, camera, scene, SHEETS, HEXES, SITES, ask, jobs, first, get open() { return open; }, rollSaves, settle, title, select: (h: Spot) => { sel = h; drawInfo(); } };
// The other parties take their places: again whenever one of them moves, and whenever more land is there to stand on.
// The markers of the GM's notes, those the players do not see paler than the rest.
function setMarks() {
  if (!pins || gone()) return; for (let i = labels.length; i--;) if (labels[i].sign) labels.splice(i, 1)[0].el.remove(); const full = new Map<string, number>();
  for (const n of pins.notes()) {
    if (!n.sign || !exists(...n.at)) continue; const k = key(...n.at), i = full.get(k) ?? 0, [a, b] = L.fromMap(...markAt(i)), [cx, cz] = hexCentre(...n.at), x = cx + a, z = cz + b; full.set(k, i + 1);
    const el = createDiv(); el.className = n.shown ? 'lab sign' : 'lab sign unseen'; fill(el, drawnSign(n.sign)); $('labels').append(el); labels.push({ el, w: el.offsetWidth, h: el.offsetHeight, p: new THREE.Vector3(x, standY(x, z) + 4, z), hex: n.at, sign: true, pri: 9, reach: 5200 });
  }
}
if (pins) pins.onchange = setMarks;
function muster() {
  setMarks();
  if (!desk || gone()) return; for (const b of bands.children) { (b.userData as Tagged).label.el.remove(); labels.splice(labels.indexOf((b.userData as Tagged).label), 1); } bands.clear(); const full = new Map([[key(S.q, S.r), 1]]);
  for (const p of desk.parties()) {
    if (p.here || !exists(...p.at)) continue; const k = key(...p.at), n = full.get(k) || 0, [a, b] = spot(...p.at), x = a + (n ? Math.cos(n * 2.1) * 24 : 0), z = b + (n ? Math.sin(n * 2.1) * 24 : 0), m = foot.clone(); full.set(k, n + 1); // side by side in one hex
    m.children.forEach((o, i) => { if (i === 1 || i === 3) (o as THREE.Mesh).material = COLORS[p.side]; o.castShadow = true; }); m.visible = true; m.position.set(x, standY(x, z) + .2, z); bands.add(m);
    const el = createDiv(); el.className = 'lab band'; el.textContent = p.name; $('labels').append(el); m.userData.label = { el, w: el.offsetWidth, h: el.offsetHeight, p: new THREE.Vector3(x, 0, z), band: true, pri: 0, reach: 16000 }; labels.unshift((m.userData as Tagged).label);
  }
  dim = true;
}
if (desk) { Object.assign(desk, { map: live, picked: () => town ? null : sel, look: ([q, r]: Spot) => { if (town) leave(); const [x, z] = spot(q, r); shut(); fly(x, z, 480); sel = [q, r]; drawInfo(); }, onchange: () => { muster(); if (sel && !moving) drawInfo(); } }); } muster();
measure(); onFrame(frame); say('Ready', 1);
onFrame(() => onFrame(() => { Object.assign($('load').style, { opacity: 0, pointerEvents: 'none' }); window.setTimeout(() => $('load').remove(), 750); }));
if (!open) {
  progress();
  try { await unroll(() => progress()); }
  catch (e) { console.error(e); $('note').textContent = 'The rest of the map could not be drawn. Reload the page to try again.'; return; }
  open = true; $('note').hidden = true; spread(); if (!moving && sel) drawInfo();
} charting.run(); if (!gone()) cross();

/* ---------- whether this land is kept on this device ---------- */
// Nothing is written before somebody has said so. How much it will be is only known once it is all made; so much is a sheet of the continent, and one of coast and sea.
const WEIGHS = [8e6, 5e6], card = $('keepland'), put = (markup: string) => { fill(card, markup); card.hidden = false; };
lost = full => { put(`<p>${full ? 'This device has no room to keep more of this land.' : 'No more of this land could be kept on this device.'} What is kept stays, and the rest is made again each time.</p><div><button class="hexbtn" id="kept-ok">OK</button></div>`); $('kept-ok').onclick = () => { card.hidden = true; }; };
asks = () => {
  if (gone() || root.classList.contains('player')) return; const all = new Set([...SHEETS.map(s => s.sx + ',' + s.sy), ...jobs]), size = [...all].reduce((n, k) => n + WEIGHS[+isCoast(L, k)], 0);
  put(`<h2>Keep this land on this device?</h2><p>It opens much faster next time. It takes about ${sizeOf(Math.ceil(size / 1e7) * 1e7).replace(' ', '\u00a0')}, and you can remove it ${bridge ? 'in the plugin settings' : 'on the page with your worlds'}.</p><div><button class="hexbtn main" id="kept-yes">Keep</button><button class="hexbtn" id="kept-no">Not now</button></div>`);
  for (const [id, yes] of [['kept-yes', true], ['kept-no', false]] as const) $(id).onclick = () => { card.hidden = true; logOf(whose, ATLAS, S.wild).then(l => l?.decide(yes)).catch(e => console.error(e)); decide(yes); /* written here, for the worker only hears of it after the sheet it is at */ view.focus({ preventScroll: true }); };
}; if (unsaid) asks();
}
