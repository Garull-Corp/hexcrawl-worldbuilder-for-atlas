// The art styles for 2D and 3D: their definitions, lighting, browser storage, and Atlas 2D repaint detection.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chart } from '../src/generator/chart';
import { POINTY } from '../src/generator/hex';
import { ART_STYLES, DAY_STOPS, artInfo, artOf } from '../src/map/art';
import type { ArtStyle } from '../src/map/art';
import { daylight } from '../src/map/clock';
import { lightOf } from '../src/map/daylight';
import { AtlasScenes } from '../src/obsidian/atlas';
import { artOfWorld, keep, setWorldArt, worlds } from '../src/start/worlds';
import '../src/web/store';

vi.mock('obsidian', () => ({ Notice: class {}, TFile: class {}, Modal: class {}, Setting: class {}, Component: class {}, MarkdownRenderer: {}, normalizePath: (p: string) => p }));

describe('art style metadata', () => {
  it('offers Classic plus two new styles with distinct indices and palettes', () => {
    expect(ART_STYLES.map(s => s.id)).toEqual(['classic', 'parchment', 'shadow']);
    expect(new Set(ART_STYLES.map(s => s.index)).size).toBe(3);
    expect(new Set(ART_STYLES.map(s => s.sea.join())).size).toBe(3);
    expect(new Set(ART_STYLES.map(s => s.blank)).size).toBe(3);
  });

  it('normalises unknown or missing values to classic', () => {
    expect(artOf(undefined)).toBe('classic');
    expect(artOf(null)).toBe('classic');
    expect(artOf('unknown')).toBe('classic');
    expect(artOf('parchment')).toBe('parchment');
    expect(artOf('shadow')).toBe('shadow');
    expect(artInfo('bogus').id).toBe('classic');
  });
});

describe('daylight per art style', () => {
  const hours = daylight(7);
  it.each(['classic', 'parchment', 'shadow'] as ArtStyle[])('gives valid day and night light for %s', style => {
    expect(DAY_STOPS[style][0][0]).toBe(0);
    expect(DAY_STOPS[style].at(-1)![0]).toBe(24);
    const light = lightOf(hours, style);
    expect(light(0).night).toBe(1);
    expect(light(12).night).toBe(0);
    expect(light(12).power).toBeGreaterThan(light(0).power);
    for (let t = 0; t < 24; t++) expect(light(t).dir.y).toBeGreaterThan(0);
  });

  it('keeps classic identical to the default lightOf(hours) and gives each style its own atmosphere', () => {
    const def = lightOf(hours)(12), cls = lightOf(hours, 'classic')(12), par = lightOf(hours, 'parchment')(12), sha = lightOf(hours, 'shadow')(12);
    expect(cls.back.getHexString()).toBe(def.back.getHexString());
    expect(new Set([cls.back.getHexString(), par.back.getHexString(), sha.back.getHexString()]).size).toBe(3);
    expect(par.back.r).toBeGreaterThan(sha.back.r);
  });
});

describe('browser world art style storage', () => {
  const chart = (name: string) => ({ v: 1, name, seed: 1, home: 0, ground: 'p', country: 'a', countries: ['home'], towns: [], dangers: [], regions: [], rivers: [], roads: [] }) as Chart;
  let box: Map<string, string>;
  beforeEach(() => {
    box = new Map();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => box.get(k) ?? null, removeItem: (k: string) => { box.delete(k); }, setItem: (k: string, v: string) => { box.set(k, v); } } });
  });

  it('defaults to classic, persists parchment and shadow, and omits classic when reset', () => {
    keep('1', chart('Sagria'));
    expect(artOfWorld('1')).toBe('classic');
    setWorldArt('1', 'parchment');
    expect(artOfWorld('1')).toBe('parchment');
    setWorldArt('1', 'shadow');
    expect(artOfWorld('1')).toBe('shadow');
    setWorldArt('1', 'classic');
    expect(artOfWorld('1')).toBe('classic');
    expect(worlds()[0]).not.toHaveProperty('art');
  });
});

describe('Atlas 2D repaint trigger on art style change', () => {
  const sightFor = (art: ArtStyle) => {
    const scenes = Object.create(AtlasScenes.prototype) as { sight(): string };
    Object.defineProperties(scenes, {
      live: { value: { map: { state: () => ({ seen: ['0,0'] }), explored: () => '0,0' } } },
      tabs: { value: { art, chart: {}, grid: POINTY, hexNotes: (): unknown[] => [] } },
      marks: { value: (): unknown[] => [] },
    });
    return scenes.sight();
  };

  it('changes the scene sight hash for parchment and shadow so Atlas repaints', () => {
    const c = sightFor('classic'), p = sightFor('parchment'), s = sightFor('shadow');
    expect(new Set([c, p, s]).size).toBe(3);
  });
});
