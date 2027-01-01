// The plugin reads the villages and cities of Watabou's generators itself, and must make of them what tools/village.py and tools/city.py make.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makerOf, readCity, readPlace, readVillage } from '../src/generator/settle';
import type { City, Village } from '../src/generator/types';

const file = (name: string) => readFileSync(`sources/${name}`, 'utf8'), made = <T>(path: string) => JSON.parse(readFileSync(`src/data/${path}.json`, 'utf8')) as T, plain = (v: unknown) => JSON.parse(JSON.stringify(v));
const timber = made<City>('cities/timbermill'), mill = made<Village>('villages/bright_mill'), cj = file('timbermill.json'), cs = file('timbermill.svg'), vj = file('bright_mill.json'), vs = file('bright_mill.svg');

describe('a place from Watabou', () => {
  it('is a city as the script reads it', () => { expect(plain(readCity(cj, cs, timber.name, timber.link))).toEqual(plain(timber)); });
  it('is a village as the script reads it', () => { expect(plain(readVillage(vj, vs, mill.name, mill.link, file('bright_mill (night).svg')))).toEqual(plain(mill)); });
  it('is a village without its night drawing too, only with no light in it', () => {
    const v = readVillage(vj, vs, mill.name, mill.link); expect(v.lamps).toEqual([]); expect(v.houses.some(h => h.lit)).toBe(false);
    expect(v.houses.map(h => [h.p, h.roof])).toEqual(mill.houses.map(h => [h.p, h.roof])); expect(plain({ ...v, houses: 0, lamps: 0 })).toEqual(plain({ ...mill, houses: 0, lamps: 0 }));
  });
  it('is known by its link', () => { expect(makerOf(mill.link)).toBe('village'); expect(makerOf(timber.link)).toBe('city'); expect(makerOf('https://example.com/city-generator/?seed=1')).toBeNull(); expect(makerOf()).toBeNull(); });
  it('says what is wrong with a file', () => {
    const city = (j: string, s: string) => () => readPlace('city', j, s, 'X', ''), village = (j: string, s: string) => () => readPlace('village', j, s, 'X', '');
    expect(city('{', cs)).toThrow(/cannot be read/); expect(city('null', cs)).toThrow(/not from the City/); expect(city(vj, cs)).toThrow(/from the Village Generator, and this place is drawn by the City/); expect(village(cj, vs)).toThrow(/from the City Generator, and this place is drawn by the Village/);
    expect(city(cj, vs)).toThrow(/\.svg/); expect(village(vj, cs)).toThrow(/\.svg/); expect(city(cj, '<svg></svg>')).toThrow(/not from the City/); expect(city(cj, '')).toThrow(/not from the City/);
    expect(village(JSON.stringify({ features: JSON.parse(vj).features.filter((f: any) => f.id !== 'buildings') }), vs)).toThrow(/no houses/);
  });
  it('takes nothing on trust', () => {
    const edit = (json: string, f: (F: Record<string, any>) => void) => { const d = JSON.parse(json); f(Object.fromEntries(d.features.map((f: any) => [f.id, f]))); return JSON.stringify(d); };
    expect(() => readPlace('village', edit(vj, F => { F.buildings.coordinates[0][0][0][0] = '<img>'; }), vs, 'X', '')).toThrow(/damaged/); expect(() => readPlace('city', edit(cj, F => { F.roads.geometries[0].width = '<img>'; }), cs, 'X', '')).toThrow(/damaged/);
    expect(() => readPlace('village', edit(vj, F => { F.buildings.coordinates = [[]]; }), vs, 'X', '')).toThrow(/damaged/); for (const h of readVillage(vj, vs, 'X').houses) expect(h.roof).toMatch(/^#[\da-f]{6}$/i);
  });
});
