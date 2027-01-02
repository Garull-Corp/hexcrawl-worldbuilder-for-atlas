// How a party travels, and what the map says of the rules. The web page goes by the 2024 rules; in Obsidian the GM picks a game system or sets all of this.

/** The most a terrain allows, 0 slow to 2 fast; or any pace, at half the speed. */
export type Best = 0 | 1 | 2 | 'half';
/** A terrain: its best pace, and the lines the hex card shows of it as they are written here. An empty one is not shown. */
export interface Ground { pace: Best; navigation: string; foraging: string; searching: string; encounters: string }
export const LANDS = { plains: 'Grassland', arctic: 'Arctic', desert: 'Desert', 'forest-light': 'Light forest', 'forest-dark': 'Dark forest', 'forest-dead': 'Dead forest', swamp: 'Swamp', mountain: 'Mountain', water: 'Open water', lava: 'Molten rock' } as const;
export type LandKind = keyof typeof LANDS;
export const LINES = { navigation: 'Navigation', foraging: 'Foraging', searching: 'Searching', encounters: 'Encounters at' } as const;
/** The weather that does something to those inside it, by its name in weather.ts. */
export const SKIES = ['Storm', 'Blizzard', 'Sandstorm', 'Rain', 'Snow', 'Blowing dust', 'Fog', 'Firestorm', 'Deep freeze'] as const;
export type Sky = typeof SKIES[number];
/** The paces a party can choose from, in the order of their numbers in a journey: 0 slow, 1 normal, 2 fast. */
export const GAITS = ['slow', 'normal', 'fast'] as const;
export type Gait = typeof GAITS[number];
/** What they are called. */
export const PACE = ['Slow', 'Normal', 'Fast'];

/** Over what a means of travel can go. Whoever goes by air crosses everything. */
export const WHERE = { land: 'Land', water: 'Water', both: 'Land and water', air: 'Air' } as const;
export type Where = keyof typeof WHERE;
/** A means of travel: so many miles in so many hours at Normal pace, over all it can cross. paces: whether the party can choose Slow or Fast. tires: whether its hours cost the party stamina. id: what a journey keeps of it, so that it can be renamed. */
export interface Means { id: string; name: string; miles: number; hours: number; where: Where; paces: boolean; tires: boolean }

export interface Rules {
  /** From one hex to the next, in miles. Whatever the GM reads, every distance is kept in miles. */
  hex: number;
  /** Any charted hex can be reached, over land, water and mountains alike, and no time goes by. Most of the rest then counts for nothing. */
  free: boolean;
  /** What a party can travel by, one at least. */
  means: Means[];
  /** How many times as fast as Normal the other two paces are, whatever the party travels by. */
  slower: number; faster: number;
  /** Whether the travel menu tells what else each pace does, and what that is. */
  paceEffects: boolean; paceTexts: Record<Gait, string>;
  /** Mountains, woods and so on slow the party, each as its row in lands says. */
  terrain: boolean;
  /** On a road the party goes as if the pace were set to Fast; or at the pace that is set, whatever the terrain; or a road is no help. */
  roads: 'fast' | 'clear' | 'none';
  /** After so many hours of travel the party is worn out. No speed depends on it. */
  day: number;
  /** What happens then: a check for each further hour, no step further without a long rest, or nothing, for nobody tires. */
  tired: 'saves' | 'rest' | 'never';
  /** That check, what comes before its number, the first number, how much each further one adds, and what a failure costs. */
  check: string; target: string; dc: number; step: number; toll: string;
  /** The two rests, how many hours each takes, and how many must lie between the end of a long one and the next. */
  shortName: string; short: number; longName: string; long: number; gap: number;
  /** A storm that reaches the party stops it. */
  storms: boolean;
  /** Whether the hex card shows the lines of lands, and what they are. */
  lines: boolean; lands: Record<LandKind, Ground>;
  /** Whether the sky dial tells what the weather does, and what that is. */
  effects: boolean; skies: Record<Sky, string>;
  /** A house rule: whether weather slows the party, and how fast it is in each kind, as a share of what it would be. */
  weatherSlows: boolean; weatherSpeed: Record<Sky, number>;
  /** The properties that make a note a character or a monster, with commas between; none: every note is one. */
  creature: string;
  /** What is shown of one. A property stands in braces, and a part between commas is left out when the note has none of its properties. */
  about: string;
}

