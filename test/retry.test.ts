// Land that failed and is made again must be the land it would have been: a sheet takes names and roads before there is any ground.
import { expect, it } from 'vitest';
import { growSheet, newWorld } from '../src/generator/world';
import { workshop } from '../src/generator/workshop';
import type { Spot } from '../src/generator/types';
import { ATLAS } from '../src/maps';
import { fingerprint } from './fingerprint';
import golden from './golden.json';

it('is the same land after failures, and so is the land after it', async () => {
  const make = workshop(ATLAS, 424242), [first, north, west] = golden, fails = (g: typeof first, when: string) => expect(make(g.x, g.y, t => { if (t === when) throw Error('no memory'); })).rejects.toThrow('no memory');
  await make(first.x, first.y, () => {}, first.at as Spot, async () => {});
  await fails(north, 'Tracing the coastline'); await fails(north, 'Planting the forest'); expect(north).toMatchObject(await fingerprint(await make(north.x, north.y, () => {})));
  await fails(west, 'Tracing the coastline'); expect(west).toMatchObject(await fingerprint(await make(west.x, west.y, () => {})));
}, 120_000);

it('goes back to the world as it was, as often as it takes', () => {
  const order: Spot[] = [[0, 0], [-1, 0], [-1, -1], [0, -1]];
  const grow = (tries: number, back: boolean) => { const W = newWorld(ATLAS, 80190); return order.map(([x, y], i) => { const once = () => { const p = W.plan(x, y) || growSheet(x, y, W); W.learn(p); return p; }; if (i === 1) for (let n = 0; n < tries; n++) { const undo = W.mark(); once(); if (back) undo(); } return JSON.stringify(once()); }); };
  const was = grow(0, true); expect(grow(1, true)).toEqual(was); expect(grow(3, true)).toEqual(was); expect(grow(1, false)).not.toEqual(was); // without going back it is other land
});
