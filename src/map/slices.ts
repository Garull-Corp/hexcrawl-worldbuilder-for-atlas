// Long work done a little at a time, so that the page can draw and answer in between. No three.js.

/** Returns a function to await now and then within long work: it lets the page have a turn once this many milliseconds have gone by, and costs next to nothing before that. */
export const slices = (most = 16) => {
  const { port1, port2 } = new MessageChannel(); let since = performance.now(), go: () => void; // not a timer: those are held back, the more so in a window behind others
  port1.onmessage = () => { since = performance.now(); go(); };
  return Object.assign((): Promise<void> | undefined => performance.now() - since < most ? undefined : new Promise(r => { go = r; port2.postMessage(0); }), { done() { port1.close(); } });
};

/** Waits until the graphics card has finished all it was given. Asked outright, as three.js does when it first draws with a new shader, it would hold up the whole page for as long. */
export async function drained(gl: WebGL2RenderingContext, longest = 10_000) {
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); if (!mark) return; gl.flush();
  while (!gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t < longest) await new Promise(r => window.setTimeout(r, 8)); gl.deleteSync(mark);
}
