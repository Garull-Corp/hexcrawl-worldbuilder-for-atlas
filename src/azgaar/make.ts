// Makes a new world: Azgaar's generator gives the land and who lives there, and chart.ts lays it out in hexes.
import { chartOf, mapOf, type AzgaarWorld, type Chart } from '../generator/chart';
import { latticeOf, rng, shareOf } from '../generator/hex';
import type { Size } from '../generator/hex';
import { generate } from './generator.worker.js';

// Shapes of land that make a continent to walk across, and how often each comes up. The others are mostly sea, or have none.
const SHAPES: [string, number][] = [['pangea', 5], ['continents', 4], ['oldWorld', 4], ['tectonics', 3], ['peninsula', 1], ['highIsland', 1], ['mediterranean', 1], ['isthmus', 1], ['fractious', 1]], ALL = SHAPES.reduce((s, v) => s + v[1], 0);
const LEAST = .37, TRIES = 14;

/** Towns and realms are asked for by the area. The points are not: with fewer of them Azgaar's shapes fill the whole map, and there is hardly any sea. shard: only the realm where the journey begins is open. */
export async function makeWorld(seed: string, size: Size = 'large', tell: (text: string, share: number) => unknown = () => {}, shard = false): Promise<{ world: AzgaarWorld; chart: Chart }> {
  const share = shareOf(latticeOf({ size })), R = rng([...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261));
  for (let n = 1; ; n++) {
    let p = R() * ALL, i = 0; while ((p -= SHAPES[i][1]) > 0 && i < SHAPES.length - 1) i++;
    const world = await generate({ seed: n > 1 ? `${seed}-${n}` : seed, ...mapOf(size), points: 10000, burgs: Math.round(130 * share), states: Math.round(9 * share), cultures: 'english', template: SHAPES[i][0], least: n < TRIES ? LEAST : 0 }, tell);
    if (world) { await tell('Drawing the map', .98); return { world, chart: chartOf(world, 'pointy', size, shard) }; } // too much sea: another try
  }
}
