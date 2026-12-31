// Runs the workshop off the page's own thread.
import { workshop } from './workshop';
import type { Spot } from './types';

let make: ReturnType<typeof workshop>;
/** First the maps, once; then a sheet at a time. */
type Asked = { maps?: Parameters<typeof workshop>[0]; wild: number; sx: number; sy: number; at?: Spot };
self.onmessage = async ({ data: d }: MessageEvent<Asked>) => {
  if (d.maps) { make = workshop(d.maps, d.wild); postMessage({ up: 1 }); return; }
  try {
    const s = await make(d.sx, d.sy, (t, f) => postMessage({ t, f }), d.at, (p, own) => postMessage({ p }, own));
    postMessage({ s }, s.own);
  } catch (x) { postMessage({ x: String(x instanceof Error && x.stack || x) }); }
};
// The types of a page, not of a worker, are loaded; this is the worker's own call.
declare function postMessage(message: unknown, transfer?: Transferable[]): void;
