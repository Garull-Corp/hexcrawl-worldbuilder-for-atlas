// The hidden performance readout: how fast the map is drawn, and which part of the drawing takes the time.
import type { WebGLRenderer } from 'three';

/** Draws one part of a frame under a name of its own, so that the readout can time it. */
export type Part = <T>(name: string, draw: () => T) => T;
export const plainly: Part = (_, draw) => draw();

const EVERY = 500; // milliseconds from one report to the next

export function readout(el: HTMLElement, renderer: WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext, clock = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { GPU_DISJOINT_EXT: number; TIME_ELAPSED_EXT: number } | null; // not every browser lets a page time the graphics card
  let on = false, began = 0, since = 0, last = 0, asked: { name: string; q: WebGLQuery }[] = [], busy = false;
  let gaps: number[] = [], work: number[] = [], spent = new Map<string, { ms: number; n: number }>(), calls = 0, triangles = 0;
  const clear = () => { gaps = []; work = []; spent = new Map(); }, drop = () => { for (const a of asked) gl.deleteQuery(a.q); asked = []; };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), ms = (v: number) => v.toFixed(1).padStart(6) + ' ms', row = (name: string, value: string) => name.padEnd(18) + value.padStart(11);
  // The card answers a few frames later. An answer from while it was doing something else entirely counts for nothing.
  const collect = () => { if (!clock) return; const upset = gl.getParameter(clock.GPU_DISJOINT_EXT) as boolean; asked = asked.filter(({ name, q }) => {
    if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return true;
    if (!upset) { const s = spent.get(name) || { ms: 0, n: 0 }; s.ms += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; s.n++; spent.set(name, s); } gl.deleteQuery(q); return false;
  }); if (asked.length > 200) drop(); };
  const part: Part = (name, draw) => {
    if (!on || !clock || busy) return draw(); const q = gl.createQuery(); if (!q) return draw(); // one clock at a time: a part within a part counts toward the outer one
    busy = true; gl.beginQuery(clock.TIME_ELAPSED_EXT, q); try { return draw(); } finally { gl.endQuery(clock.TIME_ELAPSED_EXT); busy = false; asked.push({ name, q }); }
  };
  return {
    part,
    show(yes: boolean) { on = yes; renderer.info.autoReset = !yes; clear(); drop(); last = 0; el.textContent = yes ? 'Measuring' : ''; },
    begin() { if (!on) return; began = performance.now(); if (last) gaps.push(began - last); last = began; renderer.info.reset(); },
    /** more: what else is worth knowing about this frame, a name and a value to each line. */
    end(more: () => [string, string][]) {
      if (!on) return; const now = performance.now(); work.push(now - began); ({ calls, triangles } = renderer.info.render); collect(); if (now - since < EVERY || !gaps.length) return; since = now;
      const gap = mean(gaps), parts = [...spent].map(([name, s]) => ({ name, ms: s.ms / s.n, n: s.n })).sort((a, b) => b.ms - a.ms), size = renderer.getContext().canvas;
      el.textContent = [
        row('Frames a second', (1000 / gap).toFixed(0)), row('Each frame', ms(gap)), row('Longest', ms(Math.max(...gaps))), row('Script', ms(mean(work))), '',
        ...(clock ? ['Graphics card', ...parts.map(p => row('  ' + p.name, ms(p.ms)))] : ['This browser does not', 'time the graphics card']), '',
        row('Draw calls', String(calls)), row('Triangles', triangles.toLocaleString('en')), row('Drawn at', `${size.width}x${size.height}`), ...more().map(([a, b]) => row(a, b)),
      ].join('\n'); clear();
    },
    free: drop,
  };
}
