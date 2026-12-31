// The places that open in 3D: the plugin finds each by its link, and whatever outline a drawing gives a city's house, it comes out whole and with a closed roof.
import { describe, expect, it } from 'vitest';
import { area, convex, roofOver, tidy } from '../src/map/city';
import { city as cityOf, village as villageOf } from '../src/obsidian/places';
import type { City, Town, Village } from '../src/generator/types';

type P2 = [number, number];
const pairs = (a: number[]) => a.flatMap((v, i) => i % 2 ? [] : [[v, a[i + 1]] as P2]), sum = (p: P2[][]) => p.reduce((s, q) => s + Math.abs(area(q)), 0);
const files = import.meta.glob<City>('../src/data/cities/*.json', { import: 'default', eager: true }), villages = Object.values(import.meta.glob<Village>('../src/data/villages/*.json', { import: 'default', eager: true }));
const townOf = (p: City | Village) => ({ name: p.name, link: p.link }) as Town, drawnBy = (p: City | Village) => { const u = new URL(p.link); expect(u.searchParams.get('name')).toBe(p.name); return u.pathname; };

describe('roofs', () => {
  it('give an oblong house two slopes and two gables', () => {
    const r = roofOver([[0, 0], [10, 0], [10, 6], [0, 6]]);
    expect(r.faces.length).toBe(2); expect(r.gables.length).toBe(2); expect(r.top).toBeCloseTo(3); expect(sum(r.faces.map(f => f.p))).toBeCloseTo(60);
    for (const g of r.gables) expect(Math.max(...g.at.map(a => a.y))).toBeCloseTo(3);
  });
  it('give it four slopes when hipped', () => { const r = roofOver([[0, 0], [10, 0], [10, 6], [0, 6]], true); expect(r.faces.length).toBe(4); expect(r.gables.length).toBe(0); expect(sum(r.faces.map(f => f.p))).toBeCloseTo(60); });
  it('need an L cut in two', () => { const parts = convex([[0, 0], [12, 0], [12, 5], [5, 5], [5, 12], [0, 12]]); expect(parts.length).toBe(2); expect(sum(parts)).toBeCloseTo(95); });
});

describe.each(Object.values(files).map(c => [c.name, c] as const))('%s', (name, city) => {
  it('is found by its link, and only by that', async () => { expect(drawnBy(city)).toBe('/city-generator/'); expect(await cityOf(townOf(city))()).toBe(city); expect(cityOf({ ...townOf(city), link: city.link + '1' })).toBeUndefined(); });
  it('has no house that loses ground or stands open to the sky', () => {
    const wrong: string[] = []; // corners under 3 square metres are left off on purpose, and a house may have two
    city.houses.forEach(([, , ...o], i) => {
      const p = tidy(pairs(o)), parts = convex(p), whole = Math.abs(area(p)); if (Math.abs(sum(parts) - whole) > Math.max(6, whole * .02)) wrong.push(`${i} is cut wrongly: ${sum(parts)} of ${whole}`);
      for (const q of parts) for (const hip of [false, true]) { const r = roofOver(q, hip), a = Math.abs(area(q)); if (Math.abs(sum(r.faces.map(f => f.p)) - a) > a * .01 + .1) wrong.push(`${i} has a gap in its roof`); if (!(r.top > 0 && r.top < 60)) wrong.push(`${i} has a roof ${r.top} high`); }
    }); expect(wrong).toEqual([]);
  });
  it('lies within its piece of land', () => { for (const h of city.houses) for (const v of h.slice(2)) expect(Math.abs(v)).toBeLessThan(city.half); });
});

describe.each(villages.map(v => [v.name, v] as const))('%s', (name, village) => {
  it('is found by its link, and only by that', async () => { expect(drawnBy(village)).toBe('/village-generator/'); expect(await villageOf(townOf(village))()).toBe(village); expect(villageOf({ ...townOf(village), link: village.link + '1' })).toBeUndefined(); });
  it('has every house on dry land, and bridges and piers only where there is water', () => {
    const mid = (p: P2[]) => [0, 1].map(j => p.reduce((s, v) => s + v[j], 0) / p.length), within = ([x, z]: number[], p: P2[]) => p.reduce((hit, a, i) => { const b = p[(i + p.length - 1) % p.length]; return (a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0] ? !hit : hit; }, false);
    expect(village.houses.length).toBeGreaterThan(0); expect(village.houses.filter(h => village.water.some(w => within(mid(pairs(h.p)), pairs(w))))).toEqual([]); if (village.planks.length) expect(village.water.length).toBeGreaterThan(0);
  });
});
