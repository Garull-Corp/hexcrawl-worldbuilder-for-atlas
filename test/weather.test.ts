import { describe, expect, it, vi } from 'vitest';
import { FLATTOP, POINTY, key } from '../src/generator/hex';
import { HEX, ROUND, climateOf, clouded, compass, deep, feltAt, nameOf, outTo, reach, sighted, span, weather, type Front } from '../src/map/weather';
import { back, meetStorm, setOut, stepOf } from '../src/party/journey';

vi.setConfig({ testTimeout: 60_000 }); // many worlds, and longer on a busy computer
const { hexCentre } = POINTY;
const mild = () => climateOf([['home', 1]]), front = (f: Partial<Front>): Front => ({ id: 'a', kin: 'a', kind: 'storm', x: 0, z: 0, r: 200, shape: ROUND, power: 1, vx: 0, vz: 0, wanders: false, seed: .5, cold: 0, dry: 0, ...f });

describe('the fronts', () => {
  it('are the same for the same party and hour, in whatever order they are asked for', () => {
    const a = weather(4711, mild), b = weather(4711, mild), first = a(30); a(500); a(8); expect(b(30)).toEqual(first); expect(a(30)).toEqual(first); expect(weather(4712, mild)(30)).not.toEqual(first);
  });
  it('are there from the first morning', () => { for (let seed = 1; seed < 9; seed++) expect(weather(seed, mild)(8).filter(f => f.kind !== 'cloud').length).toBeGreaterThan(3); });
  /** Every front of some worlds from its first hour to its last, as it is at each step. */
  const lives = (seeds: number, by = .5, from = 200, hours = 400) => Array.from({ length: seeds }, (_, seed) => { const at = weather(seed + 90, mild), all = new Map<string, Front[]>(); for (let t = from; t < from + hours; t += by) for (const f of at(t)) if (f.kind !== 'cloud') { const was = all.get(f.id); if (was) was.push(f); else all.set(f.id, [f]); } const edge = new Set([from, from + hours - by].flatMap(t => at(t).map(f => f.id))); return [...all].filter(([id]) => !edge.has(id)).map(v => v[1]); }).flat();
  const all = lives(6), felt = (f: Front) => reach(POINTY, [f]).size, best = (l: Front[]) => l.reduce((a, b) => b.power > a.power ? b : a);
  it('form, travel and die out without a jump', () => {
    expect(all.length).toBeGreaterThan(200); for (const l of all) if (l.length > 12) for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]]; expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(110); expect(Math.abs(b.power - a.power)).toBeLessThan(.95); expect(Math.abs(b.r - a.r) / a.r).toBeLessThan(.6); }
  });
  it('are of any size, for any time, and neither says anything of the other', () => {
    const many = all.map(l => ({ size: felt(best(l)), hours: l.length * .5 })); expect(many.some(f => f.size === 1)).toBe(true); expect(Math.max(...many.map(f => f.size))).toBeGreaterThan(150); expect(many.filter(f => f.size < 20).length).toBeGreaterThan(many.length * .4);
    expect(Math.min(...many.map(f => f.hours))).toBeLessThan(3); expect(Math.max(...many.filter(f => f.size < 4).map(f => f.hours))).toBeGreaterThan(40); expect(Math.min(...many.filter(f => f.size > 100).map(f => f.hours))).toBeLessThan(12);
  });
  it('have outlines of their own, and none is a circle', () => {
    const far = (f: Front) => Array.from({ length: 72 }, (_, i) => outTo(f, i * Math.PI / 36)), seen = new Set<string>(); for (const l of all) { const f = best(l), o = far(f); expect(Math.max(...o) / Math.min(...o)).toBeGreaterThan(1.2); expect(Math.max(...o)).toBeLessThanOrEqual(span(f) + 1e-6); seen.add(o.map(v => (v / f.r).toFixed(3)).join()); } expect(seen.size).toBe(all.length);
    const old = all.find(l => l.length > 60 && l[0].kind === 'rain')!, [a, b] = [old[20], old[50]].map(f => far(f).map(v => v / f.r)); expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeGreaterThan(.1); // and it changes with age
  });
  it('travel on, stall, or turn back', () => {
    const turned = all.filter(l => { const along = l.map(f => f.vx * l[0].vx + f.vz * l[0].vz); return along.some(v => v < 0); }), slow = all.filter(l => l[0].kind === 'storm' && l.some(f => Math.hypot(f.vx, f.vz) > 30) && l.some(f => Math.hypot(f.vx, f.vz) < 6)); expect(turned.length).toBeGreaterThan(all.length * .15); expect(turned.length).toBeLessThan(all.length * .8); expect(slow.length).toBeGreaterThan(0);
    for (const l of turned) if (l[0].kind !== 'frost' && l.length > 20) { const back = l.findIndex(f => f.vx * l[0].vx + f.vz * l[0].vz < 0); if (back > 4 && !l[0].wanders) expect(Math.hypot(l[0].vx, l[0].vz)).toBeLessThan(60); }
  });
  it('cover a hex at every hour while they are at strength, however small', () => {
    for (const L of [POINTY, FLATTOP]) for (const l of all) for (const f of l) if (f.power > .2 && f.r < 90) expect(reach(L, [f]).has(key(...L.hexAt(f.x, f.z)))).toBe(true);
    const tiny = front({ r: 12, x: hexCentre(3, 3)[0] + 43, z: hexCentre(3, 3)[1] + 20 }); expect(reach(POINTY, [tiny]).size).toBe(1); expect(feltAt(POINTY, [tiny], ...hexCentre(...[...reach(POINTY, [tiny]).values()].map(v => [v.q, v.r] as const)[0]))?.front).toBe(tiny);
  });
  it('have storms inside a wider rain, long lines, and parts that split or come together', () => {
    const kin = new Map<Front[], Front[][]>(); for (const l of all) { const other = all.filter(o => o !== l && o[0].kin === l[0].kin && Math.abs(o.length - l.length) < 400); if (other.length) kin.set(l, other); }
    const pairs = [...kin].map(([a, [b]]) => [a, b]), same = pairs.filter(([a, b]) => a[0].kind === b[0].kind); expect(pairs.some(([a, b]) => a[0].kind === 'rain' && b[0].kind === 'storm')).toBe(true); expect(same.length).toBeGreaterThan(0);
    expect(all.some(l => l[0].kind === 'storm' && l[0].shape.long / l[0].shape.wide > 4.9 && felt(best(l)) > 25)).toBe(true);
  });
  it('can have a party inside them for their whole life, for nothing looks at where it is', () => { const l = all.find(l => l.length > 24 && l.filter(f => f.power > .2).every(f => feltAt(POINTY, [f], best(l).x, best(l).z))); expect(l).toBeTruthy(); expect(weather.length).toBeLessThan(4); });
  it('take their form from the country they cross', () => {
    const at = [40, 90, 140, 190].flatMap(weather(5, x => climateOf([[x < 0 ? 'winter' : 'glow', 1]]))).filter(f => f.kind === 'storm'); expect(new Set(at.map(nameOf))).toEqual(new Set(['Blizzard', 'Sandstorm'])); for (const f of at) expect(nameOf(f)).toBe(f.x < 0 ? 'Blizzard' : 'Sandstorm');
  });
});

