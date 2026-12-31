// A sheet that was finished but never reached the page is asked for again. In a file of its own, so that it runs beside retry.test.ts.
import { expect, it } from 'vitest';
import { workshop } from '../src/generator/workshop';
import type { Spot } from '../src/generator/types';
import { ATLAS } from '../src/maps';
import { fingerprint } from './fingerprint';
import golden from './golden.json';

it('is made again as the same land, and so is the land after it', async () => {
  const make = workshop(ATLAS, 424242), [first, north, west] = golden; await make(first.x, first.y, () => {}, first.at as Spot, async () => {});
  await make(north.x, north.y, () => {}); expect(north).toMatchObject(await fingerprint(await make(north.x, north.y, () => {})));
  expect(west).toMatchObject(await fingerprint(await make(west.x, west.y, () => {})));
}, 120_000);
