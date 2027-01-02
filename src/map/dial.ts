// The sky over the party as a dial: the sun and the moon at opposite ends of one wheel, which turns half round for a day and half for a night,
// the number of the day or its date, and the weather when the party stands in it. With a calendar the moon is the first of its moons, in its phase. It shows no hours: players see only roughly how late it is.
import { fill } from './markup';
import { litPath, phaseOf, dateOf } from '../party/calendar';
import type { Calendar } from '../party/calendar';
import { clock, spanAt, type Hours } from './clock';
import { between as blend, styled, toneOf } from './tone';
import type { Tone } from './tone';
import type { Weathers } from './weather';

/** What the dial takes from the light on the land, so that the two always agree. */
export interface Sky { sun: Tone; back: Tone; night: number }
export type Shown = Weathers | 'Clear';

const CX = 100, CY = 86, RX = 77, RY = 60; // the wheel's middle lies on the horizon
const at = (turn: number) => [CX - Math.cos(turn * Math.PI) * RX, CY - Math.sin(turn * Math.PI) * RY].map(v => +v.toFixed(2)); // 0 on the left of the horizon, .5 on top, 1 on the right
const STARS = [[38, 50, 1], [55, 30, 1.3], [70, 52, .8], [62, 66, .9], [82, 16, 1], [112, 12, .8], [134, 26, 1.3], [150, 44, .9], [164, 58, 1.1]];
const RAYS = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); return `M${(c * 11.5).toFixed(1)} ${(s * 11.5).toFixed(1)}L${(c * 15).toFixed(1)} ${(s * 15).toFixed(1)}`; }).join('');
const SUN = ['#f6c945', '#ee7f3c'], DARK = '#36110d', PALE = '#f7f4eb';

// By day and by night: the sky above and at the horizon, the far and the near hills, the number of the day, and how much of the sun or moon comes through.
// Under a clear sky, or one with a few clouds, the sky's own colours come from the light on the land instead.
type Look = [string, string, string, string, string, number];
const FAIR: [Look, Look] = [['#8c98aa', '#e4c8af', '#8b9384', '#56633f', DARK, 1], ['#27324a', '#4f5d7a', '#2c3852', '#18202f', PALE, 1]];
const LOOKS: Record<Shown, [Look, Look]> = {
  Clear: FAIR, Clouds: FAIR,
  Rain: [['#6f7d8c', '#a9b3b8', '#7c8883', '#4f5d45', PALE, .55], ['#1f2838', '#3d4a60', '#263145', '#141b28', PALE, .5]],
  Snow: [['#8595a6', '#c2cdd6', '#aab7c2', '#eef2f4', DARK, .7], ['#26324a', '#53637f', '#5c6c86', '#a9b7c9', PALE, .7]],
  'Blowing dust': [['#b0946a', '#e6d0a4', '#b99b6b', '#8f7443', DARK, .8], ['#3a3026', '#6b5840', '#4b3d2b', '#2c2318', PALE, .7]],
  Storm: [['#39414f', '#737d89', '#4e5a5c', '#343f33', PALE, 0], ['#131926', '#2f394c', '#1c2535', '#0e131d', PALE, 0]],
  Blizzard: [['#5b6a78', '#98a7b4', '#8b9aa7', '#e6ebee', PALE, .25], ['#202a3c', '#47566e', '#54637b', '#93a2b6', PALE, .25]],
  Sandstorm: [['#7d5429', '#c8975a', '#8f6433', '#5f4020', PALE, .3], ['#2a1c10', '#5d4123', '#3d2a16', '#20150b', PALE, .25]],
  Fog: [['#9aa1a1', '#c9cbc6', '#aab0a9', '#8a9386', DARK, .45], ['#333c4a', '#5a6472', '#4a5462', '#343d4a', PALE, .45]],
  'Deep freeze': [['#a9cbe0', '#e6f3f8', '#bcd3df', '#f3f9fb', DARK, .9], ['#16263f', '#3f6285', '#4d6a88', '#a7c4d8', PALE, 1]],
  Firestorm: [['#33120f', '#c14a1d', '#4a1a12', '#22100c', PALE, 0], ['#1c0908', '#8c2f12', '#33110c', '#150807', PALE, 0]],
};

