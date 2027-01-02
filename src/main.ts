import './web/dom';
import './web/store';
import type { Calendar } from './party/calendar';
import type { State } from './party/journey';
import type { Chart } from './generator/chart';
import licence from './azgaar/LICENSE.txt?url&no-inline'; // it has to go wherever the generator goes
import { dropTrip, keepTrip, trips } from './generator/book';
import type { ArtStyle } from './map/art';
import { startPage } from './start/start';
import { artOfWorld, calendarIn, change, changedIn, flatIn, journeyIn, seeFlat, setCalendar, setWorldArt, shelf, worldOf } from './start/worlds';
import { mountBoth } from './web/both';

// ?world: a generated world of this browser's; without it, the page where a world is made or chosen. ?player: a screen for the players; ?perf: with the performance readout
const asked = new URLSearchParams(location.search), { document: page } = window, app = page.getElementById('app'), how = { player: asked.has('player'), perf: asked.has('perf') };
const address = (what: { world?: string }) => { const q = new URLSearchParams(what); for (const k of ['player', 'perf'] as const) if (how[k]) q.set(k, ''); return location.pathname + (q.size ? '?' + q.toString() : ''); };
const worlds = how.player ? undefined : () => { location.href = address({}); };
const open = (chart: Chart, id: string | null, initial?: ArtStyle) => {
  page.title = chart.name + ' hexcrawl'; let state: State | null = null, art: ArtStyle = initial ?? (id ? artOfWorld(id) : 'classic'); const own = id ? journeyIn(id) : { read: () => ({ state, view: {} }), write(S: State) { state = structuredClone(S); } }; // a world that is not kept has a journey for as long as the page is open
  let calendar: Calendar | undefined = id ? calendarIn(id) : undefined; const almanac = { get now() { return calendar; }, set(c: Calendar) { calendar = c; if (id && !how.player) setCalendar(id, c); } };
  const both = mountBoth(app, chart, { ...how, own, almanac, worlds, keeps: !!id, art, styled(next) { if (id && !how.player) setWorldArt(id, next); }, flat: !!id && flatIn(id, how.player), flipped(flat) { if (id) seeFlat(id, how.player, flat); }, changed(more) { if (id) change(id, more); } });
  if (id && how.player) addEventListener('storage', e => { const what = changedIn(id, e.key); if (what === 'world') both.heed(worldOf(id) ?? undefined); else if (what === 'calendar') { calendar = calendarIn(id); both.dated(); } else if (what) both.heed(); else { const now = artOfWorld(id); if (now !== art) both.restyle(art = now); } }); // the GM plays in another window of this browser
};

const id = asked.get('world'), chart = id && worldOf(id);
if (chart) open(chart, id);
else {
  page.title = 'Hexcrawl'; const first = startPage(app, { shelf, licence, lands: { list: trips, drop: dropTrip, keep: keepTrip }, address: world => address({ world }), missing: !!id, ready(chart, id, _, art) { first.dispose(); if (id) { setWorldArt(id, art); history.pushState(null, '', address({ world: id })); } open(chart, id, art); } });
}
addEventListener('popstate', () => location.reload());
