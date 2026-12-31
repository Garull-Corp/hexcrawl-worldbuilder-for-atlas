// How a party travels, and what the map says of the rules. The web page goes by the 2024 rules; in Obsidian the GM picks a game system or sets all of this.

/** The most a terrain allows, 0 slow to 2 fast; or any pace, at half the speed. */
export type Best = 0 | 1 | 2 | 'half';
/** A terrain: its best pace, and the lines the hex card shows of it as they are written here. An empty one is not shown. */
export interface Ground { pace: Best; navigation: string; foraging: string; searching: string; encounters: string }
export const LANDS = { plains: 'Grassland', arctic: 'Arctic', desert: 'Desert', 'forest-light': 'Light forest', 'forest-dark': 'Dark forest', 'forest-dead': 'Dead forest', swamp: 'Swamp', mountain: 'Mountain', water: 'Open water', lava: 'Molten rock' } as const;
export type LandKind = keyof typeof LANDS;
export const LINES = { navigation: 'Navigation', foraging: 'Foraging', searching: 'Searching', encounters: 'Encounters at' } as const;
/** The weather that does something to those inside it, by its name in weather.ts. */
export const SKIES = ['Storm', 'Blizzard', 'Sandstorm', 'Rain', 'Snow', 'Blowing dust', 'Fog', 'Firestorm'] as const;
export type Sky = typeof SKIES[number];

export interface Rules {
  /** From one hex to the next, in miles. Whatever the GM reads, every distance is kept in miles. */
  hex: number;
  /** Any charted hex can be reached, over land, water and mountains alike, and no time goes by. Most of the rest then counts for nothing. */
  free: boolean;
  /** Miles in a day of travel at each pace, and in a day and a night by ship. fly: how many times as fast as on foot. */
  slow: number; normal: number; fast: number; ship: number; fly: number;
  /** Mountains, woods and so on slow the party, each as its row in lands says. */
  terrain: boolean;
  /** On a road the party walks as if the pace were set to Fast; or at the pace that is set, whatever the terrain; or a road is no help. */
  roads: 'fast' | 'clear' | 'none';
  /** Hours in a day of travel: after so many the party is worn out. */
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
  /** The properties that make a note a character or a monster, with commas between; none: every note is one. */
  creature: string;
  /** What is shown of one. A property stands in braces, and a part between commas is left out when the note has none of its properties. */
  about: string;
}

const ground = (pace: Best, navigation: number, foraging: number, searching: number, encounters: string): Ground => ({ pace, navigation: `DC ${navigation}`, foraging: `DC ${foraging}`, searching: `DC ${searching}`, encounters: `${encounters} × 10 ft` });
const LIGHT = 'Lightly obscured, Disadvantage on Perception checks', SIGHT = 'Lightly obscured, disadvantage on Perception checks that rely on sight', FOG = 'Heavily obscured: hard to see more than a few steps ahead.', EMBERS = 'Embers set dry things alight.';
/** The 2024 rules. The book has one row for forests, and none for molten rock. */
export const RULES: Rules = {
  hex: 6, free: false, slow: 18, normal: 24, fast: 30, ship: 48, fly: 1, terrain: true, roads: 'fast', day: 8, tired: 'saves', check: 'Constitution save', target: 'DC', dc: 11, step: 1, toll: '1 level of Exhaustion',
  shortName: 'Short rest', short: 1, longName: 'Long rest', long: 8, gap: 16, storms: true, lines: true,
  lands: {
    plains: ground(2, 5, 15, 15, '6d6'), arctic: ground(2, 10, 20, 10, '6d6'), desert: ground(1, 10, 20, 10, '6d6'), 'forest-light': ground(1, 15, 10, 15, '2d8'), 'forest-dark': ground(1, 15, 10, 15, '2d8'), 'forest-dead': ground(1, 15, 10, 15, '2d8'),
    swamp: ground(0, 15, 10, 20, '2d8'), mountain: ground(0, 15, 20, 20, '4d10'), water: ground(1, 10, 15, 15, '6d6'), lava: ground(0, 10, 30, 10, '6d6'),
  },
  effects: true,
  skies: { Storm: `${LIGHT} and on ranged weapon attacks. Open flames go out.`, Blizzard: `${LIGHT} and on ranged weapon attacks.`, Sandstorm: `${LIGHT} and on ranged weapon attacks.`, Rain: `${LIGHT}.`, Snow: `${LIGHT}.`, 'Blowing dust': `${LIGHT}.`, Fog: FOG, Firestorm: `Choking ash: lightly obscured, Disadvantage on Perception checks. ${EMBERS}` },
  creature: 'ac, hp', about: '{species} {class} {level}, CR {cr}, AC {ac}, HP {hp}, Passive Perception {passive_perception}',
};

