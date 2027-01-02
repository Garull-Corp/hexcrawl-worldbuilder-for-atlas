// The pen the hex grid is drawn with when the map stands in an Atlas VTT scene: Atlas's own grid settings, on the land instead of a picture.
import { SCALE } from './bridge';

export const LINES = ['solid', 'dashed', 'dotted'] as const;
/** color: null leaves it to the map's own ink. width: in Atlas's pixels, of which a hex is 100 wide. */
export interface Pen { on: boolean; color: string | null; opacity: number; width: number; line: typeof LINES[number] }
/** The part of Atlas's grid that says how it looks, and where it lies. */
export interface AtlasGrid { type?: string; size?: number; offsetX?: number; offsetY?: number; visible?: boolean; color?: string; opacity?: number; lineWidth?: number; lineType?: string }

const within = (n: unknown, low: number, high: number, or: number) => typeof n === 'number' && Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : or;
/** What Atlas's grid says, and what Atlas itself takes where it says nothing. */
export const penOf = (g: AtlasGrid = {}): Pen => ({
  on: g.visible !== false, color: /^#[0-9a-f]{6}$/i.test(g.color ?? '') ? g.color : null, opacity: within(g.opacity, 0, 1, .5), width: within(g.lineWidth, .1, 40, 1), line: LINES.find(l => l === g.lineType) ?? 'solid',
});
/** The same the other way round, for whatever the GM changed on the map. */
export const gridOf = ({ on, color, opacity, width, line }: Partial<Pen>): AtlasGrid => ({
  ...on != null && { visible: on }, ...color != null && { color }, ...opacity != null && { opacity }, ...width != null && { lineWidth: width }, ...line && { lineType: line },
});

// Atlas puts two dashes on each side of a hex, 4 pixels apart and a little shortened, and at a dotted grid's corners arms of 8 pixels. Here in the world's units.
const SIDE = 50, dash = (SIDE * SCALE - 12) / 2 * .8 / SCALE, gap = (SIDE - 2 * dash) / 3;
export const DASH = { middle: (dash + gap) / 2, half: dash / 2 }, ARM = 8 / SCALE;
