// The rules a GM may change: by the book when nothing is said, and never such that the map could not work with them.
import { describe, expect, it } from 'vitest';
import { camped, saveDC, stamina, walk, worn } from '../src/map/clock';
import { RULES, SYSTEMS, aboutOf, type Best, bestPace, brief, distance, footHours, height, many, mid, miles, one, paceHours, paceOver, rulesOf, shipHours, systemOf } from '../src/map/rules';
import { effectOf } from '../src/map/weather';

const dawn = { t: 8, walked: 0, rested: 8, pushed: 0 }, by = (r: Partial<typeof RULES>) => ({ ...RULES, ...r });

describe('the rules', () => {
  it('are those of the book when nothing was saved', () => { for (const s of [undefined, null, 'x', {}, []]) expect(rulesOf(s)).toEqual(RULES); });
  it('keep what was set, and nothing that makes no sense', () => {
    expect(rulesOf({ hex: 3, free: true, tired: 'rest', gap: 0 })).toEqual(by({ hex: 3, free: true, tired: 'rest', gap: 0 }));
    expect(rulesOf({ hex: 0, slow: -4, normal: '24', fast: NaN, ship: Infinity, day: 90, tired: 'often', free: 1, other: 2 })).toEqual(RULES);
  });
  it('take as long over a hex as the book says', () => { expect([0, 1, 2].map(p => paceHours(RULES, p))).toEqual([48 / 18, 2, 1.6]); expect(shipHours(RULES)).toBe(3); });
  it('take longer over a larger hex, and less time at a greater speed', () => { expect(paceHours(by({ hex: 12 }), 1)).toBe(4); expect(paceHours(by({ normal: 48 }), 1)).toBe(1); expect(shipHours(by({ ship: 96, hex: 12 }))).toBe(3); expect(miles(by({ hex: 1.1 }), 3)).toBe(3.3); });
  it('cover the miles of a day in a day, however long it is', () => { const r = by({ day: 10 }); expect(24 / r.hex * paceHours(r, 1)).toBe(10); });
});

describe('the pace over a terrain', () => {
  const [SLOW, NORMAL, FAST] = [0, 1, 2] as const, all: Best[] = [SLOW, NORMAL, FAST];
  it('is Fast over arctic land with skis, and Normal at most without', () => {
    const over = (skis: boolean) => [0, 1, 2].map(p => paceOver(RULES, p, bestPace(FAST, true, skis), false)); expect(over(true)).toEqual([SLOW, NORMAL, FAST]); expect(over(false)).toEqual([SLOW, NORMAL, NORMAL]);
  });
  it('is no other for skis where no snow asks for them', () => { for (const best of all) for (const skis of [true, false]) expect(bestPace(best, false, skis)).toBe(best); });
  it('is Fast on a road, and Normal where the terrain allows only Slow', () => { for (const p of [0, 1, 2]) expect(all.map(best => paceOver(RULES, p, best, true))).toEqual([NORMAL, FAST, FAST]); });
  it('is the chosen one where neither terrain nor roads count', () => { const r = by({ terrain: false, roads: 'none' }); for (const p of [0, 1, 2]) for (const road of [true, false]) expect(paceOver(r, p, SLOW, road)).toBe(p); });
});

describe('a party', () => {
  const legs = [2, 2, 2, 2, 2, 2];
  it('that never tires goes on without a save or a rest', () => { const r = by({ tired: 'never' }); expect(worn({ walked: 50 }, r)).toBe(false); expect(walk(dawn, legs, false, r).pushed).toBe(0); expect(walk(dawn, legs, true, r).t).toBe(20); });
  it('is worn out after a day of the length that was set', () => { const r = by({ day: 4 }); expect(worn({ walked: 4 }, r)).toBe(true); expect(stamina({ walked: 2 }, r)).toBe(.5); expect(walk(dawn, legs, false, r).pushed).toBe(8); });
  it('may rest again at once where no time between long rests is asked for', () => { expect(camped({ ...dawn, t: 10 }, by({ gap: 0 })).t).toBe(18); expect(camped({ ...dawn, t: 10 }).t).toBe(32); });
  it('saves against the DC that was set', () => { expect(saveDC({ pushed: 2 }, by({ dc: 15 }))).toBe(17); });
});

