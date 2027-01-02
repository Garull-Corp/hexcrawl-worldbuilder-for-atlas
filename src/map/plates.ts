// Which pieces of the flat map to draw, and where the map lies on the screen. All sums and no canvas, so that they can be tested.

/** Where the middle of the screen lies in the picture, and how many pixels of the screen one of the picture takes. */
export interface Eye { x: number; y: number; z: number }
export interface Size { width: number; height: number }
/** How many pixels a piece is wide and high. */
export const SIDE = 512;
export const MOST = 3;
const LARGEST = 4;

/** The whole picture at a size that any device has room for: how much smaller it is drawn. */
export const overview = ({ width, height }: Size, room: number) => Math.min(1, Math.sqrt(room / (width * height)));
/** How much enlarged the pieces are to be for so many pixels of the device to each of the picture, in steps, or 0 where the overview is sharp enough. */
export function levelFor(density: number, whole: number): number { if (density <= whole * 1.15) return 0; return Math.min(LARGEST, 2 ** Math.ceil(Math.log2(density * .8))); }
/** A piece: how much enlarged, and which one from the left and from the top. */
export type Piece = readonly [level: number, column: number, row: number];
export const named = ([l, a, b]: Piece) => `${l}/${a}/${b}`;
/** The pieces of one size that show on such a screen, those in its middle first. */
export function piecesIn(eye: Eye, screen: Size, picture: Size, level: number): Piece[] {
  if (!level) return []; const own = SIDE / level, half = [screen.width / 2 / eye.z, screen.height / 2 / eye.z], out: Piece[] = [], first = (v: number) => Math.max(0, Math.floor(v / own)), last = (v: number, end: number) => Math.min(Math.ceil(end / own) - 1, Math.floor(v / own));
  for (let b = first(eye.y - half[1]); b <= last(eye.y + half[1], picture.height); b++) for (let a = first(eye.x - half[0]); a <= last(eye.x + half[0], picture.width); a++) out.push([level, a, b]);
  const far = ([, a, b]: Piece) => Math.hypot((a + .5) * own - eye.x, (b + .5) * own - eye.y); return out.sort((a, b) => far(a) - far(b));
}

/** The eye kept over the picture, and no farther off than it takes to see all of it. */
export function held(eye: Eye, screen: Size, picture: Size): Eye {
  const z = Math.min(MOST, Math.max(farthest(screen, picture), eye.z)); return { x: Math.min(picture.width, Math.max(0, eye.x)), y: Math.min(picture.height, Math.max(0, eye.y)), z };
}
/** How small the map is when all of it shows, with a little room around it. */
export const farthest = (screen: Size, picture: Size) => Math.min(screen.width / picture.width, screen.height / picture.height) * .94 || .01;
/** Nearer or farther, while the spot under this point of the screen stays where it is. */
export function zoomed(eye: Eye, by: number, at: readonly [number, number], screen: Size, picture: Size): Eye {
  const { z } = held({ ...eye, z: eye.z * by }, screen, picture), dx = at[0] - screen.width / 2, dy = at[1] - screen.height / 2; return held({ x: eye.x + dx / eye.z - dx / z, y: eye.y + dy / eye.z - dy / z, z }, screen, picture);
}
/** From the picture to the screen, and back. */
export const onScreen = (eye: Eye, screen: Size, x: number, y: number): [number, number] => [(x - eye.x) * eye.z + screen.width / 2, (y - eye.y) * eye.z + screen.height / 2];
export const onMap = (eye: Eye, screen: Size, x: number, y: number): [number, number] => [(x - screen.width / 2) / eye.z + eye.x, (y - screen.height / 2) / eye.z + eye.y];
