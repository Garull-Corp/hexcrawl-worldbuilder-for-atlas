// The parties that are notes, in the map: the window that lists them, makes them and says who is in them, and the lines about them on a hex's card.
import { esc, fill } from '../map/markup';
import type { Lattice } from '../generator/hex';
import type { Spot } from '../generator/types';
import type { LiveMap } from '../map/bridge';
import { afresh, company } from './roster';
import type { Creature, Party, Roster, Side } from './roster';

const SIDE: Record<Side, string> = { players: 'Players', monsters: 'Monsters' };
const face = (m: { picture: string; name: string }) => m.picture ? `<img src="${esc(m.picture)}" alt="" loading="lazy">` : `<i class="face">${esc(m.name[0] ?? '?')}</i>`;
export type Marked = Party & { here: boolean };

/** What the map and the window tell each other. */
export interface Desk {
  /** Every party with a place, and whether it is the one the map travels with. */
  parties(): Marked[];
  /** The lines for a hex's card, as buttons that openParty() answers. */
  lines(q: number, r: number): string;
  openParty(id: string): void;
  /** Set by the map: itself, the hex picked on it, and how it goes to look at one. */
  map?: LiveMap; picked?(): Spot | null; look?(at: Spot): void; onchange?(): void;
}

export function rosterPanel(root: HTMLElement, L: Lattice, roster: Roster, end: AbortSignal, again: () => void): Desk {
  const button = root.querySelector<HTMLElement>('#journey'), box = root.querySelector<HTMLDialogElement>('#parties'), $ = <T extends HTMLElement = HTMLElement>(q: string) => box.querySelector<T>(q);
  let shown: string | null = null; // the party whose page is open
  const own = () => roster.followed()?.id ?? null;
  const status = () => { const p = roster.followed(); button.querySelector('span').textContent = p ? p.name : 'Parties'; button.querySelector('small').textContent = p ? company(p.members) : 'Choose one, or make one'; };

  const page = (title: string, html: string) => { fill(box, `<button id="close" aria-label="Close">×</button><h2 id="ptitle">${esc(title)}</h2>${html}<p class="err" role="alert"></p>`); $('#close').onclick = () => box.close(); if (!box.open) box.showModal(); };
  const run = async (deed: () => unknown) => { const at = box.firstChild, err = (t: string) => { if (at === box.firstChild) $('.err').textContent = t; }; err(''); try { const no = await deed(); if (typeof no === 'string') err(no); } catch (e) { console.error(e); err((e as Error).message); } };
  const travel = (id: string | null) => { roster.follow(id, id && desk.map ? afresh(desk.map.state(), roster.parties().find(p => p.id === id)?.at ?? null) : undefined); box.close(); again(); };
  const about = (p: Party) => `${SIDE[p.side]}, ${p.at ? 'hex ' + L.num(...p.at) : 'not on the map'}`;

  function list() {
    shown = null; const all = roster.parties(), at = own(), map = desk.map, hex = desk.picked?.() ?? map?.at();
    page('Parties', `<p>${all.length ? `Each is a note in the folder “${esc(roster.folder)}”. The map travels with one, and the others stand where you set them down.` : `There are no parties yet. Each will be a note in the folder “${esc(roster.folder)}”, with its members and where it is.`}</p>
      <ul>${all.map(p => `<li><button data-id="${esc(p.id)}" ${p.id === at ? 'aria-current="true"' : ''}><b>${esc(p.name)}</b><small>${esc(about(p))}</small><small>${esc(company(p.members))}</small></button></li>`).join('')}</ul>
      <form><h3>New party</h3><label>Name<input name="name" required maxlength="80" autocomplete="off"></label>
      <label class="pick"><input type="radio" name="kind" value="here" ${at ? '' : 'checked'}>Players, going on from the journey on screen</label>
      <label class="pick"><input type="radio" name="kind" value="fresh">Players, setting out from hex ${hex ? L.num(...hex) : ''} with nothing explored</label>
      <label class="pick"><input type="radio" name="kind" value="monsters" ${at ? 'checked' : ''}>Monsters, in hex ${hex ? L.num(...hex) : ''}</label>
      <div class="act"><button class="hexbtn main" ${map ? '' : 'disabled'}>Add this party</button></div></form>
      ${at ? '<div class="foot"><button class="hexbtn" id="none">Travel without a party</button></div>' : ''}`);
    box.querySelectorAll<HTMLElement>('[data-id]').forEach(b => b.onclick = () => party(b.dataset.id)); if ($('#none')) $('#none').onclick = () => run(() => travel(null));
    $<HTMLFormElement>('form').onsubmit = e => {
      e.preventDefault(); const f = new FormData(e.target as HTMLFormElement), kind = f.get('kind'), here = kind === 'here';
      void run(async () => { const id = await roster.add(String(f.get('name')), kind === 'monsters' ? 'monsters' : 'players', here ? map.at() : hex, kind === 'monsters' ? null : here ? map.state() : afresh(map.state(), hex), here ? map.party?.id ?? '' : undefined); if (here) travel(id); else { desk.onchange?.(); party(id); } });
    };
  }

  function party(id: string) {
    const p = roster.parties().find(p => p.id === id); if (!p) { if (shown === id) list(); return; } const to = desk.picked?.(), here = id === own();
    page(p.name, `<p>${esc(about(p))}${here ? '. The map travels with this party.' : ''}</p><ul class="who"></ul>
      <label>Add ${p.side === 'monsters' ? 'a monster' : 'a character'}<input id="find" type="search" autocomplete="off" placeholder="Name"></label><ul class="found"></ul>
      <div class="act">${p.side === 'players' && !here ? '<button class="hexbtn main" id="with">Travel with this party</button>' : ''}${to && L.num(...to) !== (p.at && L.num(...p.at)) ? `<button class="hexbtn" id="put">Set down in hex ${L.num(...to)}</button>` : ''}${p.at ? '<button class="hexbtn" id="look">Show on the map</button>' : ''}<button class="hexbtn" id="read">Open its note</button></div>
      <div class="foot"><button class="hexbtn" id="all">All parties</button></div>`);
    shown = id; members(p);
    const find = $<HTMLInputElement>('#find'), hits = $('.found'); let found: Creature[] = [], wait: number;
    find.oninput = () => { window.clearTimeout(wait); wait = window.setTimeout(() => { found = find.value.trim() ? roster.search(find.value, p.side) : []; fill(hits, found.map((c, i) => `<li><button data-i="${i}">${face(c)}<span><b>${esc(c.name)}</b><small>${esc(c.about)}</small></span></button></li>`).join('') || (find.value.trim() ? `<li><small>${esc(roster.nobody)}</small></li>` : '')); }, 150); };
    hits.onclick = e => { const c = found[+(e.target as Element).closest<HTMLElement>('[data-i]')?.dataset.i]; if (c) void run(() => roster.enlist(id, c.link, c.name, 1)); };
    if ($('#with')) $('#with').onclick = () => run(() => travel(id)); if ($('#put')) $('#put').onclick = () => run(() => { const no = roster.move(id, to); if (no) return no; desk.onchange?.(); party(id); });
    if ($('#look')) $('#look').onclick = () => { box.close(); desk.look?.(p.at); }; $('#read').onclick = () => { box.close(); roster.open(id); }; $('#all').onclick = list;
  }
  /** Only the members are drawn anew when the note changes, so that whoever is typing a name goes on typing. */
  function members(p: Party) {
    const ul = $('.who'), line = p.members.map((m, i) => `<li data-m="${i}">${face(m)}<button class="name" ${m.link ? '' : 'disabled'}><b>${esc(m.name)}</b><small>${esc(m.about)}</small></button><button class="less" aria-label="${m.count > 1 ? 'One fewer' : 'Remove'}: ${esc(m.name)}">−</button><b class="count">${m.count}</b><button class="more" aria-label="One more: ${esc(m.name)}">+</button></li>`).join('') || '<li><small>Nobody yet.</small></li>';
    if (ul.dataset.is === line) return; ul.dataset.is = line; fill(ul, line);
    ul.onclick = e => {
      const b = (e.target as Element).closest('button'), m = b && p.members[+b.closest<HTMLElement>('[data-m]').dataset.m]; if (!m) return;
      if (b.className === 'name') { box.close(); roster.open(p.id, m.link); } else void run(() => roster.enlist(p.id, m.link, m.name, b.className === 'more' ? 1 : -1));
    };
  }

  const desk: Desk = {
    parties: () => { const at = own(); return roster.parties().filter(p => p.at).map(p => ({ ...p, here: p.id === at })); },
    lines: (q, r) => { const own = desk.parties().filter(p => p.at[0] === q && p.at[1] === r); return own.length ? `<ul class="bands">${own.map(p => `<li><button data-party="${esc(p.id)}" class="${p.side}"><b>${esc(p.name)}</b><small>${esc(company(p.members))}</small></button></li>`).join('')}</ul>` : ''; },
    openParty: party,
  };
  button.onclick = list;
  const forget = roster.watch(() => { status(); desk.onchange?.(); if (box.open && shown) { const p = roster.parties().find(p => p.id === shown); if (p) members(p); } }); end.addEventListener('abort', forget); box.addEventListener('close', () => { shown = null; }); status(); return desk;
}
