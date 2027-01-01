import './web/dom';
import { mountHexcrawl } from './index';
import { sheetsOf, type Chart } from './generator/chart';
import licence from './azgaar/LICENSE.txt?url&no-inline'; // it has to go wherever the generator goes
import { dropTrip, keepTrip, trips } from './generator/book';
import { startPage } from './start/start';
import { journeyIn, shelf, worldOf } from './start/worlds';

// ?world: a generated world of this browser's; without it, the page where a world is made or chosen. ?player: a screen for the players; ?perf: with the performance readout
const asked = new URLSearchParams(location.search), { document: page } = window, app = page.getElementById('app'), how = { player: asked.has('player'), perf: asked.has('perf') };
const address = (what: { world?: string }) => { const q = new URLSearchParams(what); for (const k of ['player', 'perf'] as const) if (how[k]) q.set(k, ''); return location.pathname + (q.size ? '?' + q : ''); };
const worlds = how.player ? undefined : () => { location.href = address({}); };
const open = (chart: Chart, id: string | null) => { page.title = chart.name + ' hexcrawl'; mountHexcrawl(app, { maps: sheetsOf(chart), village: () => undefined, city: () => undefined }, { ...how, worlds, keeps: !!id, own: id ? journeyIn(id) : { read: () => ({ state: null, view: {} }), write() {} } }); };

const id = asked.get('world'), chart = id && worldOf(id);
if (chart) open(chart, id);
else {
  page.title = 'Hexcrawl'; const first = startPage(app, { shelf, licence, lands: { list: trips, drop: dropTrip, keep: keepTrip }, address: world => address({ world }), missing: !!id, ready(chart, id) { first.dispose(); if (id) history.pushState(null, '', address({ world: id })); open(chart, id); } });
}
addEventListener('popstate', () => location.reload());
