import './web/dom';
import './web/store';
import { mountHexcrawl } from './index';
import type { Hexcrawl } from './index';
import type { State } from './party/journey';
import { sheetsOf, type Chart } from './generator/chart';
import licence from './azgaar/LICENSE.txt?url&no-inline'; // it has to go wherever the generator goes
import { openIn, shardsOf } from './generator/shards';
import { dropTrip, keepTrip, trips } from './generator/book';
import type { ArtStyle } from './map/art';
import { startPage } from './start/start';
import { artOfWorld, change, journeyIn, setWorldArt, shelf, worldOf } from './start/worlds';

// ?world: a generated world of this browser's; without it, the page where a world is made or chosen. ?player: a screen for the players; ?perf: with the performance readout
const asked = new URLSearchParams(location.search), { document: page } = window, app = page.getElementById('app'), how = { player: asked.has('player'), perf: asked.has('perf') };
const address = (what: { world?: string }) => { const q = new URLSearchParams(what); for (const k of ['player', 'perf'] as const) if (how[k]) q.set(k, ''); return location.pathname + (q.size ? '?' + q.toString() : ''); };
const worlds = how.player ? undefined : () => { location.href = address({}); };
const open = (chart: Chart, id: string | null, initial?: ArtStyle) => {
  page.title = chart.name + ' hexcrawl'; let state: State | null = null, map: Hexcrawl | null = null, art: ArtStyle = initial ?? (id ? artOfWorld(id) : 'classic');
  const own = id ? journeyIn(id) : { read: () => ({ state, view: {} }), write(S: State) { state = structuredClone(S); } }; // a world that is not kept has a journey for as long as the page is open
  const lay = (chart: Chart) => { map?.dispose(); map = mountHexcrawl(app, { maps: sheetsOf(chart), art, onArt: next => { art = next; if (id) setWorldArt(id, next); }, village: () => undefined, city: () => undefined, lies: openIn(chart), shards: shardsOf(chart, more => { if (id) change(id, more); lay(more); }) }, { ...how, worlds, keeps: !!id, own }); }; lay(chart);
};

const id = asked.get('world'), chart = id && worldOf(id);
if (chart) open(chart, id);
else {
  page.title = 'Hexcrawl'; const first = startPage(app, { shelf, licence, lands: { list: trips, drop: dropTrip, keep: keepTrip }, address: world => address({ world }), missing: !!id, ready(chart, id, _, art) { first.dispose(); if (id) { setWorldArt(id, art); history.pushState(null, '', address({ world: id })); } open(chart, id, art); } });
}
addEventListener('popstate', () => location.reload());
