// The way to the chosen hex is drawn to its end, however far off that is.
import { InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { dot } from '../src/map/dots';

const mesh = (room: number) => new InstancedMesh(new SphereGeometry(1), new MeshBasicMaterial(), room);
const line = (n: number, z = 0) => Array.from({ length: n }, (_, i) => [i * 10, 3, z] as [number, number, number]);
/** The dots that are drawn, read back. */
const drawn = (m: InstancedMesh) => Array.from({ length: m.count }, (_, i) => { const at = new Matrix4(); m.getMatrixAt(i, at); return at.elements.slice(12, 15); });

describe('the dots along a route', () => {
  it('reach the end of a route longer than there was room for', () => {
    const m = mesh(900), far = line(1401); dot(m, far); expect(drawn(m)).toEqual(far); expect(Number.isInteger(m.instanceMatrix.count)).toBe(true);
  });
  it('are only those of the route shown now', () => {
    const m = mesh(900); dot(m, line(1401)); const near = line(28, 50); dot(m, near); expect(drawn(m)).toEqual(near); dot(m, []); expect(m.count).toBe(0);
  });
  it('get new room only when there is too little, and give the old back', () => {
    const m = mesh(900), first = m.instanceMatrix; let freed = 0; m.addEventListener('dispose', () => { freed++; expect(m.instanceMatrix).toBe(first); }); // three.js frees what the mesh holds at that moment
    dot(m, line(900)); expect(m.instanceMatrix).toBe(first); expect(freed).toBe(0);
    dot(m, line(901)); const second = m.instanceMatrix; expect(second).not.toBe(first); expect(freed).toBe(1);
    dot(m, line(1300)); expect(m.instanceMatrix).toBe(second); expect(freed).toBe(1);
  });
});
