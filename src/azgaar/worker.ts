// Runs makeWorld off the page's own thread, and draws Azgaar's map for the page to show. The world is laid out in both kinds of hexes, so that the page can show either at once.
import { makeWorld } from './make';
import { chartOf, hexOn } from '../generator/chart';
import type { Size } from '../generator/hex';
import { openIn } from '../generator/shards';
import { overview } from './overview';
import { portrait } from './portrait';

self.onmessage = async ({ data: { seed, size, shard, width, height } }: MessageEvent<{ seed: string; size: Size; shard: boolean; width: number; height: number }>) => {
  try {
    const { world, chart } = await makeWorld(seed, size, (text, share) => postMessage({ text, share }), shard), lies = openIn(chart), hex = hexOn(chart), open = (x: number, y: number) => lies(...hex(x, y)), picture = portrait(world, width, height, open);
    postMessage({ name: world.name, picture, charts: { pointy: chart, flat: chartOf(world, 'flat', size, chart.open) }, overview: overview(world, chart, open) }, [picture.buffer]);
  } catch (x) { postMessage({ failed: String(x instanceof Error && x.stack || x) }); }
};
// The types of a page, not of a worker, are loaded; this is the worker's own call.
declare function postMessage(message: unknown, transfer?: Transferable[]): void;
