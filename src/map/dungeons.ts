// The two places a dungeon can come from: Atlas's own generator, which makes a scene of it, and the map that Watabou's website draws. What both maps show of that is here. No DOM.
import { esc } from './markup';

/** A dungeon on the map. link: to Watabou's drawing of it, where it has one. */
export interface Delve { name: string; link?: string }
/** What Atlas can do for a dungeon. The web page has none of it. */
export interface Dungeons {
  /** Whether Atlas is there and has a generator. It may come and go while the map is open. */
  readonly ready: boolean;
  /** Whether the dungeon has a scene already. */
  made(d: Delve): boolean;
  /** Opens its scene, or Atlas's generator while it has none. Done when the scene is open, or the GM has closed the generator without one. */
  open(d: Delve): Promise<void>;
}

/** The link of a place, if it goes to Watabou's generators. A map may have been written by anybody. */
export const watabou = (i: { link?: string }): string => /^https:\/\/watabou\.github\.io\//.test(i.link || '') ? i.link : '';
/** What a dungeon can be opened with. Atlas's button has the id "delve". */
export const delves = (d: Delve, atlas?: Dungeons) => {
  const link = watabou(d); return (atlas?.ready ? `<button type="button" class="hexbtn" id="delve">${atlas.made(d) ? 'Open' : 'Make'} Atlas dungeon</button>` : '') + (link ? `<a class="hexbtn" href="${esc(link)}" target="_blank" rel="noopener">Open Watabou's map</a>` : '');
};
/** And what there is to know of the choice. The two never show the same rooms. */
export const delvesTold = (d: Delve, atlas?: Dungeons) => {
  const link = watabou(d); if (!atlas?.ready) return link ? 'Its dungeon map is ready to open.' : '';
  const own = atlas.made(d) ? 'It has an Atlas scene.' : 'Atlas can make a scene of it, with walls, doors and lights.'; return link ? `${own} Watabou's map shows another dungeon of the same name.` : own;
};
