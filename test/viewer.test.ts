// The 2D map of the website: where it is looked at, which pieces of the picture are drawn for that, what is fetched for it, and what of it is remembered.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { FLATTOP, POINTY, key } from '../src/generator/hex';
import { flatOf } from '../src/map/bridge';
import { MOST, SIDE, farthest, held, levelFor, onMap, onScreen, overview, piecesIn, zoomed } from '../src/map/plates';
import { ringsOf } from '../src/map/tint';
import { between, styled, toneOf } from '../src/map/tone';
import { storeIn } from '../src/party/journey';
import { changedIn, flatIn, forget, seeFlat } from '../src/start/worlds';
import { Color } from 'three';

const PICTURE = { width: 8850, height: 9036 }, SCREEN = { width: 1280, height: 800 }, PHONE = { width: 375, height: 812 };

describe('where the map is looked at', () => {
  it('stays over the picture, and shows all of it at the farthest', () => {
    expect(held({ x: -500, y: 99999, z: 50 }, SCREEN, PICTURE)).toEqual({ x: 0, y: PICTURE.height, z: MOST });
    for (const s of [SCREEN, PHONE]) { const { z } = held({ x: 0, y: 0, z: 0 }, s, PICTURE); expect(z).toBe(farthest(s, PICTURE)); expect(PICTURE.width * z).toBeLessThanOrEqual(s.width); expect(PICTURE.height * z).toBeLessThanOrEqual(s.height); }
  });
  it('keeps the spot under the mouse in its place while it zooms', () => { const eye = { x: 4000, y: 4000, z: .7 }, at = [300, 650] as const, was = onMap(eye, SCREEN, ...at); for (const by of [.5, 1.3, 3]) { const now = onMap(zoomed(eye, by, at, SCREEN, PICTURE), SCREEN, ...at); now.forEach((v, i) => expect(v).toBeCloseTo(was[i])); } });
  it('goes from the picture to the screen and back', () => { const eye = { x: 1234, y: 567, z: .4 }; expect(onScreen(eye, SCREEN, eye.x, eye.y)).toEqual([640, 400]); const [x, y] = onMap(eye, SCREEN, ...onScreen(eye, SCREEN, 100, 200)); expect(x).toBeCloseTo(100); expect(y).toBeCloseTo(200); });
});

describe('the pieces of the picture', () => {
  it('has a small picture of the whole that a phone has room for', () => { const s = overview(PICTURE, 2.5e6); expect(PICTURE.width * s * PICTURE.height * s).toBeCloseTo(2.5e6, 0); expect(overview({ width: 100, height: 100 }, 2.5e6)).toBe(1); });
  it('draws none while the small one is sharp enough, and never much fewer pixels than the screen has', () => { expect(levelFor(.15, .2)).toBe(0); for (const d of [.3, .5, .7, 1, 1.4, 2, 3, 4]) { const l = levelFor(d, .2); expect(Math.log2(l) % 1).toBeCloseTo(0); expect(l / d).toBeGreaterThanOrEqual(.8); } });
  it('covers all of the picture that shows, the middle first, and nothing beside it', () => {
    for (const [s, dpr] of [[SCREEN, 1], [PHONE, 3]] as const) for (const eye of [{ x: 4000, y: 4000, z: .7 }, { x: 0, y: 0, z: .3 }, { x: 8850, y: 9036, z: 2 }]) {
      const level = levelFor(eye.z * dpr, .2), all = piecesIn(eye, s, PICTURE, level), has = new Set(all.map(([, a, b]) => `${a},${b}`)), own = SIDE / level; expect(has.size).toBe(all.length); expect(all.length).toBeLessThanOrEqual(90);
      for (let x = 5; x < s.width; x += 50) for (let y = 5; y < s.height; y += 50) { const [u, v] = onMap(eye, s, x, y); if (u >= 0 && v >= 0 && u < PICTURE.width && v < PICTURE.height) expect(has.has(`${u / own | 0},${v / own | 0}`)).toBe(true); }
      for (const [, a, b] of all) { expect(a * own).toBeLessThan(PICTURE.width); expect(b * own).toBeLessThan(PICTURE.height); expect(Math.min(a, b)).toBeGreaterThanOrEqual(0); } const far = all.map(([, a, b]) => Math.hypot((a + .5) * own - eye.x, (b + .5) * own - eye.y)); expect(far).toEqual([...far].sort((a, b) => a - b));
    }
  });
});