const ground = (pace: Best, navigation: number, foraging: number, searching: number, encounters: string): Ground => ({ pace, navigation: `DC ${navigation}`, foraging: `DC ${foraging}`, searching: `DC ${searching}`, encounters: `${encounters} × 10 ft` });
const LIGHT = 'Lightly obscured, Disadvantage on Perception checks', SIGHT = 'Lightly obscured, disadvantage on Perception checks that rely on sight', FOG = 'Heavily obscured: hard to see more than a few steps ahead.', EMBERS = 'Embers set dry things alight.', FREEZE = 'Extreme cold: each hour a DC 10 Constitution save, or 1 Exhaustion level. Warm clothes or resistance to cold spare it. Water freezes, and bears a party on foot.';
/** The 2024 rules. The book has one row for forests, and none for molten rock. */
export const RULES: Rules = {
  hex: 6, free: false,
  means: [{ id: 'foot', name: 'On foot', miles: 24, hours: 8, where: 'land', paces: true, tires: true }, { id: 'ship', name: 'By ship', miles: 48, hours: 24, where: 'water', paces: false, tires: false }, { id: 'fly', name: 'Flying', miles: 24, hours: 8, where: 'air', paces: true, tires: true }], slower: .75, faster: 1.25,
  paceEffects: true, paceTexts: { slow: 'Advantage on Wisdom (Perception or Survival) checks.', normal: 'Disadvantage on Dexterity (Stealth) checks.', fast: 'Disadvantage on Wisdom (Perception or Survival) and Dexterity (Stealth) checks.' },
  terrain: true, roads: 'fast', day: 8, tired: 'saves', check: 'Constitution save', target: 'DC', dc: 11, step: 1, toll: '1 level of Exhaustion',
  shortName: 'Short rest', short: 1, longName: 'Long rest', long: 8, gap: 16, storms: true, lines: true,
  lands: {
    plains: ground(2, 5, 15, 15, '6d6'), arctic: ground(2, 10, 20, 10, '6d6'), desert: ground(1, 10, 20, 10, '6d6'), 'forest-light': ground(1, 15, 10, 15, '2d8'), 'forest-dark': ground(1, 15, 10, 15, '2d8'), 'forest-dead': ground(1, 15, 10, 15, '2d8'),
    swamp: ground(0, 15, 10, 20, '2d8'), mountain: ground(0, 15, 20, 20, '4d10'), water: ground(1, 10, 15, 15, '6d6'), lava: ground(0, 10, 30, 10, '6d6'),
  },
  effects: true,
  skies: { Storm: `${LIGHT} and on ranged weapon attacks. Open flames go out.`, Blizzard: `${LIGHT} and on ranged weapon attacks.`, Sandstorm: `${LIGHT} and on ranged weapon attacks.`, Rain: `${LIGHT}.`, Snow: `${LIGHT}.`, 'Blowing dust': `${LIGHT}.`, Fog: FOG, Firestorm: `Choking ash: lightly obscured, Disadvantage on Perception checks. ${EMBERS}`, 'Deep freeze': FREEZE },
  weatherSlows: false, weatherSpeed: { Storm: .5, Blizzard: .5, Sandstorm: .5, Rain: .75, Snow: .75, 'Blowing dust': .75, Fog: .75, Firestorm: .5, 'Deep freeze': 1 },
  creature: 'ac, hp', about: '{species} {class} {level}, CR {cr}, AC {ac}, HP {hp}, Passive Perception {passive_perception}',
};

