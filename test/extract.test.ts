// The plugin reads Watabou's own files, and must make of them what tools/extract.py makes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Town } from '../src/generator/types';
import { readMap } from '../src/generator/extract';
import { ATLAS } from '../src/maps';

const file = (name: string) => readFileSync(`sources/${name}`, 'utf8'), json = file('galadran_shore.json'), svg = file('galadran_shore.svg');
const edit = (f: (d: any) => void) => { const d = JSON.parse(json); f(d); return JSON.stringify(d); };

describe('a map from Perilous Shores', () => {
  it.each(['galadran_shore', 'bottom-left'].map((f, i) => [ATLAS[i].name, f, i] as const))('%s is read as the script reads it', (_, f, i) => {
    const { at, seaHexes, tufts, ...known } = ATLAS[i] as any; expect(JSON.parse(JSON.stringify(readMap(file(f + '.json'), file(f + '.svg'))))).toEqual(JSON.parse(JSON.stringify(known)));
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
