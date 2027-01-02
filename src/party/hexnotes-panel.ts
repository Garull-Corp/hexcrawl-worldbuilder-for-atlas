// The notes of a hex on its card: what the players may hear, what is the GM's alone, and the marker. Also the window in which a note is linked.
import { esc, fill } from '../map/markup';
import { key } from '../generator/hex';
import type { Lattice } from '../generator/hex';
import type { Spot } from '../generator/types';
import { SIGNS } from './hexnotes';
import type { Found, HexNote, HexNotes, Sign } from './hexnotes';

export const drawnSign = (s: Sign) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SIGNS[s][1]}"/></svg>`;

/** What the map and the notes tell each other. */
export interface HexDesk {
  notes(): HexNote[];
  /** Puts the notes of a hex in its card, which is drawn anew all the time: what is open in them stays open. */
  fill(slot: HTMLElement, at: Spot): void;
  /** Set by the map: some note has changed. */
  onchange?(): void;
}

export function hexPanel(root: HTMLElement, L: Lattice, all: HexNotes, end: AbortSignal): HexDesk {
  const box = root.querySelector<HTMLDialogElement>('#parties'), doc = root.ownerDocument, open = new Set<string>(); // which parts are open, by note
  let part = doc.createElement('section'), of = '', round = 0, clear = () => {}; part.className = 'hexnotes';
  const own = (at: Spot) => all.notes().filter(n => key(...n.at) === key(...at));

  const one = (n: HexNote) => {
    const el = doc.createElement('article'); fill(el, `<button class="name" title="Open the note">${drawnSign(n.sign ?? 'note')}<b>${esc(n.name)}</b></button><div class="told"></div><details data-part="gm"><summary>GM only</summary><div class="kept"></div></details><p class="none" hidden>Nothing is written in it yet.</p>
      <details data-part="set"><summary>Marker: ${n.sign ? `${SIGNS[n.sign][0]}, ${n.shown ? 'shown to players' : 'hidden from players'}` : 'none'}</summary><div class="set"><label>Marker<select>${Object.entries(SIGNS).map(([k, [name]]) => `<option value="${k}" ${k === n.sign ? 'selected' : ''}>${name}</option>`).join('')}<option value="" ${n.sign ? '' : 'selected'}>None</option></select></label>
      <label title="On the Atlas scene, once the hex is explored. Only the marker, never the name"><input type="checkbox" ${n.shown ? 'checked' : ''} ${n.sign ? '' : 'disabled'}>Players see it</label><button class="hexbtn unlink">Unlink the note</button></div></details><p class="err" role="alert"></p>`);
    const $ = <T extends HTMLElement>(q: string) => el.querySelector<T>(q), run = (deed: Promise<void>) => { $('.err').textContent = ''; deed.catch((e: Error) => { console.error(e); $('.err').textContent = e.message; }); };
    el.querySelectorAll('details').forEach(d => { const k = d.dataset.part + n.id; d.open = open.has(k); d.ontoggle = () => { if (d.open) open.add(k); else open.delete(k); }; });
    $('.name').onclick = () => all.open(n.id); $<HTMLButtonElement>('.unlink').onclick = () => run(all.unlink(n.id));
    const pick = $<HTMLSelectElement>('select'), tick = $<HTMLInputElement>('[type=checkbox]'); pick.onchange = () => run(all.mark(n.id, pick.value as Sign || null)); tick.onchange = () => run(all.show(n.id, tick.checked)); return el;
  };
  /** Drawn out of sight, and put in place when all of it is there, so that the card does not jump. */
  async function draw(at: Spot) {
    const mine = ++round, list = own(at), next = doc.createElement('section'), ends: (() => void)[] = []; next.className = 'hexnotes';
    for (const n of list) {
      const el = one(n), told = el.querySelector<HTMLElement>('.told'), kept = el.querySelector<HTMLElement>('.kept'); next.append(el);
      try { ends.push(await all.render(n.id, told, kept)); } catch (e) { console.error(e); el.querySelector('.err').textContent = `The note could not be read. ${(e as Error).message}`; }
      told.hidden = !told.hasChildNodes(); kept.parentElement.hidden = !kept.hasChildNodes(); el.querySelector<HTMLElement>('.none').hidden = !told.hidden || !kept.parentElement.hidden;
    }
    if (mine !== round || end.aborted) { ends.forEach(f => f()); return; }
    const add = doc.createElement('button'); add.className = 'hexbtn link'; add.textContent = list.length ? 'Link another note' : 'Link a note'; add.onclick = () => link(at); next.append(add);
    const focus = part.contains(doc.activeElement) ? [...part.querySelectorAll<HTMLElement>('button,summary,select,input')].indexOf(doc.activeElement as HTMLElement) : -1;
    part.replaceWith(next); part = next; clear(); clear = () => ends.forEach(f => f()); if (focus >= 0) next.querySelectorAll<HTMLElement>('button,summary,select,input')[focus]?.focus({ preventScroll: true });
  }

  function link(at: Spot) {
    fill(box, `<button id="close" aria-label="Close">×</button><h2 id="ptitle">Link a note to hex ${L.num(...at)}</h2><form><label>Name<input id="find" type="search" required maxlength="80" autocomplete="off" placeholder="A note there is, or a new one"></label><ul class="found"></ul><div class="act"><button class="hexbtn" disabled>Make a new note</button></div></form><p class="err" role="alert"></p>`);
    const $ = <T extends HTMLElement>(q: string) => box.querySelector<T>(q), first = box.firstChild, find = $<HTMLInputElement>('#find'), hits = $('.found'), make = $<HTMLButtonElement>('.act .hexbtn'); let found: Found[] = [], wait: number, busy = false;
    const run = async (deed: () => Promise<void>) => { if (busy) return; busy = true; $('.err').textContent = ''; try { await deed(); if (box.firstChild === first) box.close(); } catch (e) { console.error(e); if (box.firstChild === first) $('.err').textContent = (e as Error).message; } busy = false; };
    find.oninput = () => { make.disabled = !find.value.trim(); window.clearTimeout(wait); wait = window.setTimeout(() => { found = all.search(find.value, at); fill(hits, found.map((f, i) => `<li><button type="button" data-i="${i}"><span><b>${esc(f.name)}</b><small>${esc(f.about)}</small></span></button></li>`).join('')); }, 150); };
    hits.onclick = e => { const f = found[+(e.target as Element).closest<HTMLElement>('[data-i]')?.dataset.i]; if (f) void run(() => all.link(f.id, at)); };
    $('form').onsubmit = e => { e.preventDefault(); void run(() => all.add(find.value, at)); }; $('#close').onclick = () => box.close(); if (!box.open) box.showModal(); find.focus();
  }

  const desk: HexDesk = { notes: () => all.notes(), fill(slot, at) { if (of !== key(...at)) { of = key(...at); clear(); clear = () => {}; part.replaceChildren(); void draw(at); } slot.replaceWith(part); } };
  const forget = all.watch(() => { if (of) void draw(of.split(',').map(Number) as Spot); desk.onchange?.(); }); end.addEventListener('abort', () => { forget(); clear(); }); return desk;
}
