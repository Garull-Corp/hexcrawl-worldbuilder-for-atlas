// The whole screen behind the start page. Whatever it shows next arrives behind a ripple: a swell that runs out from one place, bends the picture under it and lights up a grid of hexes as it passes.
// While a world is being made, swells keep coming. In the manner of the ripple with which Atlas VTT finds a map's grid; none of its code.

export type Colour = [number, number, number];
/** What the screen shows: a map in the middle of its sea, or only a colour. cells: the hexes to bring it in by, one after another: how wide one is from side to side, as a share of the map's width, or with flat tops of its height; and where the middle of one lies, as shares of both. shape: the map's width to its height, where that is not the usual one. */
export interface Scene { sea: Colour; map?: HTMLCanvasElement; cells?: { wide: number; x: number; y: number; flat?: boolean }; shape?: number }
/** In points of the page. */
export interface Rect { x: number; y: number; w: number; h: number }

const VERTEX = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size, from; uniform vec4 rect, cells; uniform vec3 sea; uniform sampler2D was, map;
uniform float has, dots, reach, pace, gone, calm, waited, waiting; out vec4 colour;

float hash(vec2 p) { p = fract(p * vec2(127.1, 311.7) * .137); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float far(vec2 p) { float d = distance(p, from); return d + (noise(p / reach * 5.) - .5) * .14 * reach * smoothstep(0., .4 * reach, d); } // so that it is never quite a circle

// The hex a point lies in: xy its middle, z how far the point is from its nearest side. cell: how wide one is, the middle of one of them, and whether their tops are flat.
vec3 hexOf(vec2 p, vec4 cell) {
  vec2 s = vec2(cell.x, cell.x * 1.7320508), q = cell.w > 0. ? (p - cell.yz).yx : p - cell.yz, a = round(q / s) * s, b = (floor(q / s) + .5) * s, m = distance(q, a) < distance(q, b) ? a : b, o = abs(q - m);
  return vec3((cell.w > 0. ? m.yx : m) + cell.yz, cell.x * .5 - max(o.x, dot(o, vec2(.5, .8660254))));
}
float lineAt(float off, float wide) { return exp(-off * off / (wide * wide)); }
// A swell, since seconds after it reached a place: x how high it stands there, y how steeply it rises. Nothing before.
vec2 swell(float since) { float t = max(since, 0.), e = exp(-4.2 * t) * smoothstep(0., .12, since); return vec2(sin(8.5 * t), cos(8.5 * t)) * e; }

vec3 scene(vec2 p) { // the map's rim melts into the sea, for land may run up to it
  vec2 m = (p - rect.xy) / rect.zw, in2 = min(m, 1. - m); float rim = smoothstep(.004, .035, min(in2.x, in2.y) + (noise(m * 26.) - .5) * .02);
  return mix(sea, texture(map, clamp(m, 0., 1.)).rgb, rim * has);
}
vec3 before(vec2 p) { return texture(was, vec2(p.x, size.y - p.y) / size).rgb; }

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), out2 = (p - from) / max(distance(p, from), 1.); float d = far(p), since = gone - d / pace, light = 0.;
  vec2 s = swell(since) * calm; float glow = since > -.12 ? exp(-abs(since) * (since > 0. ? 3.4 : 22.)) * calm : 0.;
  for (int i = 0; i < 4; i++) { // the swells of waiting, one every 1.3 seconds
    float born = (floor(waited / 1.3) - float(i)) * 1.3, t = waited - born - d / reach * 2.1; if (born < 0. || waiting <= 0.) continue;
    s += swell(t) * .6 * waiting; glow += (t > 0. ? exp(-t * 3.) : exp(t * 16.)) * .55 * waiting;
  }
  vec2 q = p + out2 * s.x * 12. * dots; vec3 near = hexOf(q, cells); float fine = cells.x / dots, c = smoothstep(0., .1, since);
  if (has > 1.) { float own = gone - far(near.xy) / pace - hash(near.xy) * .16; c = smoothstep(0., .07, own); light += own > 0. ? .55 * exp(-own * 7.) * calm : 0.; } // hex by hex
  vec3 shift = vec3(1.1, 1., .9), next = vec3(scene(p + (q - p) * shift.x).r, scene(q).g, scene(p + (q - p) * shift.z).b);
  colour.rgb = mix(before(q), next, c);
  float grid = lineAt(near.z, 1.1 * dots) + .28 * lineAt(near.z, 5. * dots); light += grid * glow * .8 * smoothstep(12., 30., fine);
  float facing = s.y * dot(out2, vec2(.5, .866)); // lit from the upper left
  colour.rgb *= 1. - .16 * max(-facing, 0.) - .08 * max(-s.x, 0.); colour.rgb += .15 * max(facing, 0.) + .05 * max(s.x, 0.);
  colour = vec4(mix(colour.rgb, vec3(1., .985, .955), clamp(light, 0., .85)) + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

const TAIL = 1.3, BIG = 46; // seconds for a swell to die away behind the front; how wide the hexes are that a swell lights up

/** place: where a map lies on a screen of this size. shape: how wide it is to its height, where that is not the usual one. */
export function stageOn(canvas: HTMLCanvasElement, place: (w: number, h: number, shape?: number) => Rect) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, end = new AbortController(); let now: Scene = { sea: [0, 0, 0] }, dots = 1, W = 0, H = 0, wait = 0;
  const measure = () => { dots = Math.min(devicePixelRatio || 1, 2); W = canvas.width = Math.max(1, Math.round(canvas.clientWidth * dots)); H = canvas.height = Math.max(1, Math.round(canvas.clientHeight * dots)); };
  const lies = (shape = now.shape) => { const r = place(W / dots, H / dots, shape); return [r.x, r.y, r.w, r.h].map(v => Math.round(v * dots)); }; // whole pixels: the map is drawn at the size it is shown, and stays sharp
  const painter = shader(canvas), g = painter ? null : canvas.getContext('2d');
  let began = 0, span = 1, from = [0, 0], frame = 0, until = 0;
  const draw = () => {
    const t = performance.now(), r = lies();
    if (painter) painter(now, { W, H, dots, rect: r, from: from.map(v => v * dots), gone: span ? (t - began) / 1000 : 1e3, span: span || 1, calm: span ? 1 : 0, waited: wait ? (t - wait) / 1000 : 0, waiting: wait ? Math.min(1, (t - wait) / 500) : 0 });
    else if (g) { g.fillStyle = `rgb(${now.sea})`; g.fillRect(0, 0, W, H); if (now.map) g.drawImage(now.map, r[0], r[1], r[2], r[3]); }
  };
  const run = () => { window.cancelAnimationFrame(frame); const step = () => { draw(); if (painter && (wait || performance.now() < until)) frame = window.requestAnimationFrame(step); }; step(); };
  measure(); new ResizeObserver((_, o) => { if (end.signal.aborted) { o.disconnect(); return; } if (Math.round(canvas.clientWidth * dots) !== W || Math.round(canvas.clientHeight * dots) !== H || dots !== Math.min(devicePixelRatio || 1, 2)) { measure(); if (!wait) span = 0; run(); } }).observe(canvas);
  return {
    /** The size in pixels at which a map is shown, and how many of them there are to a point of the page. */
    size(shape?: number) { const [, , w, h] = lies(shape); return { w, h, dots }; },
    /** Where a place on the map, as shares of its width and height, lies on the page. */
    at(x: number, y: number, shape?: number) { const r = place(W / dots, H / dots, shape); return [r.x + x * r.w, r.y + y * r.h]; },
    /** Shows something else, from a place on the page outward. Done when it is all there. */
    to(scene: Scene, at: number[], seconds: number): Promise<void> {
      if (still) seconds = 0; if (seconds && painter) { draw(); painter.keep(); } wait = 0; now = scene; from = at; span = seconds; painter?.load(scene.map); began = performance.now(); until = began + (seconds + TAIL) * 1000; run();
      return new Promise(done => window.setTimeout(done, seconds * 1000)); // by the clock: a hidden page is given no frames
    },
    /** Swells keep coming, until the next thing is shown. */
    ripple() { if (still) return; wait = performance.now(); run(); },
    dispose() { end.abort(); window.cancelAnimationFrame(frame); wait = until = 0; painter?.end(); },
  };
}