describe('a storm and a journey', () => {
  it('stops it once, parts and all, and Undo forgets that', () => {
    const S = setOut([1, 1]), was = JSON.stringify(stepOf(S)); expect(meetStorm(S, 'a')).toBe(true); expect(meetStorm(S, 'a')).toBe(false); expect(meetStorm(S, 'b')).toBe(true); S.ice = true; S.q = 9; back(S, JSON.parse(was)); expect(S).toMatchObject({ q: 1 }); expect(S.ice).toBeUndefined(); expect(meetStorm(S, 'a')).toBe(true);
    for (let i = 0; i < 50; i++) meetStorm(S, 'n' + i); expect(S.braved!.length).toBe(20);
  });
});

describe('what the party sees', () => {
  it.each([POINTY, FLATTOP].map(L => [L.tops, L] as const))('marks exactly the hexes where the weather is felt, with tops that are %s', (_, L) => {
    const all = weather(12, mild)(33), marked = reach(L, all); expect(marked.size).toBeGreaterThan(100);
    for (let q = -60; q < 60; q++) for (let r = -90; r < 60; r++) expect(marked.get(key(q, r))?.front.id).toBe(feltAt(L, all, ...L.hexCentre(q, r))?.front.id);
  });
  it('knows the winds, with north up the map', () => { expect([compass(POINTY, 0, -1), compass(POINTY, 1, 0), compass(POINTY, -1, 1), compass(POINTY, -1, -.01)]).toEqual(['north', 'east', 'south-west', 'west']); });
  it('knows them on land that is turned, where north is its own west', () => { expect([compass(FLATTOP, -1, 0), compass(FLATTOP, 0, -1), compass(FLATTOP, 1, 1)]).toEqual(['north', 'east', 'south-west']); expect(sighted(FLATTOP, [front({ x: -560, vx: 50 })], 0, 0)).toMatchObject({ from: 'north', to: 'south', hexes: 5 }); });
  it('feels only what it stands in, and a storm before the rain', () => {
    expect(feltAt(POINTY, [front({ x: 300 })], 0, 0)).toBeNull(); expect(feltAt(POINTY, [front({ kind: 'cloud' })], 0, 0)).toBeNull(); expect(feltAt(POINTY, [front({ kind: 'rain' }), front({ power: .5 })], 0, 0).front.kind).toBe('storm');
  });
  it('sees fair clouds overhead, though they count for nothing', () => { expect(clouded([front({ kind: 'cloud', x: 100 })], 0, 0)).toBe(true); expect(clouded([front({ kind: 'cloud', x: 190 })], 0, 0)).toBe(false); expect(clouded([front({ kind: 'cloud', power: .1 })], 0, 0)).toBe(false); });
  it('tells when a storm would arrive, and that another passes by', () => {
    const s = sighted(POINTY, [front({ x: -560, vx: 50 })], 0, 0); expect(s).toMatchObject({ from: 'west', to: 'east', hexes: 5 }); expect(s.eta).toBeCloseTo(8);
    expect(sighted(POINTY, [front({ x: -560, vz: 50 })], 0, 0).eta).toBeNull(); expect(sighted(POINTY, [front({ x: -560, vx: -50 })], 0, 0).eta).toBeNull(); expect(sighted(POINTY, [front({ x: 5000, vx: -50 })], 0, 0)).toBeNull();
  });
  it('says of one that wanders where it is, and not when it comes', () => { expect(sighted(POINTY, [front({ x: -560, vx: 50, wanders: true })], 0, 0)).toMatchObject({ hexes: 5, eta: null }); });
  it('goes by the outline, not by a circle round it', () => { const line = front({ x: -560, vx: 50, shape: { ...ROUND, cs: 0, sn: 1, long: 3, wide: 1 / 3 } }); expect(sighted(POINTY, [line], 0, 0).eta).toBeCloseTo((560 - 160 / 3) / 50, 1); expect(feltAt(POINTY, [line], -560, 450)).not.toBeNull(); expect(feltAt(POINTY, [line], -460, 0)).toBeNull(); expect(deep(line, 0, 600)).toBeCloseTo(1); });
  it('names what arrives first, not what is nearest', () => { expect(sighted(POINTY, [front({ id: 'near', x: 300, vx: 40 }), front({ id: 'coming', x: -600, vx: 60 })], 0, 0).front.id).toBe('coming'); });
});
