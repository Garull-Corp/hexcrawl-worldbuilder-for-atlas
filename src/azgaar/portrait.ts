// Azgaar's own map as a picture: its cells in the colours of their biomes, lighter where they are high, the sea deeper further out.
import { finder, type AzgaarWorld } from '../generator/chart';

/** The colour of the open sea. */
export const SEA: [number, number, number] = [116, 145, 176];
/** Where a world of shards is not open: blank paper. */
const PAPER = [247, 244, 235];
const COLOURS: Record<string, number[]> = {
  'Hot desert': [235, 214, 160], 'Cold desert': [205, 199, 160], Savanna: [208, 211, 130], Grassland: [186, 205, 124], 'Tropical seasonal forest': [163, 193, 106], 'Temperate deciduous forest': [126, 168, 92],
  'Tropical rainforest': [92, 151, 80], 'Temperate rainforest': [92, 146, 98], Taiga: [96, 128, 88], Tundra: [168, 170, 140], Glacier: [226, 233, 236], Wetland: [92, 140, 110],
};

export function portrait(A: AzgaarWorld, width: number, height: number, open: (x: number, y: number) => boolean = () => true): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(width * height * 4), near = finder(A.cells.p), { h, biome, state } = A.cells, at = new Int32Array(width * height), shut = A.cells.p.map(p => !open(...p));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) at[y * width + x] = near((x + .5) / width * A.width, (y + .5) / height * A.height);
  for (let k = 0; k < at.length; k++) {
    if (shut[at[k]]) { for (let i = 0; i < 3; i++) out[k * 4 + i] = PAPER[i]; out[k * 4 + 3] = 255; continue; }
    const c = at[k], dry = h[c] >= 20, base = dry ? COLOURS[A.biomes[biome[c]]] || COLOURS.Grassland : SEA, e = k % width ? at[k - 1] : c, n = k >= width ? at[k - width] : c, slope = dry ? (h[c] - (h[e] + h[n]) / 2) * 1.6 : 0;
    const shore = [e, n].some(o => !shut[o] && h[o] >= 20 !== dry), border = dry && !shore && [e, n].some(o => state[o] !== state[c]), light = shore ? .55 : border ? .78 : dry ? 1.06 - (h[c] - 20) * .0045 : 1;
    for (let i = 0; i < 3; i++) out[k * 4 + i] = base[i] * light + slope; out[k * 4 + 3] = 255;
  }
  return out;
}
