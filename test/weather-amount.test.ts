// How much weather there is, where it comes from, and what the land makes of it, over many worlds.
import { describe, expect, it, vi } from 'vitest';
import { POINTY, key } from '../src/generator/hex';
import { groundOf } from '../src/map/omen';
import { climateOf, feltAt, reach, sighted, weather, type Front, type Ground } from '../src/map/weather';

vi.setConfig({ testTimeout: 60_000 }); // many worlds, and longer on a busy computer
const { hexCentre } = POINTY, mild = () => climateOf([['home', 1]]), felt = (f: Front) => reach(POINTY, [f]).size;

describe('the fronts of many worlds', () => {
  it('mostly come with one wind, which is another for each journey', () => {
    const winds = [1, 2, 3, 4, 5].map(seed => { const at = weather(seed, mild), ids = new Map<string, Front>(); for (let t = 0; t < 1500; t += 24) for (const f of at(t)) if (f.kind === 'rain' || f.kind === 'storm') if (!f.wanders) ids.set(f.kin, f); const a = [...ids.values()].map(f => Math.atan2(f.vz, f.vx)), x = a.reduce((s, v) => s + Math.cos(v), 0) / a.length, z = a.reduce((s, v) => s + Math.sin(v), 0) / a.length; expect(Math.hypot(x, z)).toBeGreaterThan(.45); return Math.atan2(z, x); });
    expect(Math.max(...winds) - Math.min(...winds)).toBeGreaterThan(1);
  });
  it('come in long spells, with calm between them', () => { const at = weather(7, mild), days = Array.from({ length: 60 }, (_, d) => at(d * 24 + 12).filter(f => (f.kind === 'rain' || f.kind === 'storm') && f.power > .2).reduce((s, f) => s + felt(f), 0)).sort((a, b) => a - b); expect(days[54]).toBeGreaterThan(days[6] * 2.5); });
  it('are over a party that stays put 5 to 12 hours in a hundred, on average over many worlds', () => {
    let wet = 0, seen = 0, n = 0; const each: number[] = [], spots = [[0, 0], [-1500, -2500], [1500, -900], [300, -4000]];
    for (let seed = 1; seed <= 120; seed++) { const at = weather(seed, mild); let here = 0; for (let t = 8; t < 728; t += 6) { const f = at(t); for (const [x, z] of spots) { n++; const w = +!!feltAt(POINTY, f, x, z); wet += w; here += w; } seen += +!!sighted(POINTY, f, 0, 0); } each.push(here / 480); }
    expect(wet / n).toBeGreaterThan(.05); expect(wet / n).toBeLessThan(.12); expect(seen / n * 4).toBeGreaterThan(.3); expect(Math.max(...each) / Math.min(...each)).toBeGreaterThan(3); // but no two journeys alike
  });
  it('are held up by mountains and feed on the sea', () => {
    const sums = (ground: (x: number, z: number) => Ground) => { let rain = 0, storm = 0; for (let seed = 1; seed < 7; seed++) { const at = weather(seed, mild, ground); for (let t = 0; t < 600; t += 12) for (const f of at(t)) { if (f.kind === 'rain') rain += f.power; if (f.kind === 'storm') storm += f.power; } } return { rain, storm }; };
    const flat = sums(() => ({ sea: 0, high: 0 })), sea = sums(() => ({ sea: 1, high: 0 })); expect(sea.storm).toBeGreaterThan(flat.storm * 1.15);
    // One long range right across the wind: less rain behind it than before it.
    let before = 0, behind = 0; for (let seed = 1; seed < 25; seed++) for (const way of [1, -1]) { const range = (x: number) => ({ sea: .5, high: Math.exp(-(((x + 900) / 140) ** 2)) }), at = weather(seed, mild, range), ids = [...at(300), ...at(500)].filter(f => f.kind === 'rain' && !f.wanders), blows = ids.reduce((s, f) => s + Math.sign(f.vx), 0); if (Math.sign(blows) !== way || Math.abs(blows) < ids.length * .7) continue; for (let t = 100; t < 800; t += 12) for (const f of at(t)) if (f.kind === 'rain') { const d = (f.x + 900) * way; if (d > 100 && d < 600) behind += f.power; if (d < -100 && d > -600) before += f.power; } }
    expect(before).toBeGreaterThan(0); expect(behind).toBeLessThan(before * .8);
  });
});

describe('the land, as the weather feels it', () => {
  it('has soft edges, and where nothing is known it is neither sea nor inland', () => {
    const hexes = new Map<string, any>(); for (let q = 0; q < 22; q++) for (let r = 0; r < 26; r++) hexes.set(key(q, r), { q, r, t: q < 8 ? 'water' : q < 14 ? 'plains' : q < 17 ? 'mountain' : 'plains' }); const g = groundOf({ hexes, hex: POINTY }), at = (q: number, r: number) => g(...hexCentre(q, r));
    expect(at(2, 13).sea).toBeGreaterThan(.8); expect(at(13, 13).sea).toBeLessThan(.2); expect(at(15, 13).high).toBeGreaterThan(.5); expect(at(3, 13).high).toBeLessThan(.05); expect(at(-25, -40).sea).toBeCloseTo(.5); expect(g(-9000, -9000).sea).toBeCloseTo(1); for (let x = -900; x < 900; x += 10) expect(Math.abs(g(x, 0).sea - g(x + 10, 0).sea)).toBeLessThan(.08);
  });
});
