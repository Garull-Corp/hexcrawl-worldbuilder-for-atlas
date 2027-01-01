// Keeps finished sheets on this device, and brings them back in place of making them again. The seed stays the truth: what is missing, damaged or of another version is made as ever.
// Every sheet is matched to those before it, so they come back in the order they were made in, and what no longer fits that order goes, with all after it.
import { key } from './hex';
import { shop } from './workshop';
import type { Remains } from './workshop';
import type { Ground, Make, MapSheet, OldSheet, PackedSheet, Packed } from './types';

/** What a journey has on this device. keep: whether its land is to be kept, or undefined while nobody has been asked. order: its sheets as they were made. */
export interface Log {
  keep: boolean | undefined; order: string[];
  read(n: number): Promise<Stored>;
  /** Throws an error called Gone when somebody else has removed or changed it meanwhile, and a QuotaExceededError when there is no room. */
  add(n: number, sheet: Stored): Promise<void>;
  /** Forgets the sheet at n and all after it. */
  cut(n: number): Promise<void>;
  decide(keep: boolean): Promise<void>;
}
type Plain = Pick<Ground, 'sx' | 'sy' | 'ox' | 'oz' | 'sites' | 'rivers' | 'hexes' | 'regions' | 'roads' | 'roadPaths' | 'riverHexes' | 'canyonHexes' | 'outflow' | 'peaks' | 'dunes'>;
/** A sheet as it is kept. body: all its numbers in a row, and gaps: where they belong. sharp: the larger pictures, which the page opens by itself. */
export interface Stored { plain: Plain; gaps: unknown; body: Blob; sharp: [Blob, Blob]; bytes: number }

const PLAIN: (keyof Plain)[] = ['sx', 'sy', 'ox', 'oz', 'sites', 'rivers', 'hexes', 'regions', 'roads', 'roadPaths', 'riverHexes', 'canyonHexes', 'outflow', 'peaks', 'dunes'], GZIP = 'application/gzip';
const KINDS = { Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Float32Array };
/** In place of an array of numbers: its kind, and its bytes from a to b. */
interface Gap { kind: keyof typeof KINDS; a: number; b: number }
type Tree = { [k: string]: unknown };

const press = async (parts: BlobPart[]) => new Blob([await new Response(new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'))).blob()], { type: GZIP });
/** The bytes of a picture, whether it was made just now or kept. */
export const opened = (b: Blob): Promise<ArrayBuffer> => b.type === GZIP ? new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.arrayBuffer();

/** Takes the numbers out of a finished sheet at once, for they are about to be handed over. What it gives back packs them, which takes a moment. */
export function freeze(t: Ground, { H, shore, low, clusters, sharp }: Packed, old: OldSheet): () => Promise<Stored> {
  const all: ArrayBufferView[] = []; let end = 0;
  const walk = (v: unknown): unknown => {
    if (ArrayBuffer.isView(v)) { const a = end; all.push(v); return { kind: v.constructor.name, a, b: end += v.byteLength }; }
    return Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, o]) => [k, walk(o)])) : v;
  };
  const gaps = walk({ H, shore, low, clusters, rims: { H: old.H, sdf: old.sdf, col: old.col } }), body = new Uint8Array(end), plain = Object.fromEntries(PLAIN.map(k => [k, t[k]])) as unknown as Plain; let at = 0;
  for (const v of all) { body.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), at); at += v.byteLength; }
  return async () => { const b = await press([body]), s: [Blob, Blob] = [await press([sharp[0]]), await press([sharp[1]])]; return { plain, gaps, body: b, sharp: s, bytes: b.size + s[0].size + s[1].size + JSON.stringify([plain, gaps]).length }; };
}
/** A kept sheet as the page gets it, and what later sheets match themselves to. Throws if any of it is missing. */
export async function thaw({ plain, gaps, body, sharp }: Stored): Promise<{ sheet: PackedSheet; old: Remains }> {
  const all = await opened(body), own: ArrayBuffer[] = []; let end = 0;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk); if (!v || typeof v !== 'object') return v; const { kind, a, b } = v as Gap;
    if (kind in KINDS) { end = Math.max(end, b); const o = all.slice(a, b); own.push(o); return new KINDS[kind](o); } return Object.fromEntries(Object.entries(v as Tree).map(([k, o]) => [k, walk(o)]));
  };
  const { rims, ...rest } = walk(gaps) as Packed & { rims: Pick<OldSheet, 'H' | 'sdf' | 'col'> }; if (end !== all.byteLength || !sharp[0].size || !sharp[1].size) throw Error('a kept sheet is not whole');
  const { sx, sy, ox, oz, sites, rivers, hexes, regions, roads, roadPaths, riverHexes, canyonHexes, outflow, peaks, dunes } = plain, mine = new Set([rims.H, rims.sdf, rims.col].flatMap(r => [r.side.buffer, r.top.buffer, r.foot.buffer]));
  return { sheet: { ...rest, sharp, own: own.filter(b => !mine.has(b)), sx, sy, ox, oz, sites, rivers, hexes, regions, roads, roadPaths, riverHexes, canyonHexes }, old: { sx, sy, ox, oz, sites, roads, outflow, peaks, dunes, hexes, low: rest.H.slice(), ...rims } };
}

