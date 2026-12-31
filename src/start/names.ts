// Writes the realms and their capitals on the map of a new world. A name that would run into another is left out.
import type { Overview } from '../azgaar/overview';

/** k: how many of the canvas's pixels go to a point of the page. */
export async function nameMap(canvas: HTMLCanvasElement, { realms, capitals }: Overview, k: number) {
  await canvas.ownerDocument.fonts.load('20px Neucha').catch(() => {});
  const g = canvas.getContext('2d'), wide = canvas.width / k, big = (wide < 480 ? 16 : wide < 820 ? 23 : 29) * k, small = (wide < 480 ? 12 : wide < 820 ? 15 : 18) * k, rim = .035 * canvas.width, dot = 3.5 * k, taken: number[][] = [];
  const free = (b: number[]) => b[0] >= rim && b[1] >= rim && b[2] <= canvas.width - rim && b[3] <= canvas.height - rim && !taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const write = (name: string, size: number, places: number[][]) => { // places: where the middle of the name may be, the best first
    g.font = `${size}px Neucha,"Comic Sans MS",cursive`; const w = g.measureText(name).width / 2 + 2 * k, h = size * .55;
    for (const [x, y] of places) { const box = [x - w, y - h, x + w, y + h]; if (!free(box)) continue; taken.push(box); g.lineWidth = 4 * k; g.strokeText(name, x, y); g.fillText(name, x, y); return; }
  };
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#f7f4ebd9';
  const seen = capitals.filter(c => Math.min(c.x, 1 - c.x) * canvas.width > rim && Math.min(c.y, 1 - c.y) * canvas.height > rim), P = seen.map(c => [c.x * canvas.width, c.y * canvas.height]); // the rim of the map melts into the sea
  for (const [x, y] of P) taken.push([x - dot, y - dot, x + dot, y + dot]);
  g.fillStyle = '#2b2d20'; for (const r of realms) { const x = r.x * canvas.width, y = r.y * canvas.height; write(r.name, big, [0, 1, -1, 2, -2].map(n => [x, y + n * big * .7])); }
  g.fillStyle = '#892b21'; for (const [x, y] of P) { g.beginPath(); g.arc(x, y, dot, 0, 7); g.lineWidth = 2.5 * k; g.stroke(); g.fill(); }
  seen.forEach((c, i) => { if (realms.some(r => r.name === c.name)) return; const [x, y] = P[i]; g.font = `${small}px Neucha,"Comic Sans MS",cursive`; const w = g.measureText(c.name).width / 2 + 8 * k; write(c.name, small, [[x, y + small], [x, y - small], [x + w, y], [x - w, y]]); });
  g.restore();
}