describe('rules saved before there were game systems', () => {
  const old = { hex: 6, free: false, slow: 18, normal: 24, fast: 30, ship: 48, fly: 1, terrain: true, roads: true, day: 8, tired: 'saves', dc: 11, daily: true, storms: true };
  it('are D&D 2024 where nothing had been changed', () => { expect(rulesOf(old)).toEqual(RULES); expect(systemOf(rulesOf(old))).toBe('dnd2024'); });
  it('keep what the GM had set', () => {
    const r = rulesOf({ ...old, hex: 3, normal: 20, terrain: false, roads: false, tired: 'rest', dc: 14, daily: false, storms: false });
    expect(r).toEqual(by({ hex: 3, normal: 20, terrain: false, roads: 'none', tired: 'rest', dc: 14, gap: 0, storms: false })); expect(systemOf(r)).toBe('custom');
  });
  it('do not undo what was set since', () => { expect(rulesOf({ daily: false, gap: 12 }).gap).toBe(12); });
});

describe('the game systems', () => {
  const all = Object.entries(SYSTEMS), { dnd2014: { rules: OLD }, generic: { rules: PLAIN } } = SYSTEMS;
  it('are kept as they are, and known again', () => { for (const [k, s] of all) { const back = rulesOf(JSON.parse(JSON.stringify(s.rules))); expect(back).toEqual(s.rules); expect(systemOf(back)).toBe(k); } });
  it('are Custom once a single thing is another', () => {
    for (const [, s] of all) for (const change of [r => r.hex = 7, r => r.lands.swamp.pace = 1, r => r.lands.water.foraging = 'None', r => r.skies.Fog = 'Thick', r => r.about = 'x'] as ((r: any) => void)[]) { const r = structuredClone(s.rules); change(r); expect(systemOf(r)).toBe('custom'); }
  });
  it('share nothing that could be changed by mistake', () => { const r = rulesOf({}); r.lands.swamp.pace = 2; r.skies.Fog = ''; expect(rulesOf({})).toEqual(RULES); expect(RULES.lands.swamp.pace).toBe(0); });
  it('say nothing of the rules when Generic', () => {
    expect(PLAIN).toMatchObject({ lines: false, effects: false, tired: 'rest', creature: '', about: '' }); expect(JSON.stringify(PLAIN)).not.toMatch(/\bDC\b|\bsave\b|Constitution|Exhaustion|advantage|obscured|Perception|(long|short) rest|\bAC\b|\bHP\b|\bCR\b|\dd\d/);
    expect(effectOf({ kind: 'storm', cold: 0, dry: 0 }, PLAIN)).toBe('');
  });
  it('tell the weather of 2024 as they always did, and nothing of clouds', () => {
    const tell = (kind: any, cold = 0, dry = 0) => effectOf({ kind, cold, dry });
    expect(tell('storm')).toBe('Lightly obscured, Disadvantage on Perception checks and on ranged weapon attacks. Open flames go out.'); expect(tell('storm', 1)).toBe('Lightly obscured, Disadvantage on Perception checks and on ranged weapon attacks.'); expect(tell('storm', 0, 1)).toBe(tell('storm', 1));
    expect(tell('rain')).toBe('Lightly obscured, Disadvantage on Perception checks.'); expect(tell('rain', 1)).toBe(tell('rain')); expect(tell('rain', 0, 1)).toBe(tell('rain')); expect(tell('fog')).toBe('Heavily obscured: hard to see more than a few steps ahead.');
    expect(tell('ash')).toBe('Choking ash: lightly obscured, Disadvantage on Perception checks. Embers set dry things alight.'); expect(tell('cloud')).toBe('');
  });
  it('halve the speed over hard terrain in 2014, at any pace, but not on a road', () => {
    for (const p of [0, 1, 2]) { const whole = paceHours(OLD, p); for (const k of ['swamp', 'mountain', 'forest-dark', 'arctic'] as const) { expect(footHours(OLD, p, OLD.lands[k].pace, false)).toBe(whole * 2); expect(footHours(OLD, p, OLD.lands[k].pace, true)).toBe(whole); } for (const k of ['plains', 'desert', 'forest-light'] as const) for (const road of [true, false]) expect(footHours(OLD, p, OLD.lands[k].pace, road)).toBe(whole); }
  });
  it('halve it on a road too where roads are no help, and nowhere where terrain does not count', () => { expect(footHours(by({ roads: 'none' }), 1, 'half', true)).toBe(4); expect(footHours(by({ roads: 'fast' }), 1, 'half', true)).toBe(1.6); expect(footHours(by({ terrain: false }), 1, 'half', false)).toBe(2); });
  it('ask for skis only where Fast is the best over snow', () => { expect(bestPace('half', true, false)).toBe('half'); expect(bestPace(0, true, false)).toBe(0); });
});

