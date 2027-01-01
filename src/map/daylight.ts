// The light of every hour: the sun or the moon, the sky and what the ground throws back of it. The land on the 3D map is lit by it, and the sky dial takes its colours from it on both maps. No DOM.
import * as THREE from 'three';
import { clamp, mix } from '../generator/hex';
import type { Hours } from './clock';
import type { Daylight } from './sky';

const DAY: [number, string, number, string, string, number, string][] = [ // hour, sun colour, strength, sky, ground bounce, sky strength, backdrop
  [0, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#27324a'], [5, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#2c3850'], [6.5, '#ffb37a', 2.0, '#b7a9b8', '#6b5a4a', 1.25, '#8f8794'], [8, '#ffe8c6', 3.3, '#cfdcec', '#9b8763', 1.45, '#8ba0b3'], [12, '#fff3dc', 3.5, '#dbe6f2', '#a8956e', 1.6, '#93a8ba'], [16, '#ffe2b0', 3.3, '#d3dbe6', '#9b8763', 1.45, '#8fa1b1'], [18.5, '#ff9a5c', 2.3, '#c3a5a8', '#6b5a4a', 1.2, '#a08a8c'], [20, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#33405a'], [24, '#9db4e2', .85, '#6b7ea8', '#33394a', 1.5, '#27324a']];
/** Takes the full clock, days and all, and stretches that day onto the table above, where night ends at 5 and falls at 20. */
export const lightOf = ({ sunup, sundown }: Hours) => (time: number): Daylight => {
  const d = Math.floor(time / 24), h = time - d * 24, P = [[0, 0], [sunup(d), 5], [sunup(d) + 1.4, 6.5], [12, 12], [sundown(d) - 2, 18], [sundown(d), 20], [24, 24]], n = P.findIndex(p => p[0] > h), [u, v] = [P[n - 1], P[n]];
  const hour = mix(u[1], v[1], (h - u[0]) / (v[0] - u[0])), i = DAY.findIndex(d => d[0] > hour), a = DAY[i - 1], b = DAY[i], t = (hour - a[0]) / (b[0] - a[0]), c = (k: 1 | 3 | 4 | 6) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
  const day = hour > 5.7 && hour < 19.4, p = day ? (hour - 5.7) / 13.7 : .3, az = mix(.42, -3.56, p), up = day ? .34 + .62 * Math.sin(p * Math.PI) : .75;
  return { sun: c(1), power: mix(a[2], b[2], t), sky: c(3), ground: c(4), fill: mix(a[5], b[5], t), back: c(6), night: 1 - clamp((hour - 5.2) / 1.4) * clamp((20 - hour) / 1.4), dir: new THREE.Vector3(Math.cos(az) * Math.cos(up), Math.sin(up), -Math.abs(Math.sin(az)) * Math.cos(up) * .8 - .12).normalize() };
};