/* ---------- the weather, drawn on a sky of 200 by 98 ---------- */
const CLOUD = 'M-20 6Q-26 -3 -14 -4Q-12 -14 -2 -11Q6 -18 13 -8Q25 -8 22 2Q22 6 18 6Z', PUFF = 'M-34 16Q-46 4 -30 -4Q-32 -20 -14 -18Q-4 -30 10 -20Q28 -24 30 -8Q46 -2 34 16Z';
const puff = (x: number, y: number, size: number, ink: string, shape = PUFF) => `<path d="${shape}" transform="translate(${x} ${y}) scale(${size})" fill="${ink}"/>`, cloud = (x: number, y: number, size: number, ink: string) => puff(x, y, size, ink, CLOUD);
const lines = (d: string, ink: string, width: number) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${width}" stroke-linecap="round"/>`;
/** Spots strewn evenly from left to right, always the same ones, with room left in the middle for the number. */
function strewn(count: number, seed: number, draw: (x: number, y: number, chance: () => number) => string) {
  let s = seed, out = '', n = 0; const chance = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < count * 4 && n < count; i++) { const x = 4 + 192 * (n + chance()) / count, y = 8 + 84 * chance(); if (x > 74 && x < 126 && y > 22 && y < 76) continue; out += draw(+x.toFixed(1), +y.toFixed(1), chance); n++; }
  return out;
}
/** What hangs behind the hills, and what falls or drifts before them. On a small dial there is less of it, drawn larger. */
function art(kind: Shown, night: boolean, small: boolean): [string, string] {
  const by = (day: string, dark: string) => night ? dark : day, few = small ? .6 : 1, big = small ? 1.35 : 1;
  const dots = (n: number, seed: number, least: number, more: number, ink: string) => `<g fill="${ink}">${strewn(Math.round(n * few), seed, (x, y, c) => `<circle cx="${x}" cy="${y}" r="${((least + more * c()) * big).toFixed(2)}"/>`)}</g>`;
  const rain = (n: number, l: number) => lines(strewn(Math.round(n * few), 77, (x, y) => `M${x} ${y + 6}l${(-l * .35).toFixed(1)} ${l}`), by('#e3ebf2', '#9fb2cc'), 1.3 * big);
  const wind = (ink: string, width: number, d: string) => lines(d, ink, width * big);
  switch (kind) {
    case 'Clouds': return [cloud(58, 64, .8, by('#d9d8d2', '#4a5872')) + cloud(150, 34, 1.05, by('#f3efe4', '#5f6d88')) + cloud(172, 52, .75, by('#d9d8d2', '#4a5872')), ''];
    case 'Rain': return [(night ? cloud(28, 48, .9, '#3a465a') : cloud(44, 34, 1.15, '#8f9aa5')) + cloud(152, 30, 1.25, by('#8794a0', '#354155')), rain(26, 8)];
    case 'Snow': return [(night ? cloud(28, 48, .9, '#6d7c96') : cloud(42, 36, 1.05, '#dfe5ea')) + cloud(154, 32, 1.15, by('#d5dde4', '#627089')), dots(26, 31, 1, .9, '#fff')];
    case 'Storm': return [puff(38, 40, .95, by('#4a5460', '#222b3b')) + puff(98, 14, .95, by('#5b6673', '#2b3547')) + puff(160, 34, 1.05, by('#4a5460', '#222b3b')),
      rain(40, 10) + `<path d="M153 44L142 62h7l-6 18 17-23h-8l7-13z" fill="#f5bf44" stroke="${DARK}" stroke-width="1.4" stroke-linejoin="round"/>`];
    case 'Blizzard': return [puff(38, 36, .9, by('#7d8c9a', '#38465c')) + puff(160, 32, 1, by('#748391', '#334055')), dots(46, 53, 1, .9, '#fff') + wind('#fff', 1.5, 'M10 52Q32 44 50 52T70 50M128 60Q150 52 168 60T196 57M14 74Q40 66 66 74M132 40Q152 33 176 40')];
    case 'Blowing dust': return ['', wind(by('#8a6a38', '#b0905c'), 1.6, 'M14 60Q34 52 52 60T72 58M128 44Q148 36 166 44T186 42M20 80Q50 72 80 80T132 78M136 68Q156 61 180 68') + dots(16, 19, .7, .5, by('#8a6a38', '#c9a974'))];
    case 'Sandstorm': return ['', `<path d="M0 98V62Q8 46 22 56 30 40 46 52 58 46 66 62 74 70 70 80 96 88 126 80 124 66 134 58 142 42 158 50 172 38 182 52 196 48 200 62V98z" fill="${by('#a8743a', '#4a3219')}" opacity=".92"/>`
      + wind(by('#e9c48a', '#a07a48'), 1.8, 'M8 72Q28 62 46 70 58 76 50 80 42 82 42 76M136 70Q156 60 174 68 188 74 180 80 171 82 172 75M20 90Q60 82 100 90T184 88M14 40Q32 32 54 38M142 34Q160 28 178 36')];
    case 'Fog': return ['', `<g fill="${by('#eceae3', '#8b95a3')}">${[[-14, 70, 190, 14, .55], [24, 58, 190, 10, .4], [-6, 82, 214, 14, .7], [8, 44, 62, 8, .45], [134, 36, 70, 8, .45]].map(([x, y, w, h, o]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" opacity="${o}"/>`).join('')}</g>`];
    case 'Deep freeze': { const star = (x: number, y: number, r: number) => [0, 1, 2].map(i => { const a = i * Math.PI / 3, c = +(Math.cos(a) * r).toFixed(1), s = +(Math.sin(a) * r).toFixed(1); return `M${x - c} ${y - s}L${x + c} ${y + s}`; }).join('');
      return ['', lines(star(34, 34, 9) + star(164, 42, 11) + star(56, 62, 6) + star(140, 20, 6), '#fff', 1.6 * big) + dots(18, 23, .7, .7, '#fff')]; }
    case 'Firestorm': return [puff(38, 38, .95, '#1f0c0a') + puff(98, 12, .95, '#2c100c') + puff(160, 34, 1.05, '#1f0c0a'),
      '<path d="M0 98V84Q8 86 10 74 20 80 20 88 30 84 32 70 44 78 42 90 60 92 64 80 74 86 74 92H128Q128 82 138 76 140 86 150 88 154 78 164 68 170 80 168 88 180 86 184 74 192 82 200 82V98z" fill="#ff7a1a"/><path d="M0 98V92Q12 92 14 86 22 92 34 84 42 94 64 90 72 96 100 96 128 96 138 88 148 94 164 82 172 94 186 86 192 92 200 90V98z" fill="#ffc24a"/>' + dots(24, 91, .8, .8, '#ffa53a')];
  }
  return ['', ''];
}

/** The crescent the moon is without a calendar. */
const CRESCENT = 'M3.500-9.500A10 10 0 1 0 9.500 3.500 8 8 0 0 1 3.500-9.500z', MOONLIGHT = '#f7f0d2';
/** Puts the dial in its element, and returns what sets it to a time and what puts it under a weather. dates: the calendar as it is now, where one is used. */
export function skyDial(el: HTMLElement, hours: Hours, dates: () => Calendar | undefined = () => undefined) {
  fill(el, `<svg viewBox="0 0 200 98" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="dialsky" x1="0" y1="0" x2="0" y2="1"><stop offset=".1"/><stop offset=".9"/></linearGradient></defs>
    <path fill="url(#dialsky)" d="M0 0h200v98H0z"/>
    <g class="stars" fill="${PALE}">${STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    <g class="orbs" stroke="${DARK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g class="sun"><path d="${RAYS}" stroke-width="2"/><circle r="8.5"/></g>
    <g class="moon"><circle r="10" fill="#3b4760"/><path d="${CRESCENT}" fill="${MOONLIGHT}"/></g></g>
    <g class="wx"></g>
    <path class="far" d="M0 79l13-9 11 7 14-11 15 13 12-6 17 9 20-3 17 4 14-10 12 6 16-13 14 12 11-7 14 9v19H0z"/>
    <path class="near" d="M0 85q22-9 46-1t52 4 50-4 52 0v14H0z"/><g class="wx"></g></svg><b></b><small></small>`);
  const $ = (q: string) => el.querySelector<SVGElement>(q), [top, low] = el.querySelectorAll('stop'), number = el.querySelector('b'), month = el.querySelector('small'), shade = el.querySelector<SVGElement>('.moon circle'), lit = el.querySelector('.moon path'), [behind, before] = el.querySelectorAll<SVGElement>('.wx');
  const sun = $('.sun'), moon = $('.moon'), orbs = $('.orbs'), stars = $('.stars'), far = $('.far'), near = $('.near');
  const between = (a: string, b: string, k: number) => styled(blend(toneOf(a), toneOf(b), k)); let kind: Shown = 'Clear', drawn = '', night = 0, last: [number, Sky] = null;
  const dim = () => el.querySelectorAll<SVGElement>('.wx>g').forEach((g, i) => g.style.opacity = String(i % 2 ? night : 1 - night)); // the day's drawing gives way to the night's

  const time = (t: number, sky: Sky) => {
    last = [t, sky]; const s = spanAt(t, hours), turn = s.gone + +s.night, high = Math.max(0, Math.sin(turn * Math.PI)), [day, dark] = LOOKS[kind], fair = day === FAIR[0]; night = sky.night;
    sun.setAttribute('transform', `translate(${at(turn)})`); moon.setAttribute('transform', `translate(${at(turn + 1)})`);
    top.style.stopColor = fair ? styled(sky.back) : between(day[0], dark[0], night); low.style.stopColor = fair ? styled(blend(sky.back, sky.sun, .7 - .52 * night)) : between(day[1], dark[1], night);
    far.style.fill = between(day[2], dark[2], night); near.style.fill = between(day[3], dark[3], night);
    const dusky = fair && sky.back.r * .3 + sky.back.g * .59 + sky.back.b * .11 < .22; number.style.color = dusky ? PALE : (night > .5 ? dark : day)[4];
    sun.style.fill = between(SUN[0], SUN[1], (1 - high) ** 3); orbs.style.opacity = String(day[5] + (dark[5] - day[5]) * night); stars.style.opacity = String(fair ? night : 0); dim();
    month.style.color = number.style.color; const d = clock(t).day, c = dates(), on = c && dateOf(c, d), n = String(on ? on.day : d), name = on ? c.months[on.month].name : ''; if (number.textContent !== n) number.textContent = n; if (month.textContent !== name) month.textContent = name; el.classList.toggle('dated', !!on);
    const m = c?.moons[0], is = m ? litPath(phaseOf(m, d), 10) : CRESCENT; shade.style.display = m ? '' : 'none'; if (lit.getAttribute('d') !== is) lit.setAttribute('d', is); lit.setAttribute('fill', m?.color ?? MOONLIGHT);
  };
  const weather = (now: Shown, small: boolean) => {
    const is = now + small; if (is === drawn) return; drawn = is; kind = now;
    const day = art(kind, false, small), dark = art(kind, true, small); [behind, before].forEach((g, i) => fill(g, day[i] || dark[i] ? `<g>${day[i]}</g><g>${dark[i]}</g>` : '')); if (last) time(...last);
  };
  return { time, weather };
}