it.each([['pointy', POINTY], ['flat', FLATTOP]] as const)('covers what is not explored, hex by hex, with tops that are %s', (_, L) => {
  const seen = new Set([[3, 3], ...L.neighbours(3, 3), [8, 8]].map(([q, r]) => key(q, r))), ring = new Set(L.neighbours(-5, -5).map(h => key(...h))), all = new Set([...seen, ...ring]), rings = ringsOf(L, all); expect(rings).toHaveLength(4); // a patch, a hex, and a ring with its hole
  const open = (x: number, y: number) => { let on = false; for (const p of rings) p.forEach((a, i) => { const b = p[(i || p.length) - 1]; if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) on = !on; }); return on; };
  for (let q = -10; q < 14; q++) for (let r = -10; r < 14; r++) expect(open(...flatOf(L).to(...L.hexCentre(q, r))), key(q, r)).toBe(all.has(key(q, r)));
});

it('mixes colours as three.js does', () => { for (const [a, b] of [['#8ba0b3', '#ffb37a'], ['#27324a', '#ffffff'], ['#000000', '#892b21']]) for (const t of [0, .3, .77, 1]) expect(styled(between(toneOf(a), toneOf(b), t))).toBe(new Color(a).lerp(new Color(b), t).getStyle()); });

it('fetches no 3D before somebody asks for it', () => {
  const seen = new Set<string>(), outside = new Set<string>();
  const walk = (file: string) => { if (seen.has(file)) return; seen.add(file); for (const [, types, from] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)(?: (type)\b)?[^'\n]*?'([^']+)'/gm)) { if (types) continue; if (!from.startsWith('.')) { outside.add(from); continue; } const to = [`${join(dirname(file), from)}.ts`, join(dirname(file), from)].find(f => existsSync(f)); if (to?.endsWith('.ts')) walk(to); } };
  walk('src/main.ts'); expect([...seen].map(f => f.replace(/\\/g, '/'))).toEqual(expect.arrayContaining(['src/map/viewer.ts', 'src/web/both.ts', 'src/map/dial.ts'])); expect([...outside].filter(m => /^three/.test(m))).toEqual([]); expect([...seen].filter(f => /hexcrawl\.ts$|src.index\.ts$|obsidian/.test(f))).toEqual([]);
});

describe('whether a world was last seen in 2D', () => {
  const kept = new Map<string, unknown>(); beforeEach(() => { kept.clear(); storeIn({ get: k => kept.get(k) ?? null, set: (k, v) => { if (v === null) kept.delete(k); else kept.set(k, v); } }); });
  it('is 3D at first, and then what was chosen for that world', () => { expect(flatIn('a', false)).toBe(false); seeFlat('a', false, true); expect(flatIn('a', false)).toBe(true); expect(flatIn('b', false)).toBe(false); seeFlat('a', false, false); expect(flatIn('a', false)).toBe(false); });
  it('is a choice of their own for the players, and goes with the world', () => { seeFlat('a', false, true); expect(flatIn('a', true)).toBe(false); seeFlat('a', true, true); forget('a'); expect(flatIn('a', true) || flatIn('a', false)).toBe(false); expect([...kept.keys()].filter(k => k.includes('flat'))).toEqual([]); });
  it('knows a change of its world and journey from that of others', () => { expect(changedIn('a', 'hexcrawl-world:a')).toBe('world'); expect(changedIn('a', 'hexcrawl-journey:a')).toBe('journey'); for (const k of ['hexcrawl-journey:ab', 'hexcrawl-worlds', null]) expect(changedIn('a', k)).toBeNull(); });
});
