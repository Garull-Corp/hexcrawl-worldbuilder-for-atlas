import { describe, expect, it } from 'vitest';
import { FLATTOP, POINTY, key } from '../src/generator/hex';
import { HEX, climateOf, clouded, compass, feltAt, nameOf, reach, sighted, weather, type Front } from '../src/map/weather';

const { hexCentre } = POINTY;
const mild = () => climateOf([['home', 1]]), front = (f: Partial<Front>): Front => ({ id: 'a', kind: 'storm', x: 0, z: 0, r: 200, power: 1, vx: 0, vz: 0, seed: .5, cold: 0, dry: 0, ...f });

describe('the fronts', () => {
  it('are the same for the same party and hour, in whatever order they are asked for', () => {
    const a = weather(4711, mild), b = weather(4711, mild), first = a(30); a(500); a(8); expect(b(30)).toEqual(first); expect(a(30)).toEqual(first); expect(weather(4712, mild)(30)).not.toEqual(first);
  });
  it('are there from the first morning', () => { expect(weather(3, mild)(8).filter(f => f.kind !== 'cloud').length).toBeGreaterThan(10); });
  it('form, travel and die out without a jump', () => {
    const at = weather(99, mild), storms = new Map<string, Front[]>(); for (let t = 100; t < 180; t += .25) for (const f of at(t)) if (f.kind === 'storm') storms.set(f.id, [...storms.get(f.id) || [], f]);
    const edge = new Set([100, 179.75].flatMap(t => at(t).map(f => f.id))), whole = [...storms].filter(([id]) => !edge.has(id)).map(s => s[1]); // those that both began and ended meanwhile
    expect(whole.length).toBeGreaterThan(10);
    for (const s of whole) {
      expect(Math.max(...s.map(f => f.power))).toBeGreaterThan(.7);
      for (let i = 1; i < s.length; i++) { expect(Math.abs(s[i].power - s[i - 1].power)).toBeLessThan(.6); expect(Math.hypot(s[i].x - s[i - 1].x, s[i].z - s[i - 1].z)).toBeLessThan(95 * .25 + .01); }
    }
    expect(new Set(whole.map(s => compass(POINTY, s[0].vx, s[0].vz))).size).toBeGreaterThan(4); expect(new Set(whole.map(s => s.length)).size).toBeGreaterThan(5); // no two alike
  });
  it('reach a party now and then, and leave it in peace most of the time', () => {
    let wet = 0, seen = 0, n = 0; for (let seed = 1; seed <= 12; seed++) { const at = weather(seed, mild); for (let t = 8; t < 248; t += 2) { const f = at(t); n++; wet += +!!feltAt(f, 0, 0); seen += +!!sighted(POINTY, f, 0, 0); } }
    expect(wet / n).toBeGreaterThan(.04); expect(wet / n).toBeLessThan(.3); expect(seen / n).toBeGreaterThan(.5); expect(seen / n).toBeLessThan(.98);
  });
  it('take their form from the country they cross', () => {
    const at = weather(5, x => climateOf([[x < 0 ? 'winter' : 'glow', 1]]))(40).filter(f => f.kind === 'storm'); expect(new Set(at.map(nameOf))).toEqual(new Set(['Blizzard', 'Sandstorm'])); for (const f of at) expect(nameOf(f)).toBe(f.x < 0 ? 'Blizzard' : 'Sandstorm');
  });
});

describe('firestorms', () => {
  const lava = (x: number, z: number) => Math.hypot((x - 900) / 1.6, z + 1500) < 420, land = (x: number, z: number) => climateOf([[lava(x, z) ? 'lava' : 'home', 1]]), ash = (seed: number, t: number) => weather(seed, land)(t).filter(f => f.kind === 'ash');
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

describe('what the party sees', () => {
  it.each([POINTY, FLATTOP].map(L => [L.tops, L] as const))('marks exactly the hexes where the weather is felt, with tops that are %s', (_, L) => {
    const all = weather(12, mild)(33), marked = reach(L, all); expect(marked.size).toBeGreaterThan(100);
    for (let q = -60; q < 60; q++) for (let r = -90; r < 60; r++) expect(marked.get(key(q, r))?.front.id).toBe(feltAt(all, ...L.hexCentre(q, r))?.front.id);
  });
  it('knows the winds, with north up the map', () => { expect([compass(POINTY, 0, -1), compass(POINTY, 1, 0), compass(POINTY, -1, 1), compass(POINTY, -1, -.01)]).toEqual(['north', 'east', 'south-west', 'west']); });
  it('knows them on land that is turned, where north is its own west', () => { expect([compass(FLATTOP, -1, 0), compass(FLATTOP, 0, -1), compass(FLATTOP, 1, 1)]).toEqual(['north', 'east', 'south-west']); expect(sighted(FLATTOP, [front({ x: -560, vx: 50 })], 0, 0)).toMatchObject({ from: 'north', to: 'south', hexes: 5 }); });
  it('feels only what it stands in, and a storm before the rain', () => {
    expect(feltAt([front({ x: 300 })], 0, 0)).toBeNull(); expect(feltAt([front({ kind: 'cloud' })], 0, 0)).toBeNull(); expect(feltAt([front({ kind: 'rain' }), front({ power: .5 })], 0, 0).front.kind).toBe('storm');
  });
  it('sees fair clouds overhead, though they count for nothing', () => { expect(clouded([front({ kind: 'cloud', x: 100 })], 0, 0)).toBe(true); expect(clouded([front({ kind: 'cloud', x: 190 })], 0, 0)).toBe(false); expect(clouded([front({ kind: 'cloud', power: .1 })], 0, 0)).toBe(false); });
  it('tells when a storm would arrive, and that another passes by', () => {
    const s = sighted(POINTY, [front({ x: -560, vx: 50 })], 0, 0); expect(s).toMatchObject({ from: 'west', to: 'east', hexes: 5 }); expect(s.eta).toBeCloseTo(8);
    expect(sighted(POINTY, [front({ x: -560, vz: 50 })], 0, 0).eta).toBeNull(); expect(sighted(POINTY, [front({ x: -560, vx: -50 })], 0, 0).eta).toBeNull(); expect(sighted(POINTY, [front({ x: 5000, vx: -50 })], 0, 0)).toBeNull();
  });
  it('names what arrives first, not what is nearest', () => { expect(sighted(POINTY, [front({ id: 'near', x: 300, vx: 40 }), front({ id: 'coming', x: -600, vx: 60 })], 0, 0).front.id).toBe('coming'); });
});
