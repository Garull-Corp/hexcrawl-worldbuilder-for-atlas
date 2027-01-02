// What this browser keeps of the generated worlds.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Chart } from '../src/generator/chart';
import type { State } from '../src/party/journey';
import { forget, journeyIn, keep, worldOf, worlds } from '../src/start/worlds';
import '../src/web/store';

const chart = (name: string) => ({ v: 1, name, seed: 1, home: 0, ground: 'p', country: 'a', countries: ['home'], towns: [], dangers: [], regions: [], rivers: [], roads: [] }) as Chart;
let box: Map<string, string>, room = Infinity;
beforeEach(() => { box = new Map(); room = Infinity; vi.stubGlobal('window', { localStorage: { getItem: (k: string) => box.get(k) ?? null, removeItem: (k: string) => { box.delete(k); }, setItem: (k: string, v: string) => { if (v.length > room) throw new Error('full'); box.set(k, v); } } }); });

it('keeps worlds, the newest first', () => { expect(keep('1', chart('Sagria'))).toBe(true); expect(keep('2', chart('Cuthia'))).toBe(true); expect(worlds().map(w => w.name)).toEqual(['Cuthia', 'Sagria']); expect(worldOf('1')).toEqual(chart('Sagria')); expect(worldOf('3')).toBeNull(); });
it('says so when there is no room', () => { room = 40; expect(keep('1', chart('Sagria'))).toBe(false); expect(worlds()).toEqual([]); });
it('gives every world a journey of its own, apart from the one the plugin may still fetch', () => {
  box.set('bano-fjord-3d', '{"q":5}'); keep('1', chart('Sagria')); keep('2', chart('Cuthia')); journeyIn('1').write({ q: 9 } as State); expect(journeyIn('1').read().state).toEqual({ q: 9 }); expect(journeyIn('2').read().state).toBeNull(); expect(box.get('bano-fjord-3d')).toBe('{"q":5}');
});
it('forgets a world with its journey, and no other', () => { keep('1', chart('Sagria')); keep('2', chart('Cuthia')); journeyIn('1').write({ q: 9 } as State); forget('1'); expect(worldOf('1')).toBeNull(); expect(journeyIn('1').read().state).toBeNull(); expect(worlds().map(w => w.id)).toEqual(['2']); });
