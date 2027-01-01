// Packs a finished sheet for the page: the ground in short numbers, its pictures at three sharpnesses, and what stands on it
// sorted into clusters of 61 hexes. Only the smallest pictures are handed over as such. The sharper two are Blobs, which the
// browser may keep on disk, and the page opens them only while someone is looking closely.

import { clamp } from './hex';
import type { Lattice } from './hex';
import type { Ground, Numbers, Packed, Rim, Spot, Things } from './types';
const F = new Float32Array(1), I = new Uint32Array(F.buffer), half = (v: number): number => { F[0] = v; const b = I[0], e = (b >>> 23 & 255) - 112; return b >>> 16 & 0x8000 | (e > 0 ? e << 10 | b >>> 13 & 1023 : 0); };
// Half the size, each cell averaged with those around it. Cells keep their places, so every sharpness lines up with the ground.
const halve = (A: Uint8ClampedArray | Uint8Array, N: number) => {
  const M = (N + 1) / 2, o = new Uint8Array(M * M * 4);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const X = x * 2, Y = y * 2, a = X ? 4 : 0, b = X < N - 1 ? 4 : 0, u = Y ? N * 4 : 0, d = Y < N - 1 ? N * 4 : 0;
    for (let c = 0; c < 4; c++) { const k = (Y * N + X) * 4 + c; o[(y * M + x) * 4 + c] = A[k - u - a] + A[k - u + b] + A[k + d - a] + A[k + d + b] + 2 * (A[k - a] + A[k + b] + A[k - u] + A[k + d]) + 4 * A[k] + 8 >> 4; }
  }
  return o;
};
const every = <A extends Uint16Array<ArrayBuffer> | Int16Array<ArrayBuffer> | Int8Array<ArrayBuffer>>(N: number, n: number, make: new (length: number) => A, f: (k: number) => number): A => { const M = (N - 1) / n + 1, o = new make(M * M); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) o[y * M + x] = f((y * N + x) * n); return o; };
export const pack = ({ hexAt, hexCentre, clusterOf }: Lattice, t: Ground, kinds: Things): Packed => {
  const { N } = t, sd = (n: number) => every(N, n, Uint16Array, k => half(t.sdf[k]));
  const col1 = halve(t.col, N), nrm1 = halve(t.nrm, N), low = { col: halve(col1, (N + 1) / 2), nrm: halve(nrm1, (N + 1) / 2), sdf: sd(4) };
  const H = every(N, 2, Int16Array, k => Math.round(clamp(t.H[k], -500, 500) * 64)), shore = every(N, 2, Int8Array, k => { const v = clamp(t.sdf[k] * 4, -127, 127); return v > 0 ? Math.ceil(v) : Math.floor(v); });
  const lots = new Map<string, { c: Spot; kinds: Record<string, number[]> }>(); // cluster -> kind -> numbers, nine to a thing
  for (const k in kinds) { const L = kinds[k]; for (let i = 0; i < L.length; i += 9) { const c = clusterOf(...hexAt(L[i], L[i + 2])), id = c.join(); let l = lots.get(id); if (!l) lots.set(id, l = { c, kinds: {} }); const a = l.kinds[k] ||= []; for (let j = 0; j < 9; j++) a.push(L[i + j]); } }
  const own: ArrayBuffer[] = [H.buffer, shore.buffer, low.col.buffer, low.nrm.buffer, low.sdf.buffer], clusters = [...lots.values()].map(({ c, kinds }) => { const [x, z] = hexCentre(...c), o: Record<string, Float32Array<ArrayBuffer>> = {}; for (const k in kinds) { o[k] = new Float32Array(kinds[k]); own.push(o[k].buffer); } return { x, z, kinds: o }; });
  return { H, shore, low, sharp: [new Blob([t.col, t.nrm, sd(1)]), new Blob([col1, nrm1, sd(2)])], clusters, own };
};
// The outer band of a sheet, which is all that a later neighbour matches itself to. A full sheet of numbers is four times as much.
const B = 60;
export const rimOf = (A: Numbers, N: number, n = 1): Rim => { const side = new (A.constructor as new (length: number) => Numbers)(N * 2 * B * n); for (let y = 0; y < N; y++) { side.set(A.subarray(y * N * n, (y * N + B) * n), y * 2 * B * n); side.set(A.subarray(((y + 1) * N - B) * n, (y + 1) * N * n), (y * 2 + 1) * B * n); } return { rim: true, side, top: A.slice(0, B * N * n), foot: A.slice((N - B) * N * n) }; };
// Where in such a band the cell (i, j) and its three neighbours lie: [numbers, index, step to the next row].
export const rimAt = (R: Rim, i: number, j: number, N: number, n: number): [Numbers, number, number] => {
  if (i + 1 < B) return [R.side, (j * 2 * B + i) * n, 2 * B * n]; if (i >= N - B) return [R.side, (j * 2 * B + i - N + 2 * B) * n, 2 * B * n];
  if (j + 1 < B) return [R.top, (j * N + i) * n, N * n]; if (j >= N - B) return [R.foot, ((j - N + B) * N + i) * n, N * n]; throw Error('beyond the rim');
};
