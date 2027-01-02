// The two kinds of weather that keep to rules of their own: a deep freeze, and the firestorms of volcanic land.
import { describe, expect, it, vi } from 'vitest';
import { POINTY } from '../src/generator/hex';
import { iceOver } from '../src/map/omen';
import { HEX, ROUND, climateOf, clouded, feltAt, frozen, nameOf, weather, type Front } from '../src/map/weather';

vi.setConfig({ testTimeout: 60_000 }); // many worlds, and longer on a busy computer
const mild = () => climateOf([['home', 1]]), front = (f: Partial<Front>): Front => ({ id: 'a', kin: 'a', kind: 'storm', x: 0, z: 0, r: 200, shape: ROUND, power: 1, vx: 0, vz: 0, wanders: false, seed: .5, cold: 0, dry: 0, ...f });

describe('a deep freeze', () => {
  const cold = Array.from({ length: 30 }, (_, seed) => { const at = weather(seed + 1, mild), ids = new Map<string, Front[]>(); for (let t = 0; t < 1200; t += 4) for (const f of at(t)) if (f.kind === 'frost') { const was = ids.get(f.id); if (was) was.push(f); else ids.set(f.id, [f]); } const edge = new Set([0, 1196].flatMap(t => at(t).map(f => f.id))); return [...ids].filter(([id]) => !edge.has(id)).map(v => v[1]); }).flat();
  it('lasts for days, longer than most weather, and hardly moves', () => { expect(cold.length).toBeGreaterThan(20); for (const l of cold) { expect(l.length * 4).toBeGreaterThan(64); expect(l.length * 4).toBeLessThan(200); expect(Math.hypot(l[0].x - l.at(-1).x, l[0].z - l.at(-1).z)).toBeLessThan(9 * HEX); } });
  it('is wide enough to cross a lake on, and a hex freezes once and thaws once', () => {
    let once = 0, more = 0; for (const l of cold.slice(0, 12)) { const mid = frozen(POINTY, [l[l.length >> 1]]), all = l.map(f => frozen(POINTY, [f])); expect(mid.size).toBeGreaterThan(30); for (const k of mid.keys()) { const on = all.map(h => h.has(k)); on.filter((v, i) => v !== !!on[i - 1]).length < 3 ? once++ : more++; } }
    expect(more / once).toBeLessThan(.01); // a few at its rim may freeze again as it drifts
  });
  it('is felt as such only where nothing falls, but the ice holds all the same', () => {
    const all = [front({ id: 'f', kind: 'frost', r: 500 }), front({ kind: 'rain' })]; expect(feltAt(POINTY, all, 0, 0).front.kind).toBe('rain'); expect(nameOf(feltAt(POINTY, all, 350, 0).front)).toBe('Deep freeze'); const ice = iceOver(POINTY, t => t < 10 ? all : []); expect(ice.holds(...POINTY.hexAt(0, 0), 5)).toBe(true); expect(ice.holds(...POINTY.hexAt(0, 0), 12)).toBe(false); expect(clouded([all[0]], 0, 0)).toBe(false);
  });
  it('never comes over the burning lands or the dry ones', () => { for (const land of ['lava', 'glow']) for (let seed = 1; seed < 9; seed++) { const at = weather(seed, () => climateOf([[land, 1]])); for (let t = 0; t < 600; t += 60) expect(at(t).some(f => f.kind === 'frost')).toBe(false); } });
});

describe('firestorms', () => {
  const lava = (x: number, z: number) => Math.hypot((x - 900) / 1.6, z + 1500) < 420, land = (x: number, z: number) => climateOf([[lava(x, z) ? 'lava' : 'home', 1]]), skies = new Map<number, ReturnType<typeof weather>>(), ash = (seed: number, t: number) => { if (!skies.has(seed)) skies.set(seed, weather(seed, land)); return skies.get(seed)!(t).filter(f => f.kind === 'ash'); };
  it('are born of volcanic land alone, and change nothing else', () => { const t = 50, a = weather(8, land)(t), b = weather(8, mild)(t); expect(b.some(f => f.kind === 'ash')).toBe(false); expect(a.filter(f => f.kind !== 'ash').map(f => f.id)).toEqual(b.map(f => f.id)); });
  it('stay by their volcano, however long they last', () => {
    let far = 0, n = 0, turned = 0; const paths = new Map<string, Front[]>();
    for (let seed = 1; seed < 9; seed++) { const at = weather(seed, land); for (let t = 0; t < 120; t += .5) for (const f of at(t)) if (f.kind === 'ash') { n++; const k = seed + f.id; paths.set(k, [...paths.get(k) || [], f]); far = Math.max(far, Math.hypot((f.x - 900) / 1.6, f.z + 1500) - 420); } }
    expect(n).toBeGreaterThan(200); expect(far).toBeLessThan(HEX);
    for (const p of paths.values()) { for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z)).toBeLessThan(110); const a = p.map(f => Math.atan2(f.z + 1500, f.x - 900)); if (Math.max(...a) - Math.min(...a) > 2) turned++; }
    expect(turned).toBeGreaterThan(paths.size / 4); // they go round it
  });
  it('burn one at a time to a volcano', () => { for (let seed = 1; seed < 9; seed++) for (let t = 0; t < 200; t += 1) expect(ash(seed, t).length).toBeLessThan(2); });
  it('come and go', () => { const there = Array.from({ length: 120 }, (_, i) => +!!ash(3, i * 3).length), share = there.reduce((a, b) => a + b) / 120; expect(share).toBeGreaterThan(.3); expect(share).toBeLessThan(.9); });
});
