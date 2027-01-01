// A journey from hex to hex by the rules: how long each hex takes, the quickest way, what is told of it before the party sets out, and the journey itself with all that can stop it.
// The 3D map and the flat one both travel by this, so that they always agree. No DOM and no three.js.
import { key } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import type { Hex, Spot } from '../generator/types';
import { kindOf } from '../generator/world';
import { metOnWay } from '../party/encounters';
import type { Checks, Onward } from '../party/encounters';
import { meetStorm } from '../party/journey';
import type { State } from '../party/journey';
import { savesLine } from '../party/log';
import type { Recorder } from '../party/log';
import type { Tally } from '../party/sheets';
import { camped, clock, owed, sailed, saveDC, spell, walk, worn } from './clock';
import type { Walk } from './clock';
import { esc } from './markup';
import { bestPace, brief as short, canGo, hoursInto, many, meansOf, mid, one, overland } from './rules';
import type { Best, LandKind, Means, Rules } from './rules';
import { feltAt, harsh, nameOf, speedIn } from './weather';
import type { Front } from './weather';

/** The land a journey leads over, and the party on it. S: the journey itself, which is changed as the party goes. hex: nothing where the map has none. pairs: the steps that go by road (pairsOf). icy: whether there is ice in a hex that bears the party, now or at some hour. fronts: the weather as it lies now, none while it is switched off. log: writes down what the party does. toll: notes what of it concerns the characters' sheets. */
export interface Country { S: State; rules: Rules; L: Lattice; hex: (k: string) => Hex | undefined; pairs: ReadonlySet<string>; icy: (q: number, r: number, t?: number) => boolean; fronts: () => Front[]; log?: Recorder; toll?: Tally }
/** What the map does while the party is on its way. gone: the map is closed, and nothing more is to happen. */
export interface Guide {
  gone(): boolean;
  /** When something can be met, if at all. */
  checks(): Checks | null;
  /** The party goes into the next hex, the i-th of its way: it takes h hours, and then is so far into its day. */
  leg?(i: number, to: Walk, h: number): Promise<void> | null | undefined;
  /** It stands in that hex. */
  entered(): void;
  /** It makes camp. on: what there is still to do if something breaks that off, given the hours that are left. Gives whether something did. */
  camp(goal: Walk, on: (left: number) => Onward | null): Promise<boolean>;
  meet(on: Onward | null): Promise<void>;
  /** So many saves are due before it goes on: whether everybody has rolled, it rests instead, or stays where it is. */
  saves(n: number): Promise<'on' | 'rest' | ''>;
}
/** halted: why it stopped before its goal, or nothing. Markup, as all that is told here. delay: the hours that weather cost it. */
export interface End { halted: string; delay: number }
/** What is told of a way before the party takes it. far: more than it can do today without a save or a rest. soon: in a few words, when it arrives. more: the same at length. */
export interface Trip { hexes: number; hours: number; far: boolean; soon: string; more: string }

const PACE = ['Slow', 'Normal', 'Fast'];
export const MET = 'The party has met something, and has stopped.';
/** The steps from hex to hex that go by road, both ways round, as 'q,r|q,r'. */
export function pairsOf(paths: Iterable<Spot[]>, into = new Set<string>()) { for (const p of paths) for (let i = 1; i < p.length; i++) { const a = key(...p[i - 1]), b = key(...p[i]); into.add(a + '|' + b); into.add(b + '|' + a); } return into; }
/** What a worn out party is asked for: n saves. */
export const savesTold = (S: Pick<State, 'pushed'>, n: number, r: Rules) => `<p>Nobody can go any farther until each player rolls ${n > 1 ? `${n} ${esc(many(r.check))}` : esc(one(r.check))}.</p><div><b>${esc(r.target)} ${saveDC(S, r)}${n > 1 && r.step ? `${n > 2 ? '–' : ', '}${saveDC({ pushed: S.pushed + n - 1 }, r)}` : ''}</b><span>One ${esc(short(r.check))} for each hour past a day of travel. Each failure gives that character ${esc(r.toll)}${r.step ? `, and the ${esc(mid(r.target))} goes up by ${r.step} with every ${esc(short(r.check))}` : ''}.</span></div>`;
/** What the weather did cost, where that is worth a word. */
export const lateTold = (delay: number) => delay * 60 >= 1 ? `The weather cost the party ${spell(delay)}.` : '';

