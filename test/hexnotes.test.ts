// Notes on hexes: what of them is the players', and what must never be.
import { expect, it } from 'vitest';
import { POINTY, key } from '../src/generator/hex';
import { SIGNS, markAt, halves, shownAs, shownOn, signOf } from '../src/party/hexnotes';
import type { HexNote } from '../src/party/hexnotes';

const cut = (...lines: string[]) => halves(lines.join('\n'));

it('a note without a callout is the GM\'s, all of it', () => { expect(cut('---', 'hex: "0412"', 'secret: yes', '---', '# Stones', 'A lich.')).toEqual({ players: '', gm: '# Stones\nA lich.' }); });
it('the callout is the players\', what stands around it is not', () => {
  expect(cut('Before.', '', '> [!players] Read aloud', '> Smoke rises.', '>', '> - a ring', '', 'A lich.')).toEqual({ players: 'Smoke rises.\n\n- a ring', gm: 'Before.\n\n\n\nA lich.' });
});
it.each(['> [!player]', '>[!PLAYERS]-', '> [!players]+ Title', '> [!players|wide]'])('it may be written %s', head => { expect(cut(head, '> Smoke.', '', 'Lich.')).toEqual({ players: 'Smoke.', gm: 'Lich.' }); });
it('several of them are taken together', () => { expect(cut('> [!players]', '> One.', '', 'Lich.', '', '> [!players]', '> Two.').players).toBe('One.\n\nTwo.'); });
it.each([
  ['a line that lost its mark', ['> [!players]', '> Smoke.', 'SECRET']],
  ['another callout', ['> [!gm-note]', '> SECRET']],
  ['one that only sounds like it', ['> [!players-secret]', '> SECRET']],
  ['a GM callout inside', ['> [!players]', '> Smoke.', '> > [!gm]', '> > SECRET', '> Fire.']],
  ['a GM callout inside, a level further down', ['> [!players]', '> > [!gm-note] SECRET', '> > > SECRET']],
  ['a comment inside', ['> [!players]', '> Smoke. %%SECRET%% Fire.']],
  ['a comment of several lines', ['> [!players]', '> Smoke. %%SECRET', '> SECRET%%']],
  ['a comment that never ends', ['> [!players]', '> Smoke. %% SECRET', '> SECRET']],
  ['a comment of HTML', ['> [!players]', '> Smoke. <!-- SECRET', '> SECRET -->']],
  ['a callout in a comment', ['%%', '> [!players]', '> SECRET', '%%']],
  ['a callout shown as code', ['```', '> [!players]', '> SECRET', '```']],
  ['one inside another quote', ['> SECRET', '> [!players]', '> SECRET']],
  ['the properties', ['---', 'secret: SECRET', '---', '> [!players]', '> Smoke.']],
  ['a note with the line ends of Windows', ['> [!players]\r', '> Smoke.\r', 'SECRET\r']],
])('the players never get %s', (_, lines) => { expect(cut(...lines).players).not.toMatch(/SECRET|gm/i); });
it('what a GM callout hid from them, the GM reads', () => { const h = cut('> [!players]', '> Smoke.', '> > [!gm]', '> > Lich.', '> Fire.'); expect(h.gm).toBe('> [!gm]\n> Lich.'); expect(h.players).toBe('Smoke.\nFire.'); });
it('an empty note, and one that is all callout', () => { expect(cut('')).toEqual({ players: '', gm: '' }); expect(cut('> [!players]')).toEqual({ players: '', gm: '' }); expect(cut('---', '---', 'Lich.').gm).toBe('Lich.'); });

it('a marker is a plain one unless the note says otherwise', () => { expect([undefined, null, 'ruins', ' Ruins ', 'dragon', 'toString', 'none', false].map(signOf)).toEqual(['note', 'note', 'ruins', 'ruins', 'note', 'note', null, null]); expect(Object.keys(SIGNS)).toHaveLength(12); });

const note = (at: [number, number], more: Partial<HexNote> = {}): HexNote => ({ id: 'x.md', name: 'SECRET', at, sign: 'ruins', shown: true, ...more }), seen = new Set([key(4, 12), key(5, 12)]);
it('players see a marker only when it is shown and its hex explored, and never a name', () => {
  const list = shownOn([note([4, 12]), note([4, 12], { shown: false }), note([4, 12], { sign: null }), note([4, 12], { shown: 'yes' as any }), note([9, 9]), note([4, 12], { sign: 'camp' })], seen);
  expect(list).toEqual([{ at: [4, 12], sign: 'ruins', i: 0 }, { at: [4, 12], sign: 'camp', i: 1 }]); expect(JSON.stringify(list) + shownAs(POINTY, list)).not.toContain('SECRET');
});
it('their picture changes with what they see, and with nothing else', () => {
  const as = (...n: HexNote[]) => shownAs(POINTY, shownOn(n, seen)), one = as(note([4, 12])); expect(as()).toBe(''); expect(as(note([4, 12], { shown: false }), note([9, 9]))).toBe('');
  expect(as(note([4, 12], { name: 'Other' }), note([5, 12], { shown: false }))).toBe(one); expect(new Set([one, as(note([5, 12])), as(note([4, 12], { sign: 'cave' })), as(note([4, 12]), note([5, 12]))]).size).toBe(4);
});
it('markers stay in their hex, whichever way it stands', () => { for (let i = 0; i < 8; i++) { const [x, z] = markAt(i); expect(Math.abs(x)).toBeLessThan(43); expect(Math.abs(z) + Math.abs(x) / Math.sqrt(3)).toBeLessThan(50); expect(Math.abs(z)).toBeLessThan(43); expect(Math.abs(x) + Math.abs(z) / Math.sqrt(3)).toBeLessThan(50); } });
