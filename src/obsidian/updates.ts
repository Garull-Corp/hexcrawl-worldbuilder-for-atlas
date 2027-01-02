// This plugin in Atlas VTT's updates window, which shows its release notes and tells when a newer version is out (https://atlas-vtt.dev/docs/api/updates).
// Atlas does the looking: it reads manifest.json and CHANGELOG.md on the main branch of the repository. Before Atlas 0.25 there is no such window, and nothing happens here.
import type { Plugin } from 'obsidian';
import { pluginsOf } from './inside';
import type { AtlasEvents } from './inside';

export const REPOSITORY = 'Garull-Corp/hexcrawl-worldbuilder-for-atlas';
/** The API with the updates window. What else the plugin needs of Atlas it looks for itself. */
const NEEDS = { major: 0, minor: 4 };
/** Atlas takes no more releases than this. */
const MOST = 40;

export interface ReleaseNote { version: string; date?: string; markdown: string }
interface Companions { signIn(who: { id: string; repository: string; needsApi: typeof NEEDS; notes: ReleaseNote[] }): () => void }

/** The releases in CHANGELOG.md, which tools/changelog.mjs writes: each under "## 1.2.3 - 2027-01-31". */
export function releasesIn(changelog: string): ReleaseNote[] {
  return changelog.replace(/\r\n/g, '\n').split(/^## /m).slice(1).flatMap(part => {
    const m = /^(\d+\.\d+\.\d+)(?: - (\d{4}-\d{2}-\d{2}))?[ \t]*(?:\n|$)/.exec(part);
    return m ? [{ version: m[1], ...m[2] ? { date: m[2] } : {}, markdown: part.slice(m[0].length).trim() }] : [];
  }).slice(0, MOST);
}

/** Signs in with the Atlas there is, and again with each that comes: it may load later than this plugin, or be switched off and on. */
export function joinUpdates(plugin: Plugin, changelog: string) {
  let at: Companions | null = null, leave: (() => void) | null = null;
  const join = () => {
    const api = pluginsOf(plugin.app)['atlas-vtt']?.api as { companions?: Companions } | undefined, companions = api?.companions;
    if (!companions?.signIn || companions === at) return;
    try { leave = companions.signIn({ id: plugin.manifest.id, repository: REPOSITORY, needsApi: NEEDS, notes: releasesIn(changelog) }); at = companions; }
    catch (e) { console.warn('Hexcrawl: not in the updates window of Atlas VTT', e); }
  };
  const events = plugin.app.workspace as unknown as AtlasEvents;
  plugin.registerEvent(events.on('atlas-vtt:api-ready', join));
  plugin.registerEvent(events.on('atlas-vtt:api-unload', () => { at = leave = null; })); // its list is gone with it
  plugin.register(() => leave?.());
  join();
}
