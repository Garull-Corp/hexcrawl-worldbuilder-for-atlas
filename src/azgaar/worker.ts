// Runs makeWorld off the page's own thread, and draws Azgaar's map for the page to show. The world is laid out in both kinds of hexes, so that the page can show either at once.
import { makeWorld } from './make';
import { chartOf } from '../generator/chart';
import type { Size } from '../generator/hex';
import { overview } from './overview';
import { portrait } from './portrait';

self.onmessage = async ({ data: { seed, size, width, height } }: MessageEvent<{ seed: string; size: Size; width: number; height: number }>) => {
  try {
    const { world, chart } = await makeWorld(seed, size, (text, share) => postMessage({ text, share })), picture = portrait(world, width, height);
    postMessage({ name: world.name, picture, charts: { pointy: chart, flat: chartOf(world, 'flat', size) }, overview: overview(world, chart) }, [picture.buffer]);
  } catch (x) { postMessage({ failed: String(x instanceof Error && x.stack || x) }); }
};
// The types of a page, not of a worker, are loaded; this is the worker's own call.
declare function postMessage(message: unknown, transfer?: Transferable[]): void;
