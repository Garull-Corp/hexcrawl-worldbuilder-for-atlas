// The dots along the way to the chosen hex.
import { InstancedBufferAttribute, Matrix4, type InstancedMesh } from 'three';

const M4 = new Matrix4();
/** Puts one of mesh at each point, and no more. Where there is too little room for them it makes some, half as much again as they need, and keeps it. */
export function dot(mesh: InstancedMesh, points: [x: number, y: number, z: number][]) {
  if (points.length > mesh.instanceMatrix.count) { mesh.dispose(); mesh.instanceMatrix = new InstancedBufferAttribute(new Float32Array(Math.ceil(points.length * 1.5) * 16), 16); } // dispose() only gives back the old room on the graphics card: the mesh can still be drawn
  points.forEach((p, i) => mesh.setMatrixAt(i, M4.makeTranslation(...p))); mesh.count = points.length; mesh.instanceMatrix.needsUpdate = true;
}