const all = <K extends string, V>(keys: readonly K[], f: (k: K) => V) => Object.fromEntries(keys.map(k => [k, f(k)])) as Record<K, V>, KINDS = Object.keys(LANDS) as LandKind[];
// 2014: hard terrain halves the speed (Player's Handbook, p. 182), and a road only spares the party that. The book has no numbers for searching, and no encounter distance at sea.
// It sets the foraging DC by how much food there is, not by terrain, so those are the same as for 2024.
const HARD: LandKind[] = ['arctic', 'forest-dark', 'swamp', 'mountain'];
const OLD: Rules = {
  ...RULES, paceTexts: { slow: 'Able to use Stealth.', normal: '', fast: '−5 penalty to passive Wisdom (Perception) scores.' }, roads: 'clear', lands: all(KINDS, k => ({ ...RULES.lands[k], pace: HARD.includes(k) ? 'half' : 2, searching: '', ...k === 'water' && { encounters: '' } })),
  skies: { Storm: `${SIGHT} or hearing and on ranged weapon attacks. Open flames go out.`, Blizzard: `${SIGHT} or hearing and on ranged weapon attacks.`, Sandstorm: `${SIGHT} or hearing and on ranged weapon attacks.`, Rain: `${SIGHT} or hearing.`, Snow: `${SIGHT}.`, 'Blowing dust': `${SIGHT}.`, Fog: FOG, Firestorm: `Choking ash: lightly obscured, disadvantage on Perception checks that rely on sight. ${EMBERS}`, 'Deep freeze': FREEZE },
};
// No rules text at all. What is switched off here has plain words too, for whoever switches it on.
const PLAIN: Rules = {
  ...RULES, tired: 'rest', check: 'endurance check', target: 'Difficulty', toll: 'a level of fatigue', shortName: 'Break', longName: 'Camp', gap: 0,
  lines: false, lands: all(KINDS, k => ({ pace: RULES.lands[k].pace, navigation: '', foraging: '', searching: '', encounters: '' })), effects: false, skies: all(SKIES, () => ''), paceEffects: false, paceTexts: all(GAITS, () => ''), creature: '', about: '',
};
export const SYSTEMS = { dnd2024: { name: 'D&D 2024', rules: RULES }, dnd2014: { name: 'D&D 2014', rules: OLD }, generic: { name: 'Generic', rules: PLAIN } } as const;
export type System = keyof typeof SYSTEMS;
/** Which game system these are the rules of. With a single thing changed they are the GM's own. */
export const systemOf = (r: Rules): System | 'custom' => (Object.keys(SYSTEMS) as System[]).find(s => alike(r, SYSTEMS[s].rules)) ?? 'custom';
const alike = (a: unknown, b: unknown): boolean => a && b && typeof a === 'object' && typeof b === 'object' ? !(Array.isArray(a) && a.length !== (b as unknown[]).length) && Object.keys(b).every(k => alike((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) : a === b;

/** The least and the most that each number may be. */
export const BOUNDS = { hex: [.1, 100], slower: [.001, 1000], faster: [.001, 1000], day: [1, 24], dc: [1, 30], step: [0, 10], short: [.1, 168], long: [.5, 720], gap: [0, 720] } as const;
/** The same for the speed in a kind of weather. */
export const THROUGH = [.05, 1] as const;
/** The same for the speed of a means of travel. MOST: so many of them. */
export const SPEED = { miles: [.1, 50_000], hours: [.1, 720] } as const, MOST = 50;
const CHOICES: Partial<Record<keyof Rules, readonly string[]>> = { tired: ['saves', 'rest', 'never'], roads: ['fast', 'clear', 'none'] };
export const PACES: readonly Best[] = [2, 1, 0, 'half'];
/** The words that sentences are made with, so none may be missing. LONGEST: so many letters, and so many for any other text. */
export const WORDS = ['check', 'target', 'toll', 'shortName', 'longName'] as const, LONGEST = { word: 60, text: 400 };
export const rightWord = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && v.length <= LONGEST.word;
const rightText = (v: unknown): v is string => typeof v === 'string' && v.length <= LONGEST.text;
const part = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;

const within = (v: unknown, [least, most]: readonly [number, number]): v is number => typeof v === 'number' && v >= least && v <= most;
/** A list of means of travel without what makes no sense in it: each is kept as it is or not at all, and none twice. Saved before the GM could say what tires: all but what goes by water alone. */
function meansIn(list: unknown): Means[] {
  const out: Means[] = []; if (!Array.isArray(list)) return out;
  for (const v of list) {
    const { id, name, miles, hours, where, paces, tires = where !== 'water' } = part(v); if (out.length === MOST || !rightWord(id) || isFree({ id }) || out.some(m => m.id === id) || !rightWord(name) || !within(miles, SPEED.miles) || !within(hours, SPEED.hours) || typeof where !== 'string' || !Object.hasOwn(WHERE, where) || typeof paces !== 'boolean' || typeof tires !== 'boolean') continue;
    out.push({ id, name: name.trim(), miles, hours, where: where as Where, paces, tires });
  }
  return out;
}
/** Saved while there were three ways to travel and no list: miles on foot at each pace in a day of travel, those by ship in a day and a night, and flying so many times as fast as on foot. */
function listed(from: Record<string, unknown>) {
  const was = (k: string, usual: number, least: number, most: number) => { const v = from[k]; return within(v, [least, most]) ? v : usual; }, normal = was('normal', 24, 1, 1000), hours = was('day', 8, 1, 24), [foot, ship, fly] = structuredClone(RULES.means);
  from.means = [{ ...foot, miles: normal, hours }, { ...ship, miles: was('ship', 48, 1, 5000) }, { ...fly, miles: normal * was('fly', 1, .1, 50), hours }];
  from.slower = was('slow', 18, 1, 1000) / normal; from.faster = was('fast', 30, 1, 1000) / normal;
}

/** The game system that shares the most with these rules in what it says of terrain and weather. Of two alike, the first. */
function nearest(r: Rules): Rules {
  const like = (s: Rules) => SKIES.filter(k => r.skies[k] === s.skies[k]).length + KINDS.flatMap(k => Object.keys(s.lands[k]).filter(l => r.lands[k][l as keyof Ground] === s.lands[k][l as keyof Ground])).length + +(r.effects === s.effects) + +(r.lines === s.lines);
  return Object.values(SYSTEMS).map(s => s.rules).reduce((a, b) => like(b) > like(a) ? b : a);
}

/** The rules as they were saved, with whatever is missing or makes no sense as it is in the 2024 book. */
export function rulesOf(saved: unknown): Rules {
  const from = { ...part(saved) }, out = structuredClone(RULES) as unknown as Record<string, unknown>, { lands, skies, paceTexts, weatherSpeed } = out as unknown as Rules;
  if (typeof from.roads === 'boolean') from.roads = from.roads ? 'fast' : 'none'; if (from.daily === false) from.gap ??= 0; // saved before there were game systems
  if (!('means' in from)) listed(from); const means = meansIn(from.means); if (means.length) out.means = means;
  for (const k in RULES) {
    const v = from[k]; if (typeof v !== typeof out[k] || typeof v === 'object') continue; const b = BOUNDS[k as keyof typeof BOUNDS], some = CHOICES[k as keyof Rules];
    if (b ? (v as number) >= b[0] && (v as number) <= b[1] : some ? some.includes(v as string) : (WORDS as readonly string[]).includes(k) ? rightWord(v) : typeof v === 'boolean' || rightText(v)) out[k] = v;
  }
  for (const k in lands) { const was = part(part(from.lands)[k]); if (PACES.includes(was.pace as Best)) lands[k as LandKind].pace = was.pace as Best; for (const l in LINES) if (rightText(was[l])) lands[k as LandKind][l as keyof typeof LINES] = was[l]; }
  for (const k in skies) { const was = part(from.skies)[k]; if (rightText(was)) skies[k as Sky] = was; }
  for (const k in weatherSpeed) { const was = part(from.weatherSpeed)[k]; if (within(was, THROUGH)) weatherSpeed[k as Sky] = was; }
  // Rules saved before a pace had effects get those of the system they are most like, changed or not: whoever plays another game must not find the texts of 2024 among them.
  if (!('paceTexts' in from)) { const s = nearest(out as unknown as Rules); Object.assign(paceTexts, s.paceTexts); if (typeof from.paceEffects !== 'boolean') out.paceEffects = s.paceEffects; } else for (const k in paceTexts) { const was = part(from.paceTexts)[k]; if (rightText(was)) paceTexts[k as Gait] = was; }
  // Rules saved before there was a kind of weather get the text their own game system has for it, or they would no longer count as that system's.
  const late = SKIES.filter(k => !(k in part(from.skies))); if (late.length && late.length < SKIES.length) for (const s of Object.values(SYSTEMS)) { const as = { ...out, skies: { ...skies, ...Object.fromEntries(late.map(k => [k, s.rules.skies[k]])) } } as unknown as Rules; if (alike(as, s.rules)) { Object.assign(skies, as.skies); break; } }
  return out as unknown as Rules;
}

/* ---------- how long it takes ---------- */
type Speed = Pick<Means, 'miles' | 'hours'>;
/** Miles in the hours of its speed, at a pace from 0, slow, to 2, fast. */
export const milesAt = (r: Pick<Rules, 'slower' | 'faster'>, m: Speed, pace: number) => m.miles * [r.slower, 1, r.faster][pace];
/** Hours from one hex to the next at such a pace. */
export const paceHours = (r: Rules, m: Speed, pace: number) => r.hex * m.hours / milesAt(r, m, pace);
/** The best pace over a terrain, given its own. Over snow that asks for skis or the like: without them it is Normal at most. */
export const bestPace = (own: Best, snow: boolean, skis: boolean): Best => snow && !skis && own === 2 ? 1 : own;
/** The pace over land into a hex whose terrain allows this best one. A road that is fast is travelled as if the pace were set to Fast, whatever it is set to, and takes one step off the terrain: only where that allows no more than Slow is it Normal. */
export const paceOver = (r: Rules, pace: number, best: Best, road: boolean) => { const most = r.terrain && best !== 'half' ? best : 2; return road && r.roads === 'fast' ? Math.min(most + 1, 2) : road && r.roads === 'clear' ? pace : Math.min(pace, most); };
/** Hours over land into such a hex. Terrain that halves the speed does so only off the road, unless a road is no help. */
export const footHours = (r: Rules, m: Speed, pace: number, best: Best, road: boolean) => paceHours(r, m, paceOver(r, pace, best, road)) * (r.terrain && best === 'half' && !(road && r.roads !== 'none') ? 2 : 1);
/** Whether it can be here: on open water, or on land. */
export const canGo = (m: Means, wet: boolean) => m.where === 'air' || m.where === 'both' || m.where === (wet ? 'water' : 'land');
/** Whether the ground counts: terrain, and roads. */
export const overland = (m: Means) => m.where === 'land' || m.where === 'both';
/** Free, which every party can choose beside the means of travel of its rules: SLOW goes straight over anything while the days pass, LEAP is there at once. Each is a mode of its own in a journey, so that the pace of the other means stays as it was. They are no part of the rules: nobody can change them or take them away, and no party goes on by them that did not choose to. */
export const SLOW: Means = { id: 'free:slow', name: 'Free', miles: 24, hours: 8, where: 'air', paces: false, tires: false }, LEAP: Means = { ...SLOW, id: 'free:fast' };
const FREE = [SLOW, LEAP];
export const isFree = (m: Pick<Means, 'id'>) => FREE.some(f => f.id === m.id);
/** Whether the party is anywhere at once by this. Where all travel is free by the rules, it goes as those say. */
export const leaps = (r: Pick<Rules, 'free'>, m: Pick<Means, 'id'>) => !r.free && m.id === LEAP.id;
/** What the party can choose by this id. */
export const choiceOf = (r: Pick<Rules, 'means'>, id: string) => FREE.find(m => m.id === id) ?? r.means.find(m => m.id === id);
/** What its pace is called, or nothing for what has one speed. */
export const paceOf = (m: Means, pace: number) => m.id === SLOW.id ? PACE[0] : m.id === LEAP.id ? PACE[2] : m.paces ? PACE[pace] : '';
/** Of the means of travel the one with this id, or while there is none such, the first that can be here. */
export const meansOf = (r: Pick<Rules, 'means'>, id: string, wet: boolean) => choiceOf(r, id) ?? r.means.find(m => canGo(m, wet)) ?? r.means[0];
/** By what a party goes on that is set down here, and did not travel here: as before where that can be, or else by the first that can. */
export const aboard = (r: Pick<Rules, 'means'>, id: string, wet: boolean) => { const m = meansOf(r, id, wet); return (canGo(m, wet) ? m : r.means.find(m => canGo(m, wet)) ?? m).id; };
/** The hex ahead: open water, molten rock, its best pace, and whether a road leads there. */
export interface Ahead { wet: boolean; molten: boolean; best: Best; road: boolean }
/** Hours into the next hex, at the pace that was chosen, from open water or from land. Infinity: no way there. A single speed is the Normal one. */
export function hoursInto(r: Rules, m: Means, chosen: number, wet: boolean, to: Ahead) {
  if (r.free) return 0; const pace = m.paces ? chosen : 1; if (m.where === 'air') return paceHours(r, m, pace); if (to.molten) return Infinity;
  if (m.where === 'water') return wet || to.wet ? paceHours(r, m, pace) : Infinity; // it lands at the shore
  return !to.wet ? footHours(r, m, pace, to.best, to.road) : m.where === 'both' ? paceHours(r, m, pace) : Infinity;
}
/** What a pace does besides the speed, if the rules tell that at all. */
export const paceEffect = (r: Pick<Rules, 'free' | 'paceEffects' | 'paceTexts'>, pace: number) => !r.free && r.paceEffects && r.paceTexts[GAITS[pace]]?.trim() || '';
/** So many hexes, in miles. */
export const miles = (r: Rules, hexes: number) => +(hexes * r.hex).toFixed(1);

/* ---------- how it is told ---------- */
/** What the GM reads distances in. They are kept in miles all the same, so a journey is as long and takes as long in either. */
export type Unit = 'mi' | 'km';
export const PER = { mi: 1, km: 1.609344 }, UNIT = { mi: 'miles', km: 'km' };
/** Miles as a number of the unit, to so many places. */
export const inUnit = (u: Unit, mi: number, places = 1) => +(mi * PER[u]).toFixed(places);
export const distance = (u: Unit, mi: number) => `${inUnit(u, mi).toLocaleString('en')} ${UNIT[u]}`;
/** A height in feet, to the nearest 50 of them or 10 metres. */
export const height = (u: Unit, ft: number) => u === 'km' ? `${(Math.round(ft * .3048 / 10) * 10).toLocaleString('en')} m` : `${(Math.round(ft / 50) * 50).toLocaleString('en')} ft`;
/** A name inside a sentence, one of it, and more than one: "long rest", "a long rest", "long rests". */
export const mid = (s: string) => /^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1);
export const one = (s: string) => `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`, many = (s: string) => /(s|x|z|ch|sh)$/i.test(s) ? s + 'es' : /[^aeiou]y$/i.test(s) ? s.slice(0, -1) + 'ies' : s + 's';
/** What a kind of check is called for short: a Constitution save is a save. */
export const brief = (s: string) => s.trim().split(/\s+/).pop();

/* ---------- the notes of characters and monsters ---------- */
export const wanted = (r: Pick<Rules, 'creature'>) => r.creature.split(',').map(s => s.trim()).filter(Boolean);
/** What is shown of a creature with these properties. A number is left out of a part that has told one already: the level, when the class has it. */
export function aboutOf(pattern: string, props: Record<string, unknown>) {
  return pattern.split(',').map(part => {
    let told = ''; const said = part.replace(/\{([^}]*)\}/g, (_, k: string) => { const v = props[k.trim()]; if (v == null || v === '' || typeof v === 'number' && /\d/.test(told)) return ''; const text = String(v); told += text; return text; });
    return told || !part.includes('{') ? said.replace(/\s+/g, ' ').trim() : '';
  }).filter(Boolean).join(', ');
}
