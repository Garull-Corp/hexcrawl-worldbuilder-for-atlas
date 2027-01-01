// Worlds of every size, each made once for all the tests of a file.
import { makeWorld } from '../src/azgaar/make';
import { chartOf } from '../src/generator/chart';
import { SIZES } from '../src/generator/hex';
import type { Size, Tops } from '../src/generator/hex';

export const SEEDS = ['1', '577584713', '31'], SIDE = { small: 2, medium: 3, large: 4 }, all = SIZES.flatMap(s => (['pointy', 'flat'] as const).map(t => [s, t] as const));
const made = new Map<string, ReturnType<typeof makeWorld>>();
export const world = (seed: string, size: Size) => { const k = seed + size; if (!made.has(k)) made.set(k, makeWorld(seed, size)); return made.get(k)!; };
export const laid = async (seed: string, size: Size, tops: Tops) => { const { world: A, chart } = await world(seed, size); return tops === 'flat' ? chartOf(A, tops, size) : chart; };