export function travels({ S, rules, L, hex, pairs, icy, fronts, log, toll }: Country) {
  const LONG = mid(rules.longName), at = (q: number, r: number) => hex(key(q, r));
  /** Open water, which a party on foot cannot enter. Ice is as good as land. */
  const wet = (q: number, r: number, t = S.t) => at(q, r).t === 'water' && !icy(q, r, t), groundIn = (h: Hex): LandKind => icy(h.q, h.r) ? 'arctic' : kindOf(h);
  // Open ground in the snow is arctic: quick to cross only for a party with skis or the like, and there is little to eat.
  const bestOn = (k: LandKind, skis = S.skis): Best => bestPace(rules.lands[k].pace, k === 'arctic', !!skis);
  /** What the party travels by. */
  let by: Means | null = null; const means = () => by?.id === S.mode ? by : by = meansOf(rules, S.mode, wet(S.q, S.r) && !S.ice), ways = (at: boolean) => rules.means.filter(m => canGo(m, at)).map(m => esc(m.name)).join(', ');
  const byRoad = (a: Spot, b: Spot) => !rules.free && overland(means()) && pairs.has(key(...a) + '|' + key(...b));
  /** Hours into the next hex, were there no weather. */
  const fairHours = (a: Spot, b: Spot): number => { const h = at(...b); return hoursInto(rules, means(), S.pace, wet(...a), { wet: wet(...b), molten: !!h.molten, best: bestOn(groundIn(h)), road: byRoad(a, b) }); };
  const felt = (at: Spot) => feltAt(L, fronts(), ...L.hexCentre(...at));
  /** How fast the party gets into a hex in the weather that lies over it now, as a share of what it would be without. */
  const speedInto = (b: Spot) => { if (!rules.weatherSlows || rules.free) return 1; const f = felt(b); return f ? speedIn(f.front, rules) : 1; };
  const legHours = (a: Spot, b: Spot) => fairHours(a, b) / speedInto(b);
  /** The storm the party is in. */
  const harshHere = () => { const f = felt([S.q, S.r]); return f && harsh(f.front) ? f.front : null; };
  /** The weather over the party, in a word. */
  const skyHere = () => { const f = felt([S.q, S.r]); return f ? nameOf(f.front) : 'Clear'; };
  /** What keeps the party from the next hex of its way, though it was open when it set out: ice comes and goes. Ice must still hold when it gets there. */
  const barred = (a: Spot, b: Spot) => { if (rules.free || means().where === 'air') return ''; const h = legHours(a, b); return h === Infinity ? icy(...b) ? 'The water ahead has frozen over, and the party has stopped.' : 'The ice ahead has broken up, and the party has stopped.' : means().where === 'land' && icy(...b) && wet(...b, S.t + h) ? 'The ice ahead is cracking, and the party has stopped.' : ''; };
  const tiring = () => means().where !== 'water' && !rules.free && rules.tired !== 'never'; // a ship carries the party

  // The quickest way. Of two that take as long, the one with fewer hexes and more road. Weather does not count: it may have moved on by the time the party would be there.
  function findRoute(to: Spot): Spot[] | null {
    const from: Spot = [S.q, S.r], goal = key(...to), cost = new Map([[key(...from), 0]]), prev = new Map<string, Spot>(), open: [number, Spot][] = [[0, from]];
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
      const [c, h] = open.splice(m, 1)[0], k = key(...h); if (k === goal) break; if (c > cost.get(k)) continue;
      if (!rules.free && means().where === 'water' && c > 0 && !wet(...h)) continue; // a ship cannot cross land
      for (const n of L.neighbours(...h)) { if (!at(...n)) continue; const d = c + fairHours(h, n) + (byRoad(h, n) ? 1e-4 : 2e-4), j = key(...n); if (d < (cost.get(j) ?? Infinity)) { cost.set(j, d); prev.set(j, h); open.push([d, n]); } }
    }
    if (!cost.has(goal)) return null;
    const path = [to]; while (key(...path[0]) !== key(...from)) path.unshift(prev.get(key(...path[0])));
    return path.length > 1 ? path : null;
  }
  /** Why there is no way to this hex. */
  function noWay(to: Spot) {
    const h = at(...to), { where } = means();
    return where === 'water' && icy(S.q, S.r) ? 'The ice holds the ship fast. The party can go on foot, or wait for the thaw.' : where === 'water' ? 'No way there by water. The party can sail water hexes and land at the shore.' : h.molten ? 'Molten rock. Only those who fly can cross it.' : h.t === 'water' && !icy(...to) && !canGo(means(), true) ? `Open water.${(by => by && ` It can be crossed by other means of travel: ${by}.`)(ways(true))}` : where === 'both' ? 'No way there.' : 'No way there over land.';
  }
  function tripOf(route: Spot[]): Trip {
    const legs = route.slice(1).map((b, i) => legHours(route[i], b)), hours = legs.reduce((a, b) => a + b), wait = hours - route.slice(1).reduce((n, b, i) => n + fairHours(route[i], b), 0), on = walk(S, legs, false, rules), dawn = () => clock(walk(S, legs, true, rules).t).day, day = clock(S.t + hours).day;
    const far = tiring() && (rules.tired === 'rest' ? worn(walk(S, legs.slice(0, -1), false, rules), rules) : on.pushed > S.pushed);
    return { hexes: legs.length, hours, far, soon: rules.free ? 'No time goes by' : far ? 'Too far for one day' : `Arrive on day ${day}`, more: `${rules.free ? ' No time goes by.' : far ? `${rules.tired === 'rest' ? `<br>Too far without ${esc(one(LONG))}.` : `<br>Straight on: day ${clock(on.t).day}, with ${esc(many(rules.check))} up to ${esc(rules.target)} ${saveDC({ pushed: on.pushed - 1 }, rules)}.`}<br>With ${esc(many(LONG))}: day ${dawn()}.` : ` Arrive on day ${day}.`}${wait * 60 >= 1 ? `<br>${spell(wait)} of it is due to the weather${legs.length > 1 ? ' as it lies now, which can change on the way' : ''}.` : ''}` };
  }

  /** Takes the party along a way. rests: it makes camp whenever it is worn out. Nothing comes back when the map was closed meanwhile. */
  async function journey(path: Spot[], rests: boolean, guide: Guide): Promise<End | null> {
    { const f = harshHere(); if (f) meetStorm(S, f.kin); } const on: Onward = { to: path.at(-1), rests }; let halted = '', delay = 0;
    for (let i = 1; i < path.length; i++) {
      const shut = barred(path[i - 1], path[i]); if (shut) { halted = shut; break; }
      const due = tiring() ? owed(S, legHours(path[i - 1], path[i]), rules) : 0;
      if (tiring() && worn(S, rules)) {
        if (rests) {
          if (means().where === 'land' && icy(S.q, S.r) && !icy(S.q, S.r, camped(S, rules).t)) { halted = `The ice here will not last ${esc(one(LONG))}, and the party has stopped.`; break; }
          const met = await guide.camp(camped(S, rules), () => on); if (guide.gone()) return null; if (met) { halted = MET; break; }
        } else if (rules.tired === 'rest') { halted = `The party is worn out, and goes no farther without ${esc(one(LONG))}.`; break; }
        else if (due) {
          const said = await guide.saves(due); if (guide.gone()) return null;
          if (said !== 'on') { if (said && await guide.camp(camped(S, rules), left => left > .01 ? { long: true } : null)) halted = MET; if (guide.gone()) return null; break; }
          toll?.saved(due, S.pushed); log?.saves(savesLine(due, rules.check, rules.target, saveDC(S, rules), saveDC({ pushed: S.pushed + due - 1 }, rules)));
        }
      }
      const late = barred(path[i - 1], path[i]); if (late) { halted = late; break; }
      const h = legHours(path[i - 1], path[i]), fair = fairHours(path[i - 1], path[i]), set = S.t, st = tiring() ? walk(S, [h], false, rules) : sailed(S, h, means().where === 'water' && S.crew !== false, rules); // where nobody tires, those on land count as a crew at work
      const { name, paces } = means(); await guide.leg?.(i, st, h);
      delay += h - fair; toll?.spent(S, st); Object.assign(S, st, { q: path[i][0], r: path[i][1] }); S.ice = icy(S.q, S.r) || undefined; S.miles = +(S.miles + rules.hex).toFixed(2); guide.entered(); log?.go(path[i - 1], path[i], set, S.t, name, paces && !rules.free ? PACE[S.pace] : undefined, rules.hex);
      const now = harshHere(), left = i < path.length - 1, storm = now && meetStorm(S, now.kin) && rules.storms && !rules.free && left ? `A ${nameOf(now).toLowerCase()} has reached the party, and it has stopped.` : '', checks = guide.checks();
      if (checks && metOnWay(checks, set, S.t)) { await guide.meet(left ? on : null); if (guide.gone()) return null; halted = storm ? `${storm} ${MET}` : MET; break; } if (storm) { halted = storm; break; }
    }
    return { halted, delay };
  }
  return { LONG, wet, groundIn, bestOn, means, byRoad, harshHere, skyHere, tiring, findRoute, noWay, tripOf, journey };
}
