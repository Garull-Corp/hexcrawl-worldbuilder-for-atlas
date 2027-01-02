// The rules a GM may change: by the book when nothing is said, and never such that the map could not work with them.
import { describe, expect, it } from 'vitest';
import { camped, saveDC, stamina, walk, worn } from '../src/map/clock';
import { type Ahead, MOST, RULES, SYSTEMS, aboard, aboutOf, type Best, bestPace, brief, distance, footHours, height, hoursInto, many, type Means, meansOf, mid, miles, milesAt, one, paceHours, paceOver, rulesOf, systemOf } from '../src/map/rules';
import { effectOf, speedIn } from '../src/map/weather';

const dawn = { t: 8, walked: 0, rested: 8, pushed: 0 }, by = (r: Partial<typeof RULES>) => ({ ...RULES, ...r }), [FOOT, SHIP, FLY] = RULES.means;

describe('the rules', () => {
  it('are those of the book when nothing was saved', () => { for (const s of [undefined, null, 'x', {}, []]) expect(rulesOf(s)).toEqual(RULES); });
  it('keep what was set, and nothing that makes no sense', () => {
    expect(rulesOf({ hex: 3, free: true, tired: 'rest', gap: 0 })).toEqual(by({ hex: 3, free: true, tired: 'rest', gap: 0 }));
    expect(rulesOf({ hex: 0, slow: -4, normal: '24', fast: NaN, ship: Infinity, fly: 0, day: 90, tired: 'often', free: 1, other: 2 })).toEqual(RULES);
  });
  it('take as long over a hex as the book says', () => { expect([0, 1, 2].map(p => paceHours(RULES, FOOT, p))).toEqual([48 / 18, 2, 1.6]); expect(paceHours(RULES, SHIP, 1)).toBe(3); });
  it('take longer over a larger hex, and less time at a greater speed', () => { expect(paceHours(by({ hex: 12 }), FOOT, 1)).toBe(4); expect(paceHours(RULES, { miles: 48, hours: 8 }, 1)).toBe(1); expect(paceHours(by({ hex: 12 }), { miles: 96, hours: 24 }, 1)).toBe(3); expect(miles(by({ hex: 1.1 }), 3)).toBe(3.3); });
  it('change no speed with the hours until the party is worn out', () => { for (const day of [1, 4, 24]) for (const p of [0, 1, 2]) expect(paceHours(by({ day }), FOOT, p)).toBe(paceHours(RULES, FOOT, p)); });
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

describe('a means of travel of the GM\'s own', () => {
  const turtle: Means = { id: 'x1', name: 'Riding a giant turtle', miles: 6, hours: 8, where: 'land', paces: true, tires: true }, own = by({ means: [...RULES.means, turtle] }), open: Ahead = { wet: false, molten: false, best: 2, road: false }, sea = { ...open, wet: true, best: 1 as Best }, lava = { ...open, molten: true };
  const into = (m: Partial<Means>, to: Ahead, pace = 1, wet = false, r = own) => hoursInto(r, { ...turtle, ...m }, pace, wet, to);
  it('takes as long as was set, and the other paces follow', () => { expect([0, 1, 2].map(p => into({}, open, p))).toEqual([32 / 3, 8, 6.4]); expect([0, 1, 2].map(p => milesAt(own, turtle, p))).toEqual([4.5, 6, 7.5]); expect(into({}, open, 0, false, { ...own, slower: .5 })).toBe(16); });
  it('goes only where it can', () => {
    const can = (where: Means['where']) => [open, sea, lava].map(to => into({ where }, to) < Infinity); expect(can('land')).toEqual([true, false, false]); expect(can('both')).toEqual([true, true, false]); expect(can('air')).toEqual([true, true, true]);
    expect(can('water')).toEqual([false, true, false]); expect(into({ where: 'water' }, open, 1, true)).toBe(8); expect(into({ where: 'water' }, lava, 1, true)).toBe(Infinity); // from the sea it lands at the shore
  });
  it('is slowed by terrain and helped by roads on land only', () => {
    const swamp = { ...open, best: 0 as Best }; for (const where of ['land', 'both'] as const) { expect(into({ where }, swamp, 2)).toBe(32 / 3); expect(into({ where }, { ...swamp, road: true }, 0)).toBe(8); expect(into({ where }, { ...swamp, best: 'half' }, 1)).toBe(16); }
    expect(into({ where: 'air' }, swamp, 2)).toBe(6.4); expect(into({ where: 'both' }, { ...sea, best: 0 }, 2)).toBe(6.4); expect(into({ where: 'both' }, sea, 0)).toBe(32 / 3);
  });
  it('with a single speed keeps it whatever pace is set, but for terrain and roads', () => { for (const p of [0, 1, 2]) { for (const where of ['land', 'both', 'air'] as const) expect(into({ where, paces: false }, open, p)).toBe(8); expect(into({ paces: false }, { ...open, best: 0 }, p)).toBe(32 / 3); expect(into({ paces: false }, { ...open, road: true }, p)).toBe(6.4); expect(hoursInto(RULES, SHIP, p, true, sea)).toBe(3); } });
  it('counts for nothing in free travel', () => { for (const to of [open, sea, lava]) expect(into({}, to, 1, false, { ...own, free: true })).toBe(0); });
  it('gives way to the first that can be there, once it is off the list', () => { expect(meansOf(own, 'x1', true).id).toBe('x1'); expect([meansOf(RULES, 'x1', false).id, meansOf(RULES, 'x1', true).id]).toEqual(['foot', 'ship']); expect(meansOf({ means: [SHIP, turtle] }, 'foot', false).id).toBe('x1'); expect(meansOf({ means: [turtle] }, 'foot', true).id).toBe('x1'); });
  it('is kept by a party that is set down where it can be, or else changed for the first that can', () => {
    const at = (id: string, wet: boolean, r = own) => aboard(r, id, wet); expect([at('foot', true), at('ship', true), at('ship', false), at('foot', false), at('fly', true), at('fly', false)]).toEqual(['ship', 'ship', 'foot', 'foot', 'fly', 'fly']); expect([at('x1', false), at('x1', true)]).toEqual(['x1', 'ship']);
    const both = by({ means: [...RULES.means, { ...turtle, where: 'both' }] }); expect([at('x1', false, both), at('x1', true, both)]).toEqual(['x1', 'x1']); expect(at('foot', true, by({ means: [FOOT] }))).toBe('foot'); // nothing on the list can sail
  });
  it('is kept as it was saved, and makes the rules the GM\'s own', () => { const back = rulesOf(JSON.parse(JSON.stringify(own))); expect(back).toEqual(own); expect(systemOf(back)).toBe('custom'); expect(systemOf(by({ means: [FOOT, SHIP] }))).toBe('custom'); expect(systemOf(by({ faster: 1.5 }))).toBe('custom'); });
  it('is left out where it makes no sense, and the others are kept', () => {
    const bad = [null, 7, 'x', [], {}, { ...turtle, id: '' }, { ...turtle, id: 3 }, { ...turtle, name: ' ' }, { ...turtle, name: 'x'.repeat(61) }, { ...turtle, miles: 0 }, { ...turtle, miles: '6' }, { ...turtle, miles: NaN }, { ...turtle, miles: Infinity }, { ...turtle, hours: 0 }, { ...turtle, hours: 721 }, { ...turtle, where: 'moon' }, { ...turtle, where: 'toString' }, { ...turtle, where: ['land'] }, { ...turtle, paces: 1 }, { ...turtle, tires: 1 }, { ...turtle, tires: null }];
    for (const v of bad) expect(rulesOf({ means: [v, turtle] }).means, JSON.stringify(v)).toEqual([turtle]); expect(rulesOf({ means: [turtle, { ...turtle, name: 'Another' }, { ...FOOT, more: 1 }] }).means).toEqual([turtle, FOOT]);
    expect(rulesOf({ means: Array.from({ length: MOST + 5 }, (_, i) => ({ ...turtle, id: `m${i}` })) }).means).toHaveLength(MOST); for (const means of [[], bad, null, 'x', {}, 3]) expect(rulesOf({ means })).toEqual(RULES);
    expect(rulesOf({ means: [turtle], slower: 0, faster: 'x' })).toEqual(by({ means: [turtle] }));
  });
  it('tires the party as before, where it was saved before that could be set', () => {
    const old = (means: Means[]) => JSON.parse(JSON.stringify(means, (k, v) => k === 'tires' ? undefined : v));
    for (const [id, { rules }] of Object.entries(SYSTEMS)) { const back = rulesOf({ ...structuredClone(rules), means: old(rules.means) }); expect(back).toEqual(rules); expect(systemOf(back)).toBe(id); }
    expect(rulesOf({ means: old((['land', 'water', 'both', 'air'] as const).map(where => ({ ...turtle, id: where, where }))) }).means.map(m => m.tires)).toEqual([true, false, true, true]);
    const cart = { ...turtle, tires: false }, galley = { ...SHIP, tires: true }; expect(rulesOf({ means: [cart, galley] }).means).toEqual([cart, galley]); expect(systemOf(by({ means: [{ ...FOOT, tires: false }, SHIP, FLY] }))).toBe('custom');
  });
});

describe('speeds saved before there was a list', () => {
  const was = { hex: 6, slow: 17, normal: 23, fast: 31, ship: 60, fly: 2.5, day: 10, terrain: true, roads: 'fast', tired: 'saves' }, now = rulesOf(was), [foot, ship, fly] = now.means;
  it('are the same still', () => {
    [was.slow, was.normal, was.fast].forEach((mi, p) => { expect(paceHours(now, foot, p)).toBeCloseTo(6 * 10 / mi, 9); expect(paceHours(now, fly, p)).toBeCloseTo(6 * 10 / mi / 2.5, 9); }); expect(paceHours(now, ship, 1)).toBeCloseTo(6 * 24 / 60, 9); expect(now.day).toBe(10); expect(now.means.map(m => m.id)).toEqual(['foot', 'ship', 'fly']);
  });
  it('are the same at the ends of what could be set, too', () => { for (const [slow, normal, fast, fly] of [[1, 1000, 1000, 50], [1, 1, 1000, .1], [1000, 1, 1, 1]]) { const r = rulesOf({ slow, normal, fast, fly, ship: 5000, day: 24 }); [slow, normal, fast].forEach((mi, p) => { expect(milesAt(r, r.means[0], p)).toBeCloseTo(mi, 6); expect(milesAt(r, r.means[2], p)).toBeCloseTo(mi * fly, 6); }); expect(r.means[1].miles).toBe(5000); } });
  it('are not read again once there is a list', () => { expect(rulesOf({ ...JSON.parse(JSON.stringify(now)), slow: 5, normal: 5, day: 4 })).toEqual({ ...now, day: 4 }); });
});

describe('rules saved before there were game systems', () => {
  const old = { hex: 6, free: false, slow: 18, normal: 24, fast: 30, ship: 48, fly: 1, terrain: true, roads: true, day: 8, tired: 'saves', dc: 11, daily: true, storms: true };
  it('are D&D 2024 where nothing had been changed', () => { expect(rulesOf(old)).toEqual(RULES); expect(systemOf(rulesOf(old))).toBe('dnd2024'); });
  it('keep what the GM had set', () => {
    const r = rulesOf({ ...old, hex: 3, normal: 20, terrain: false, roads: false, tired: 'rest', dc: 14, daily: false, storms: false });
    expect(r).toEqual(by({ hex: 3, means: [{ ...FOOT, miles: 20 }, SHIP, { ...FLY, miles: 20 }], slower: .9, faster: 1.5, terrain: false, roads: 'none', tired: 'rest', dc: 14, gap: 0, storms: false })); expect(systemOf(r)).toBe('custom');
  });
  it('do not undo what was set since', () => { expect(rulesOf({ daily: false, gap: 12 }).gap).toBe(12); });
});

describe('the game systems', () => {
  const all = Object.entries(SYSTEMS), { dnd2014: { rules: OLD }, generic: { rules: PLAIN } } = SYSTEMS;
  it('are kept as they are, and known again', () => { for (const [k, s] of all) { const back = rulesOf(JSON.parse(JSON.stringify(s.rules))); expect(back).toEqual(s.rules); expect(systemOf(back)).toBe(k); } });
  it('are Custom once a single thing is another', () => {
    for (const [, s] of all) for (const change of [r => r.hex = 7, r => r.lands.swamp.pace = 1, r => r.lands.water.foraging = 'None', r => r.skies.Fog = 'Thick', r => r.about = 'x', r => r.means.pop(), r => r.means.push({ ...FOOT, id: 'x' }), r => r.means[1].hours = 12, r => r.slower = .5] as ((r: any) => void)[]) { const r = structuredClone(s.rules); change(r); expect(systemOf(r)).toBe('custom'); }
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
    for (const p of [0, 1, 2]) { const whole = paceHours(OLD, FOOT, p); for (const k of ['swamp', 'mountain', 'forest-dark', 'arctic'] as const) { expect(footHours(OLD, FOOT, p, OLD.lands[k].pace, false)).toBe(whole * 2); expect(footHours(OLD, FOOT, p, OLD.lands[k].pace, true)).toBe(whole); } for (const k of ['plains', 'desert', 'forest-light'] as const) for (const road of [true, false]) expect(footHours(OLD, FOOT, p, OLD.lands[k].pace, road)).toBe(whole); }
  });
  it('halve it on a road too where roads are no help, and nowhere where terrain does not count', () => { expect(footHours(by({ roads: 'none' }), FOOT, 1, 'half', true)).toBe(4); expect(footHours(by({ roads: 'fast' }), FOOT, 1, 'half', true)).toBe(1.6); expect(footHours(by({ terrain: false }), FOOT, 1, 'half', false)).toBe(2); });
  it('ask for skis only where Fast is the best over snow', () => { expect(bestPace('half', true, false)).toBe('half'); expect(bestPace(0, true, false)).toBe(0); });
});

describe('what a pace does, and the speed in weather', () => {
  const plain = (r: unknown) => JSON.parse(JSON.stringify(r)), before = (r: object) => { const { paceEffects: _a, paceTexts: _b, weatherSlows: _c, weatherSpeed: _d, ...old } = plain(r); return old; };
  it('leave rules that were saved before them the system they were', () => { for (const [k, s] of Object.entries(SYSTEMS)) { expect(rulesOf(before(s.rules))).toEqual(s.rules); expect(systemOf(rulesOf(before(s.rules)))).toBe(k); } });
  it('come from the system that changed rules are most like', () => { for (const s of Object.values(SYSTEMS)) { const was = { ...before(s.rules), hex: 12, tired: 'never' }, now = rulesOf(was); expect(now.paceTexts).toEqual(s.rules.paceTexts); expect(now.paceEffects).toBe(s.rules.paceEffects); } });
  it('are kept as they were set, and nonsense is left out', () => {
    const r = rulesOf({ paceEffects: false, paceTexts: { slow: '', fast: 7 }, weatherSlows: true, weatherSpeed: { Storm: .3, Rain: 0, Snow: 2, Fog: '1', Blizzard: NaN, Hail: .5 } });
    expect(r).toEqual(by({ paceEffects: false, paceTexts: { ...RULES.paceTexts, slow: '' }, weatherSlows: true, weatherSpeed: { ...RULES.weatherSpeed, Storm: .3 } })); for (const v of [null, [], 3, 'x'] as unknown[]) expect(rulesOf({ paceTexts: v, weatherSpeed: v })).toEqual(RULES);
  });
  it('slow nobody until the GM wants it, nor in free travel', () => { const storm = { kind: 'storm', cold: 0, dry: 0 } as const; for (const s of Object.values(SYSTEMS)) expect(speedIn(storm, s.rules)).toBe(1); expect(speedIn(storm, by({ weatherSlows: true, free: true }))).toBe(1); });
  it('go by the kind of weather', () => { const r = by({ weatherSlows: true }), at = (kind: any, cold = 0) => speedIn({ kind, cold, dry: 0 }, r); expect([at('storm'), at('rain', 1), at('fog'), at('ash'), at('frost'), at('cloud')]).toEqual([.5, .75, .75, .5, 1, 1]); });
  it('make the rules Custom', () => { for (const s of Object.values(SYSTEMS)) expect(systemOf({ ...s.rules, weatherSlows: true })).toBe('custom'); });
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
