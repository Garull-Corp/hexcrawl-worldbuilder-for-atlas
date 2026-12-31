// Towns are built in slices: the page must get its turns, and the wait for the graphics card must end whatever becomes of the card.
import { describe, expect, it, vi } from 'vitest';
import { drained, slices } from '../src/map/slices';

vi.stubGlobal('window', globalThis);
const spin = (ms: number) => { const t = performance.now(); while (performance.now() - t < ms); };
const card = (over: Record<string, unknown>) => { let marks = 0; return { SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, flush() {}, isContextLost: () => false, fenceSync: () => (marks++, {}), deleteSync: () => { marks--; }, getSyncParameter: () => 0, marks: () => marks, ...over } as unknown as WebGL2RenderingContext & { marks(): number }; };

describe('slices', () => {
  it('go straight on while there is time left', () => { const breath = slices(1000); expect(breath()).toBeUndefined(); breath.done(); });
  it('stop for the page whenever the time is up, in long work', async () => { // that a browser does draw in between was measured in one: Node takes such messages in one go
    const breath = slices(5); let stops = 0; for (let i = 0; i < 12; i++) { spin(6); const stop = breath(); if (stop !== undefined) stops++; await stop; } breath.done(); expect(stops).toBe(12);
  });
  it('begin anew after each turn', async () => { const breath = slices(40); spin(45); expect(breath()).toBeInstanceOf(Promise); await new Promise(r => setTimeout(r, 5)); expect(breath()).toBeUndefined(); breath.done(); });
});

describe('waiting for the graphics card', () => {
  it('ends when the card is done', async () => { let asked = 0; const gl = card({ getSyncParameter: () => ++asked < 4 ? 0 : 3 }); await drained(gl); expect(asked).toBe(4); expect(gl.marks()).toBe(0); });
  it('ends when the map was closed meanwhile', async () => { let lost = false; const gl = card({ isContextLost: () => lost }); setTimeout(() => { lost = true; }, 20); await drained(gl); expect(gl.marks()).toBe(0); });
  it('ends after a while with a card that never answers', async () => { const gl = card({}); await drained(gl, 40); expect(gl.marks()).toBe(0); });
  it('does without a mark where none is given', async () => { await drained(card({ fenceSync: (): null => null })); });
});