export interface Keeper { make: Make; /** Whether this land is to be kept, now that somebody was asked. */ decide: (keep: boolean) => void; /** Done once all that is finished is also written. */ settled(): Promise<void> }
/** saved: the journey's sheets, in its order. ask: nobody has said yet whether to keep this land. lost: no more of it can be kept; full: for want of room. */
export function keeper(maps: MapSheet[], wild: number, saved: string[], opening: Promise<Log | null>, { ask, lost }: { ask: () => void; lost: (full: boolean) => void }): Keeper {
  let log: Log | null = null, keep: boolean | undefined = false, held: Stored[] = [], n = 0, saving: Promise<void> = Promise.resolve();
  const { make, take, planned } = shop(maps, wild, (...sheet) => { if (!log || keep === false) return; const packed = freeze(...sheet); then(async () => { if (keep === false) return; held.push(await packed()); if (keep) await write(); }); });
  const fail = (e: unknown) => { const { name } = e as Error; keep = false; held = []; if (name === 'Gone') return; console.error(e); lost(name === 'QuotaExceededError'); };
  const then = (f: () => Promise<void>) => { saving = saving.then(f).catch(fail); }, write = async () => { while (held.length) { await log.add(n, held[0]); n++; held.shift(); } };
  const grown = (k: string) => { const [x, y] = k.split(',').map(Number); return !planned(x, y); };

  const gates: { k: string; there: Promise<PackedSheet | null>; open: (s: PackedSheet | null) => void; given?: boolean }[] = [];
  const begun = opening.then(async l => {
    if (!l) return; const due = saved.filter(grown); let i = 0; n = l.order.findIndex(k => grown(k) && due[i++] !== k); if (n < 0) n = l.order.length; else await l.cut(n);
    log = l; keep = l.keep; for (const k of l.order.slice(0, n)) { let open: (s: PackedSheet | null) => void; gates.push({ k, there: new Promise(r => open = r), open }); } if (keep === undefined) ask();
  }).catch(e => { console.error(e); log = null; });
  const back = begun.then(async () => {
    for (const [i, g] of gates.entries()) {
      try { const { sheet, old } = await thaw(await log.read(i)); if (!take(old)) throw Error('a kept sheet is of other land'); g.open(sheet); }
      catch (e) { console.warn('Kept land is made again from here on.', e); n = i; for (const o of gates.slice(i)) o.open(null); await log.cut(i).catch(() => { log = null; }); return; }
    }
  });
  return {
    async make(sx, sy, tell, at, part) {
      await begun; const k = key(sx, sy), i = gates.findIndex(g => g.k === k), s = i < 0 ? null : await gates[i].there;
      if (s) { if (gates[i].given) return (await thaw(await log.read(i))).sheet; gates[i].given = true; return s; } // asked for again, because it never reached the page
      await back; await saving; return make(sx, sy, tell, at, part); // a sheet takes all of this thread, and nothing would be written until the last one is made
    },
    decide(yes) { if (log && keep === undefined) then(async () => { await log.decide(yes); keep = yes; if (yes) await write(); else held = []; }); }, settled: () => back.then(() => saving),
  };
}
