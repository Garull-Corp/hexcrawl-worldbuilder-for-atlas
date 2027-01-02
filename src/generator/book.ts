// Where kept land lies: in the browser's own database, which in Obsidian is in the app's data folder, outside the vault, so nothing of it is synced. The worker writes the land, and the pages with the settings list it.
import type { Log, Stored } from './keeper';
import type { MapSheet } from './types';
import { endingOf } from './hex';
import type { Sized, Topped } from './hex';

/** The land of one journey. land: what it was made from, see markOf. order: its sheets as they were made. opened: when, in milliseconds. */
export interface Trip { id: string; name: string; land: string; keep: boolean; order: string[]; bytes: number; opened: number }
/** What the page tells of a journey. world and party: whose it is; name: what it is listed as; land: the version of the generator. */
export interface Title { world: string; party: string; name: string; land: string }
type Row = Stored & { id: string; n: number };

/** A world by its seed, its size and the kind of its hexes, whatever is later changed about it. */
export const worldKey = (of: { seed: number } & Topped & Sized) => of.seed + endingOf(of);
/** Two numbers of 53 bits that come out otherwise as soon as one letter does. Not for secrets. */
export function digest(text: string): string {
  const half = (seed: number) => { let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (b & 2097151) + (a >>> 0)).toString(36); };
  return half(1) + '-' + half(2);
}
/** All that the land comes from but the order of its sheets. What a map is called makes no land. */
export const markOf = (maps: MapSheet[], wild: number, land: string) => digest(JSON.stringify([land, wild, maps.map(m => ({ ...m, name: '' }))]));
export const sizeOf = (bytes: number) => bytes < 995e6 ? `${Math.max(1, Math.round(bytes / 1e6))} MB` : `${(bytes / 1e9).toFixed(1)} GB`;

/** What the lists say of a journey's land. */
export const toldOf = (t: Trip) => !t.keep ? 'Not kept' : t.order.length ? `${sizeOf(t.bytes)}, last opened ${new Date(t.opened).toLocaleDateString()}` : 'Kept from its next opening';

const can = () => typeof indexedDB !== 'undefined' && typeof CompressionStream !== 'undefined';
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('hexcrawl-land', 1); AbortSignal.timeout(4000).onabort = () => no(Error('the database does not answer'));
  r.onupgradeneeded = () => { r.result.createObjectStore('trips', { keyPath: 'id' }); r.result.createObjectStore('sheets', { keyPath: ['id', 'n'] }); };
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = () => no(r.error);
});
const got = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** Does f in one go: all of it is written, or nothing. */
async function within<T>(db: IDBDatabase, mode: IDBTransactionMode, f: (trips: IDBObjectStore, sheets: IDBObjectStore) => Promise<T>): Promise<T> {
  const t = db.transaction(['trips', 'sheets'], mode), end = new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = () => no(t.error ?? Error('not written')); }); end.catch(() => {});
  let out: T; try { out = await f(t.objectStore('trips'), t.objectStore('sheets')); } catch (e) { try { t.abort(); } catch { /* it has ended by itself, and says why */ } await end.catch((why: Error) => { if (t.error) throw why; }); throw e; }
  await end; return out;
}
const from = (id: string, n = 0) => IDBKeyRange.bound([id, n], [id, Infinity]);
const gone = () => Object.assign(Error('the kept land was removed or changed meanwhile'), { name: 'Gone' });

/** What this device has of a journey's land, or null where nothing can be kept. Land from other maps or another version of the generator goes: it would never be shown again. */
export async function logOf({ world, party, name, land }: Title, maps: MapSheet[], wild: number): Promise<Log | null> {
  if (!can()) return null;
  try {
    const db = await open(), id = [world, wild, party].join(':'), mark = markOf(maps, wild, land), mine = async (trips: IDBObjectStore) => { const t = await got(trips.get(id) as IDBRequest<Trip | undefined>); if (!t?.keep || t.land !== mark) throw gone(); return t; };
    const trip = await within(db, 'readwrite', async (trips, sheets) => {
      const t = await got(trips.get(id) as IDBRequest<Trip | undefined>); if (!t) return null; if (t.land !== mark) { sheets.delete(from(id)); Object.assign(t, { land: mark, order: [], bytes: 0 }); } t.name = name; t.opened = Date.now(); trips.put(t); return t;
    });
    return {
      keep: trip?.keep, order: trip?.order ?? [],
      read: n => within(db, 'readonly', async (_, sheets) => { const s = await got(sheets.get([id, n]) as IDBRequest<Row | undefined>); if (!s) throw gone(); return s; }),
      add: (n, s) => within(db, 'readwrite', async (trips, sheets) => { const t = await mine(trips); if (t.order.length !== n) throw gone(); t.order.push([s.plain.sx, s.plain.sy].join()); t.bytes += s.bytes; sheets.put({ ...s, id, n } satisfies Row); trips.put(t); }),
      cut: n => within(db, 'readwrite', async (trips, sheets) => { const t = await mine(trips); for (const s of await got(sheets.getAll(from(id, n)) as IDBRequest<Row[]>)) t.bytes -= s.bytes; t.bytes = n ? Math.max(0, t.bytes) : 0; t.order.length = Math.min(n, t.order.length); sheets.delete(from(id, n)); trips.put(t); }),
      decide: keep => within(db, 'readwrite', async trips => { const t = await got(trips.get(id) as IDBRequest<Trip | undefined>); if (t?.keep === keep && t.land === mark) return; trips.put({ id, name, land: mark, keep, order: [], bytes: 0, opened: Date.now() } satisfies Trip); }),
    };
  } catch (e) { console.warn('Land cannot be kept here.', e); return null; }
}

const once = async <T>(mode: IDBTransactionMode, f: (trips: IDBObjectStore, sheets: IDBObjectStore) => Promise<T>) => { const db = await open(); try { return await within(db, mode, f); } finally { db.close(); } };
const drop = (which: (t: Trip) => boolean) => can() ? once('readwrite', async (trips, sheets) => { for (const t of await got(trips.getAll() as IDBRequest<Trip[]>)) if (which(t)) { trips.delete(t.id); sheets.delete(from(t.id)); } }) : Promise.resolve();
/** Every journey somebody was asked about, the last opened first. */
export const trips = async (): Promise<Trip[]> => can() ? (await once('readonly', t => got(t.getAll() as IDBRequest<Trip[]>))).sort((a, b) => b.opened - a.opened) : [];
/** Takes the land of a journey off this device, or that of all of them. Its next opening asks again. */
export const dropTrip = (id?: string) => drop(t => id === undefined || t.id === id);
/** The same for a world that is deleted. */
export const dropWorld = (world: string) => drop(t => t.id.startsWith(world + ':'));
/** Keeps the land of a journey after all, from its next opening. */
export const keepTrip = (id: string) => once('readwrite', async trips => { const t = await got(trips.get(id) as IDBRequest<Trip | undefined>); if (t) trips.put({ ...t, keep: true }); });
