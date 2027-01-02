// The same for a generated world, whose coasts are grown to its land: kept and made anew must meet without a seam. Apart from keeper.test.ts, so that the two run at the same time.
import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { makeWorld } from '../src/azgaar/make';
import { logOf } from '../src/generator/book';
import { sheetsOf } from '../src/generator/chart';
import { POINTY } from '../src/generator/hex';
import { keeper } from '../src/generator/keeper';
import type { Spot } from '../src/generator/types';
import { isCoast } from '../src/map/rings';
import { fingerprint, unpacked } from './fingerprint';

it('brings a generated world back, and its next coast is the one it would have been', async () => {
  const { chart } = await makeWorld('1'), maps = sheetsOf(chart), book = () => logOf({ world: '1', party: '', name: 'One', land: 'v1' }, maps, 7), quiet = { ask: () => {}, lost: () => {} };
  const made: Spot[] = [[-2, -3], [-1, -3], [-2, -4]], next: Spot = [-1, -4], coasts = ['-2,-4'], a = keeper(maps, 7, [], book(), quiet), was = [];
  for (const [i, at] of made.entries()) { was.push(await fingerprint(await a.make(...at, () => {}))); if (!i) a.decide(true); } await a.settled(); expect(made.map(at => isCoast(POINTY, at.join()))).toEqual([false, false, true]); expect(isCoast(POINTY, next.join())).toBe(true);
  const b = keeper(maps, 7, coasts, book(), quiet), tell = () => { throw Error('made again'); }; for (const [i, at] of [...made.entries()].reverse()) expect(await fingerprint(await unpacked(await b.make(...at, tell)))).toEqual(was[i]); // in whatever order the page asks
  expect(await fingerprint(await b.make(...next, () => {}))).toEqual(await fingerprint(await a.make(...next, () => {})));
}, 120_000);
