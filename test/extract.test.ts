// The plugin reads Watabou's own files, and must make of them what tools/extract.py makes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Town } from '../src/generator/types';
import { readMap } from '../src/generator/extract';
import { FLATTOP, ROWS } from '../src/generator/hex';
import { newWorld } from '../src/generator/world';
import { ATLAS } from '../src/maps';

const file = (name: string) => readFileSync(`sources/${name}`, 'utf8'), json = file('galadran_shore.json'), svg = file('galadran_shore.svg');
const edit = (f: (d: any) => void) => { const d = JSON.parse(json); f(d); return JSON.stringify(d); };

describe('a map from Perilous Shores', () => {
  it.each(['galadran_shore', 'bottom-left'].map((f, i) => [ATLAS[i].name, f, i] as const))('%s is read as the script reads it', (_, f, i) => {
    const { at, seaHexes, tufts, ...known } = ATLAS[i] as any; expect(JSON.parse(JSON.stringify(readMap(file(f + '.json'), file(f + '.svg'))))).toEqual(JSON.parse(JSON.stringify(known)));
  });
  // Two later exports, with a layer more in the drawing, and what the script made of them: see docs/DEVELOPING.md.
  it.each(['pointy-topped', 'flat-topped'])('%s is read as the script reads it', f => {
    const { seaHexes, tufts, ...known } = JSON.parse(readFileSync(`test/maps/${f}.json`, 'utf8')); expect(JSON.parse(JSON.stringify(readMap(file(f + '.json'), file(f + '.svg'))))).toEqual(JSON.parse(JSON.stringify(known))); expect(known.peaks.length).toBeGreaterThan(50);
  });
  it('with flat tops keeps every hex where the file has it', () => {
    const raw = JSON.parse(file('flat-topped.json')), M = readMap(file('flat-topped.json'), file('flat-topped.svg')), at = FLATTOP.first, all = newWorld([{ ...M, at }]).plan(...at).hexes, two = (v: number) => String(v).padStart(2, '0'); expect(M.tops).toBe('flat'); expect(all.length).toBe(572);
    for (const h of Object.values<any>(raw.hexes)) { const [q, r] = FLATTOP.hexOf(two(h.q) + two(h.r)), o = all.find(o => o.q === q && o.r === r); expect(o.t).toBe(h.terrain === 'rocks' ? 'water' : h.terrain ?? 'plains'); expect(o.town?.name).toBe(h.town?.name); expect(o.danger?.name).toBe(h.danger?.name); }
    const id = ([, q, r]: RegExpMatchArray) => `q${r}_r${ROWS - 1 - +q}`; M.riverEdges.forEach((e, i) => expect(e).toBe(Object.values<any>(raw.rivers).flatMap(r => r.channel)[i].replace(/q(\d+)_r(\d+)/g, (...m: any) => id(m))));
  });
  it('with flat tops has its mountains in mountain hexes, and its towns in theirs', () => {
    const M = readMap(file('flat-topped.json'), file('flat-topped.svg')), of = (x: number, z: number) => { const [q, r] = FLATTOP.hexAt(x, z); return M.hexes.find(h => h.q === q && h.r === r); }, rocky = (q: number, r: number) => [[q, r], ...FLATTOP.neighbours(q, r)].some(([a, b]) => M.hexes.find(h => h.q === a && h.r === b)?.t === 'mountain');
    for (const [x, z] of M.peaks) { const h = of(x, z); expect(rocky(h.q, h.r)).toBe(true); } expect(M.icons.some(([x, z]) => !!of(x, z).town)).toBe(true);
  });
  it('says what is wrong with a file', () => {
    expect(() => readMap('{', svg)).toThrow(/cannot be read/); expect(() => readMap(file('bright_mill.json'), svg)).toThrow(/not a map/); expect(() => readMap(json, file('bright_mill.svg'))).toThrow(/not a map/);
    expect(() => readMap(edit(d => { for (const k in d.hexes) if (d.hexes[k].q > 17) delete d.hexes[k]; }), svg)).toThrow(/18 by 26 hexes/); expect(() => readMap(edit(d => { d.hexes = {}; }), svg)).toThrow(/no hexes/);
    expect(() => readMap(json, svg.replaceAll('#A5A16A', '#112233'))).toThrow(/another style/); expect(() => readMap(json, file('bottom-left.svg'))).toThrow(/two different maps/);
  });
  it('lets nothing of a doctored file into the page', () => {
    const bad = '<img src=x onerror=alert(1)>', towns = (f: (t: any) => void) => readMap(edit(d => { for (const h of Object.values<any>(d.hexes)) if (h.town) f(h.town); }), svg).hexes.flatMap((h): Town[] => h.town ? [h.town] : []);
    for (const t of towns(t => { t.type = bad; t.link = 'javascript:alert(1)'; })) { expect(t.type).toBe('town'); expect(t.link).toBeUndefined(); }
    expect(() => readMap(edit(d => { d.hexes.q4_r12.q = bad; }), svg)).toThrow();
  });
  it('takes a kind of land it does not know for open country', () => { expect(readMap(edit(d => { d.hexes.q4_r12.terrain = 'tundra'; }), svg).hexes.find(h => h.q === 4 && h.r === 12).t).toBe('plains'); });
});
