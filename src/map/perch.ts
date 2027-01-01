// Where the tag and the card of a hex stand: beside their hex, and clear of everything else on the map. No DOM and no three.js.

export interface Rect { left: number; top: number; right: number; bottom: number }
/** light: it gives way to the others, where the box cannot stay clear of all. */
export interface Thing extends Rect { light?: boolean }
export type Side = 'above' | 'right' | 'left' | 'below';
/** side: where of its hex the box stands. tip: where on the box's edge its pointer begins, or null where that would not meet the hex. */
export interface Perch { x: number; y: number; side: Side; tip: [number, number] | null }

/** The pointer's length, how near to a corner of the box it may come, and how far the box stays from what it keeps clear of. */
const TIP = 14, CORNER = 22, AIR = 8;
/** In pixels that the box would rather slide: what the next side in the list costs, and what it gains by staying on its side. That is more, so it only leaves a side that has become worse, and does not jump to and fro while the map turns. */
const TURN = 70, STAY = 80;
const within = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));
const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Finds the place for a box. sides: where it would rather stand, the best first. room: what it never leaves. clear: what it should not cover. was: the side it stands on now. */
export function perch({ w, h }: { w: number; h: number }, hex: Rect, sides: readonly Side[], room: Rect, clear: readonly Thing[], was?: Side): Perch {
  const cx = (hex.left + hex.right) / 2, cy = (hex.top + hex.bottom) / 2; let best: Perch, least = Infinity;
  sides.forEach((side, rank) => {
    const upright = side === 'above' || side === 'below', size = upright ? w : h, mid = upright ? cx : cy, far = Math.max(0, size / 2 - CORNER), start = mid - size / 2;
    const [from, to, low, high] = upright ? [room.left, room.right - w, room.top, room.bottom - h] : [room.top, room.bottom - h, room.left, room.right - w];
    const want = side === 'above' ? hex.top - TIP - h : side === 'below' ? hex.bottom + TIP : side === 'right' ? hex.right + TIP : hex.left - TIP - w, across = within(want, low, high);
    // It stands in the middle, or has slid just past one of the things in its way: further than its pointer reaches only where nothing else is left.
    const past = clear.flatMap(c => upright ? [c.left - AIR - w, c.right + AIR] : [c.top - AIR - h, c.bottom + AIR]);
    for (const v of [start, ...past]) {
      const along = within(v, from, to), slid = Math.abs(along - start), x = upright ? along : across, y = upright ? across : along, off = Math.abs(across - want) + Math.max(0, slid - far);
      const over = clear.reduce((n, c) => n + shared({ left: x - AIR + .5, top: y - AIR + .5, right: x + w + AIR - .5, bottom: y + h + AIR - .5 }, c) * (c.light ? 100 : 1e4), 0), cost = over + slid + off * 4 + rank * TURN - (side === was ? STAY : 0);
      if (cost < least) { least = cost; best = { x, y, side, tip: off > 1 ? null : side === 'above' ? [cx, y + h] : side === 'below' ? [cx, y] : side === 'right' ? [x, cy] : [x + w, cy] }; }
    }
  });
  return best;
}