interface Moment { W: number; H: number; dots: number; rect: number[]; from: number[]; gone: number; span: number; calm: number; waited: number; waiting: number }
/** Null where there is no WebGL 2: then the maps are shown without a ripple. */
function shader(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: false }); if (!g) return null;
  const P = g.createProgram(); for (const [kind, text] of [[g.VERTEX_SHADER, VERTEX], [g.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = g.createShader(kind); g.shaderSource(s, text); g.compileShader(s); g.attachShader(P, s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) || 'shader'); }
  g.linkProgram(P); g.useProgram(P); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const a = g.getAttribLocation(P, 'at'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  const u = (name: string) => g.getUniformLocation(P, name), U = Object.fromEntries(['size', 'from', 'rect', 'sea', 'cells', 'was', 'map', 'has', 'dots', 'reach', 'pace', 'gone', 'calm', 'waited', 'waiting'].map(n => [n, u(n)]));
  [U.was, U.map].forEach((at, i) => { g.uniform1i(at, i); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); });
  const paint = ({ sea, map, cells }: Scene, m: Moment) => {
    const reach = Math.max(...[0, m.W].flatMap(x => [0, m.H].map(y => Math.hypot(x - m.from[0], y - m.from[1])))), [x, y, w, h] = m.rect; g.viewport(0, 0, m.W, m.H);
    g.uniform2f(U.size, m.W, m.H); g.uniform2f(U.from, m.from[0], m.from[1]); g.uniform4f(U.rect, x, y, w, h); g.uniform3f(U.sea, sea[0] / 255, sea[1] / 255, sea[2] / 255);
    if (cells) g.uniform4f(U.cells, cells.wide * (cells.flat ? h : w), x + cells.x * w, y + cells.y * h, +!!cells.flat); else g.uniform4f(U.cells, BIG * m.dots, m.W / 2, m.H / 2, 0);
    for (const [k, v] of Object.entries({ has: map ? cells ? 1.001 : 1 : 0, dots: m.dots, reach, pace: reach * 1.35 / m.span, gone: m.gone, calm: m.calm, waited: m.waited, waiting: m.waiting })) g.uniform1f(U[k], v);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
  return Object.assign(paint, {
    /** What is on the screen this moment becomes what the next thing covers. Right after painting. */
    keep() { g.activeTexture(g.TEXTURE0); g.copyTexImage2D(g.TEXTURE_2D, 0, g.RGB, 0, 0, canvas.width, canvas.height, 0); },
    load(map?: HTMLCanvasElement) { if (!map) return; g.activeTexture(g.TEXTURE1); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, map); },
    end() { g.getExtension('WEBGL_lose_context')?.loseContext(); },
  });
}
