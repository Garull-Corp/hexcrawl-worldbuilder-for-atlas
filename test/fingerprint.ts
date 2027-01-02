// What tells one finished sheet from another, as golden.json holds it.
import { createHash } from 'node:crypto';
import { opened } from '../src/generator/keeper';
import type { PackedSheet } from '../src/generator/types';

const md5 = (...all: ArrayBufferView[]) => { const c = createHash('md5'); for (const a of all) c.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); return c.digest('hex').slice(0, 12); };

export async function fingerprint(o: PackedSheet) {
  const b = await o.sharp[0].arrayBuffer(), n = 1025 * 1025 * 4;
  return {
    col: md5(new Uint8Array(b, 0, n)), nrm: md5(new Uint8Array(b, n, n)), low: md5(o.low.col, o.low.nrm, o.low.sdf, o.H, o.shore),
    clusters: md5(...o.clusters.flatMap(c => Object.keys(c.kinds).sort().map(k => c.kinds[k]))), things: o.clusters.reduce((s, c) => s + Object.values(c.kinds).reduce((t, L) => t + L.length / 9, 0), 0),
  };
}

/** A kept sheet with its larger pictures unpacked, as the page opens them. */
export const unpacked = async (o: PackedSheet): Promise<PackedSheet> => ({ ...o, sharp: [new Blob([await opened(o.sharp[0])]), new Blob([await opened(o.sharp[1])])] });
