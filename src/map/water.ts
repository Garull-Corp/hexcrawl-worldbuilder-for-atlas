// What villages and cities share: how far any spot is from the bank of a river or sea, the look of the water, and painting the ground without stopping the page.
import * as THREE from 'three';
import { clamp } from '../generator/hex';
import { drained } from './slices';

export const trace = (g: CanvasRenderingContext2D, p: number[][], close = true) => { p.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); if (close) g.closePath(); };
/** How far any spot of a square piece of land is from whatever draw() draws there, in metres, and below zero inside it.
 *  It is drawn small, one dot to every Q metres, then measured from dot to dot. */
export const distanceTo = async (half: number, Q: number, draw: (g: CanvasRenderingContext2D) => void, breath: () => Promise<void> | undefined) => {
  const W = Math.ceil(2 * half / Q) + 1;
  const cv = createEl('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d', { willReadFrequently: true }); g.setTransform(1 / Q, 0, 0, 1 / Q, half / Q + .5, half / Q + .5); g.fillStyle = g.strokeStyle = '#000'; draw(g);
  const a = g.getImageData(0, 0, W, W).data, spread = async (inner: boolean) => {
    const d = new Float32Array(W * W); for (let i = 0; i < d.length; i++) { const v = a[i * 4 + 3] / 255, k = inner ? 1 - v : v; d[i] = k > .996 ? 0 : k > .004 ? (1 - k) * Q : 1e5; }
    const s = Q * 1.4142; for (let j = 1; j < W; j++, await breath()) for (let i = 1; i < W - 1; i++) { const k = j * W + i; d[k] = Math.min(d[k], d[k - 1] + Q, d[k - W] + Q, d[k - W - 1] + s, d[k - W + 1] + s); }
    for (let j = W - 2; j >= 0; j--, await breath()) for (let i = W - 2; i > 0; i--) { const k = j * W + i; d[k] = Math.min(d[k], d[k + 1] + Q, d[k + W] + Q, d[k + W + 1] + s, d[k + W - 1] + s); }
    for (let j = 0; j < W; j++) { d[j * W] = d[j * W + 1]; d[j * W + W - 1] = d[j * W + W - 2]; } for (let i = 0; i < W; i++) d[i] = d[i + W]; return d;
  }, out = await spread(false), ins = await spread(true); for (let i = 0; i < out.length; i++) out[i] = Math.min(out[i], 1e4) - Math.min(ins[i], 1e4);
  return (x: number, z: number) => { const u = clamp((x + half) / Q, 0, W - 1.001), v = clamp((z + half) / Q, 0, W - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i; return (out[k] * (1 - a) + out[k + 1] * a) * (1 - b) + (out[k + W] * (1 - a) + out[k + W + 1] * a) * b; };
};
/** The browser only notes down what is drawn on a canvas, and paints all of it once the picture is asked for. For a large one that takes the graphics card a second or more, and until then nothing on the screen moves.
 *  The function returned is to be awaited now and then while drawing: it has the card paint what there is so far, and lets the page go on meanwhile. */
export const painter = (renderer: THREE.WebGLRenderer, cv: HTMLCanvasElement) => {
  const corner = createEl('canvas'), q = corner.getContext('2d'); corner.width = corner.height = 256;
  return async () => { q.drawImage(cv, 0, 0); const t = new THREE.CanvasTexture(corner); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; renderer.initTexture(t); await drained(renderer.getContext() as WebGL2RenderingContext); t.dispose(); }; // a corner of it is enough: that cannot be had before the rest is painted
};
/** Gives the graphics card a large painted picture. As the canvas it was painted on, a picture of 4096 by 4096 in sRGB takes Chromium more than a second, in which nothing on the screen moves; as a bitmap like this one, a tenth of that. */
export async function handOver(renderer: THREE.WebGLRenderer, t: THREE.Texture) {
  if (t.image instanceof HTMLCanvasElement && t.image.height >= 1024) try { t.image = await createImageBitmap(t.image, { imageOrientation: t.flipY ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); t.flipY = false; } catch { /* no bitmap */ } // then the canvas itself will do
  renderer.initTexture(t);
}
/** Water with small waves. Lay it on a mesh whose own x and z are metres. */
export const waterSkin = (uTime: { value: number }) => {
  const m = new THREE.MeshStandardMaterial({ color: 0x3f7f8e, roughness: .22, metalness: .05, transparent: true, opacity: .86 });
  m.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea=position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSea; uniform float uTime;\nvec2 swell(vec2 p){ vec2 s=vec2(0.); float f=.045,a=.05; for(int i=0;i<6;i++){ float g=float(i)*2.4+.6; vec2 d=vec2(cos(g),sin(g)); s+=d*cos(dot(p,d)*f*6.28+uTime*(.5+float(i)*.23)+sin(dot(p,d.yx)*f*2.))*a; f*=1.7; a*=.86; } return s; }')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec2 sw=swell(vSea)*(1.-smoothstep(300.,2200.,length(vViewPosition))*.8); normal=normalize((viewMatrix*vec4(-sw.x,1.,-sw.y,0.)).xyz);'); };
  return m;
};
