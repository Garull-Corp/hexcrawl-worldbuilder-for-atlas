// Runs makeWorld off the page's own thread, and draws Azgaar's map for the page to show.
import { makeWorld } from './make';
import { overview } from './overview';
import { portrait } from './portrait';

self.onmessage = async ({ data: { seed, width, height } }: MessageEvent<{ seed: string; width: number; height: number }>) => {
  try {
    const { world, chart } = await makeWorld(seed, (text, share) => postMessage({ text, share })), picture = portrait(world, width, height);
    postMessage({ name: world.name, picture, chart, overview: overview(world, chart) }, [picture.buffer]);
  } catch (x) { postMessage({ failed: String(x instanceof Error && x.stack || x) }); }
};
// The types of a page, not of a worker, are loaded; this is the worker's own call.
declare function postMessage(message: unknown, transfer?: Transferable[]): void;