describe('nonsense in the new settings', () => {
  it('is left out, and what stands beside it is kept', () => {
    const r = rulesOf({ roads: 'sideways', step: -1, short: 0, long: 0, gap: -3, check: ' ', target: 7, toll: 'x'.repeat(61), shortName: '', longName: null, lines: 'yes', effects: 0, creature: 5, about: 'x'.repeat(401), lands: { swamp: { pace: 3, navigation: 12, foraging: 'Roll 9' }, moon: { pace: 1 }, water: 'wet', desert: { pace: '1' } }, skies: { Fog: 4, Rain: 'Wet', Hail: 'Ouch' } });
    const want = structuredClone(RULES); want.lands.swamp.foraging = 'Roll 9'; want.skies.Rain = 'Wet'; expect(r).toEqual(want);
  });
  it('does no harm where a list or nothing stands for the tables', () => { for (const v of [null, [], 3, 'x', [1, 2]]) expect(rulesOf({ lands: v, skies: v })).toEqual(RULES); });
  it('is told from what may be empty', () => { const r = rulesOf({ creature: '', about: '', lands: { plains: { navigation: '', pace: 'half' } }, skies: { Fog: '' }, gap: 0, step: 0 }); expect(r).toMatchObject({ creature: '', about: '', gap: 0, step: 0 }); expect(r.lands.plains).toEqual({ ...RULES.lands.plains, navigation: '', pace: 'half' }); expect(r.skies.Fog).toBe(''); });
});

describe('rests and checks of the GM\'s own', () => {
  it('take as long as was set', () => { expect(camped({ ...dawn, t: 30 }, by({ long: 10, gap: 0 })).t).toBe(40); expect(camped({ ...dawn, t: 10 }, by({ gap: 24 })).t).toBe(40); expect(camped({ ...dawn, t: 10 }, by({ long: 168, gap: 0 })).t).toBe(178); });
  it('go up by what was set', () => { expect(saveDC({ pushed: 3 }, by({ dc: 10, step: 2 }))).toBe(16); expect(saveDC({ pushed: 3 }, by({ step: 0 }))).toBe(11); });
});

describe('what is written', () => {
  it('fits a name into a sentence', () => {
    expect([mid('Long rest'), mid('DC'), mid('Camp')]).toEqual(['long rest', 'DC', 'camp']); expect([one('long rest'), one('endurance check')]).toEqual(['a long rest', 'an endurance check']);
    expect(['long rest', 'Constitution save', 'camp', 'watch', 'vigil by day', 'recovery'].map(many)).toEqual(['long rests', 'Constitution saves', 'camps', 'watches', 'vigil by days', 'recoveries']); expect([brief('Constitution save'), brief('Fortitude')]).toEqual(['save', 'Fortitude']);
  });
  it('gives distances and heights in either unit', () => { expect([distance('mi', 42), distance('km', 6), distance('km', 100)]).toEqual(['42 miles', '9.7 km', '160.9 km']); expect([height('mi', 1234), height('km', 1234)]).toEqual(['1,250 ft', '380 m']); });
  it('tells of a creature what is asked for and there', () => {
    const { about } = RULES; expect(aboutOf(about, { class: 'Fighter 1 / Wizard 10', species: 'Elf', level: 11, ac: 14, hp: 72, passive_perception: 13 })).toBe('Elf Fighter 1 / Wizard 10, AC 14, HP 72, Passive Perception 13');
    expect(aboutOf(about, { class: 'Bard', level: 3, ac: 12, hp: 20 })).toBe('Bard 3, AC 12, HP 20'); expect(aboutOf(about, { cr: '1/4', ac: 0, hp: 7 })).toBe('CR 1/4, AC 0, HP 7'); expect(aboutOf(about, {})).toBe('');
    expect(aboutOf('', { ac: 3 })).toBe(''); expect(aboutOf('Armor {Armor class}, tough', { 'Armor class': 3 })).toBe('Armor 3, tough');
  });
});
