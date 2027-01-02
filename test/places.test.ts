// The list of places, as both maps show it.
import { expect, it } from 'vitest';
import { POINTY } from '../src/generator/hex';
import { middle, placesMenu } from '../src/map/places';

it('groups the places by kind, in a fixed order, and keeps the number each was given', () => {
  const menu = placesMenu([{ name: 'The Fens', kind: 'Region', i: 2 }, { name: 'Dawnby', kind: 'Town', i: 0 }, { name: 'Old Crypt', kind: 'Dungeon', i: 1 }], new Set(['Towns']));
  expect([...menu.matchAll(/data-group="([^"]+)" (open)?/g)].map(m => [m[1], m[2]])).toEqual([['Towns', 'open'], ['Points of interest', undefined], ['Regions', undefined]]); expect(menu).toContain('<button data-i="1">Old Crypt<span>Dungeon</span></button>');
});
it('escapes names, and is empty where nothing is known', () => { expect(placesMenu([{ name: '<b>x', kind: 'City', i: 0 }], new Set())).not.toContain('<b>x'); expect(placesMenu([], new Set())).toBe(''); });
it('takes a hex of the region itself for its middle', () => { const ring = POINTY.neighbours(4, 4); expect(ring.map(h => POINTY.hexCentre(...h))).toContainEqual(middle(POINTY, ring)); expect(middle(POINTY, [...ring, [4, 4]])).toEqual(POINTY.hexCentre(4, 4)); });
