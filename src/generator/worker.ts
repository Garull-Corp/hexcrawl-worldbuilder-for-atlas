// Runs the workshop off the page's own thread.
import { logOf } from './book';
import type { Title } from './book';
import { keeper } from './keeper';
import type { Keeper, Log } from './keeper';
import type { MapSheet, Spot } from './types';

let shop: Keeper;
/** First the maps, once; then a sheet at a time. saved: the journey's sheets. title: whose land it is, if it may be kept. keep: whether it is to be. */
type Asked = { maps?: MapSheet[]; wild: number; saved: string[]; title?: Title; keep?: boolean; sx: number; sy: number; at?: Spot };
self.onmessage = async ({ data: d }: MessageEvent<Asked>) => {
  if (d.maps) { postMessage({ up: 1 }); shop = keeper(d.maps, d.wild, d.saved, d.title ? logOf(d.title, d.maps, d.wild) : Promise.resolve<Log | null>(null), { ask: () => postMessage({ ask: 1 }), lost: full => postMessage({ lost: 1, full }) }); return; }
  if (d.keep !== undefined) { shop.decide(d.keep); return; }
  try {
    const s = await shop.make(d.sx, d.sy, (t, f) => postMessage({ t, f }), d.at, (p, own) => postMessage({ p }, own));
    postMessage({ s }, s.own);
  } catch (x) { postMessage({ x: String(x instanceof Error && x.stack || x) }); }
};
// The types of a page, not of a worker, are loaded; this is the worker's own call.
declare function postMessage(message: unknown, transfer?: Transferable[]): void;
