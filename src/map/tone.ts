// Colours as three numbers, mixed the way three.js mixes them, in light and not in what a file says of them. So the sky dial has the same colours on a page that never loads three.js. No DOM.
import { mix } from '../generator/hex';

/** In linear light, each from 0 to 1. A THREE.Color is one too. */
export interface Tone { r: number; g: number; b: number }
const linear = (c: number) => c < .04045 ? c * .0773993808 : Math.pow(c * .9478672986 + .0521327014, 2.4), coded = (c: number) => c < .0031308 ? c * 12.92 : 1.055 * Math.pow(c, .41666) - .055;
/** From a colour like #8ba0b3. */
export const toneOf = (c: string): Tone => { const [r, g, b] = [1, 3, 5].map(i => linear(parseInt(c.slice(i, i + 2), 16) / 255)); return { r, g, b }; };
export const between = (a: Tone, b: Tone, t: number): Tone => ({ r: mix(a.r, b.r, t), g: mix(a.g, b.g, t), b: mix(a.b, b.b, t) });
/** As a style sheet takes it. */
export const styled = ({ r, g, b }: Tone) => `rgb(${[r, g, b].map(c => Math.round(coded(Math.min(1, Math.max(0, c))) * 255)).join(',')})`;