const all = <K extends string, V>(keys: readonly K[], f: (k: K) => V) => Object.fromEntries(keys.map(k => [k, f(k)])) as Record<K, V>, KINDS = Object.keys(LANDS) as LandKind[];
// 2014: hard terrain halves the speed (Player's Handbook, p. 182), and a road only spares the party that. The book has no numbers for searching, and no encounter distance at sea.
// It sets the foraging DC by how much food there is, not by terrain, so those are the same as for 2024.
const HARD: LandKind[] = ['arctic', 'forest-dark', 'swamp', 'mountain'];
const OLD: Rules = {
  ...RULES, roads: 'clear', lands: all(KINDS, k => ({ ...RULES.lands[k], pace: HARD.includes(k) ? 'half' : 2, searching: '', ...k === 'water' && { encounters: '' } })),
  skies: { Storm: `${SIGHT} or hearing and on ranged weapon attacks. Open flames go out.`, Blizzard: `${SIGHT} or hearing and on ranged weapon attacks.`, Sandstorm: `${SIGHT} or hearing and on ranged weapon attacks.`, Rain: `${SIGHT} or hearing.`, Snow: `${SIGHT}.`, 'Blowing dust': `${SIGHT}.`, Fog: FOG, Firestorm: `Choking ash: lightly obscured, disadvantage on Perception checks that rely on sight. ${EMBERS}` },
};
// No rules text at all. What is switched off here has plain words too, for whoever switches it on.
const PLAIN: Rules = {
  ...RULES, tired: 'rest', check: 'endurance check', target: 'Difficulty', toll: 'a level of fatigue', shortName: 'Break', longName: 'Camp', gap: 0,
  lines: false, lands: all(KINDS, k => ({ pace: RULES.lands[k].pace, navigation: '', foraging: '', searching: '', encounters: '' })), effects: false, skies: all(SKIES, () => ''), creature: '', about: '',
};
export const SYSTEMS = { dnd2024: { name: 'D&D 2024', rules: RULES }, dnd2014: { name: 'D&D 2014', rules: OLD }, generic: { name: 'Generic', rules: PLAIN } } as const;
export type System = keyof typeof SYSTEMS;
/** Which game system these are the rules of. With a single thing changed they are the GM's own. */
export const systemOf = (r: Rules): System | 'custom' => (Object.keys(SYSTEMS) as System[]).find(s => alike(r, SYSTEMS[s].rules)) ?? 'custom';
const alike = (a: unknown, b: unknown): boolean => a && b && typeof a === 'object' && typeof b === 'object' ? Object.keys(b).every(k => alike((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) : a === b;

/** The least and the most that each number may be. */
export const BOUNDS = { hex: [.1, 100], slow: [1, 1000], normal: [1, 1000], fast: [1, 1000], ship: [1, 5000], fly: [.1, 50], day: [1, 24], dc: [1, 30], step: [0, 10], short: [.1, 168], long: [.5, 720], gap: [0, 720] } as const;
const CHOICES: Partial<Record<keyof Rules, readonly string[]>> = { tired: ['saves', 'rest', 'never'], roads: ['fast', 'clear', 'none'] };
export const PACES: readonly Best[] = [2, 1, 0, 'half'];
/** The words that sentences are made with, so none may be missing. LONGEST: so many letters, and so many for any other text. */
export const WORDS = ['check', 'target', 'toll', 'shortName', 'longName'] as const, LONGEST = { word: 60, text: 400 };
export const rightWord = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && v.length <= LONGEST.word;
const rightText = (v: unknown): v is string => typeof v === 'string' && v.length <= LONGEST.text;
const part = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;

/** The rules as they were saved, with whatever is missing or makes no sense as it is in the 2024 book. */
export function rulesOf(saved: unknown): Rules {
  const from = { ...part(saved) }, out = structuredClone(RULES) as unknown as Record<string, unknown>, { lands, skies } = out as unknown as Rules;
  if (typeof from.roads === 'boolean') from.roads = from.roads ? 'fast' : 'none'; if (from.daily === false) from.gap ??= 0; // saved before there were game systems
  for (const k in RULES) {
    const v = from[k]; if (typeof v !== typeof out[k] || typeof v === 'object') continue; const b = BOUNDS[k as keyof typeof BOUNDS], some = CHOICES[k as keyof Rules];
    if (b ? (v as number) >= b[0] && (v as number) <= b[1] : some ? some.includes(v as string) : (WORDS as readonly string[]).includes(k) ? rightWord(v) : typeof v === 'boolean' || rightText(v)) out[k] = v;
  }
  for (const k in lands) { const was = part(part(from.lands)[k]); if (PACES.includes(was.pace as Best)) lands[k as LandKind].pace = was.pace as Best; for (const l in LINES) if (rightText(was[l])) lands[k as LandKind][l as keyof typeof LINES] = was[l]; }
  for (const k in skies) { const was = part(from.skies)[k]; if (rightText(was)) skies[k as Sky] = was; }
  return out as unknown as Rules;
}

/* ---------- how long it takes ---------- */
/** Hours from one hex to the next: on foot at a pace from 0, slow, to 2, fast; and by ship. */
export const paceHours = (r: Rules, pace: number) => r.hex * r.day / [r.slow, r.normal, r.fast][pace], shipHours = (r: Rules) => r.hex * 24 / r.ship;
/** The best pace over a terrain, given its own. Over snow that asks for skis or the like: without them it is Normal at most. */
export const bestPace = (own: Best, snow: boolean, skis: boolean): Best => snow && !skis && own === 2 ? 1 : own;
/** The pace on foot into a hex whose terrain allows this best one. A road that is fast is walked as if the pace were set to Fast, whatever it is set to, and takes one step off the terrain: only where that allows no more than Slow is it Normal. */
export const paceOver = (r: Rules, pace: number, best: Best, road: boolean) => { const most = r.terrain && best !== 'half' ? best : 2; return road && r.roads === 'fast' ? Math.min(most + 1, 2) : road && r.roads === 'clear' ? pace : Math.min(pace, most); };
/** Hours on foot into such a hex. Terrain that halves the speed does so only off the road, unless a road is no help. */
export const footHours = (r: Rules, pace: number, best: Best, road: boolean) => paceHours(r, paceOver(r, pace, best, road)) * (r.terrain && best === 'half' && !(road && r.roads !== 'none') ? 2 : 1);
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
    let told = ''; const said = part.replace(/\{([^}]*)\}/g, (_, k: string) => { const v = props[k.trim()]; if (v == null || v === '' || typeof v === 'number' && /\d/.test(told)) return ''; told += v; return String(v); });
    return told || !part.includes('{') ? said.replace(/\s+/g, ' ').trim() : '';
  }).filter(Boolean).join(', ');
}
