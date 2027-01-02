// How the hours go by on the 3D map, watched or skipped. It only shows them: what they bring is worked out elsewhere, so a skip changes nothing. No DOM and no three.js.

/** Every hour goes by at the same speed, by day and by night, on the road and in camp: milliseconds for each. */
export const HOUR = 250;
/** The most that one wait or rest takes to watch, in milliseconds. A longer one goes by faster. */
export const LONGEST = 10_000;
const LATE = 1500; // a window out of sight draws nothing: after this long past its time a stretch ends all the same

export interface Screen {
  /** Calls back at the next refresh, with the time. */
  onFrame: (f: (now: number) => void) => void;
  /** Calls back after so many milliseconds, drawn or not. Gives what calls it off. */
  later: (f: () => void, ms: number) => () => void;
  /** Shows the map at this hour. */
  light: (t: number) => void;
  /** Whether this device asks for no movement. Time then passes at once. */
  calm: boolean;
}

export class Passing {
  private skipping = false; private finish: (() => void) | null = null;
  constructor(private screen: Screen) {}
  /** To the end of all that is under way, at once. What comes after the next start() is watched again. */
  skip() { this.skipping = true; this.finish?.(); }
  /** A wait, a rest or a journey begins, or goes on after a question: it is watched until somebody skips it. */
  start() { this.skipping = false; }
  /** Lets the hours from one to another go by. each: how far along, from 0 to 1, and always 1 at the end. least and most: how long it takes at the least and at the most. */
  pass(from: number, to: number, each?: (k: number) => void, { least = 1, most = Infinity } = {}): Promise<void> | null {
    const { onFrame, later, light, calm } = this.screen; if (calm) return null;
    const show = (k: number) => { each?.(k); light(from + (to - from) * k); };
    if (this.skipping) { show(1); return new Promise(done => { const off = later(done, 50); onFrame(() => { off(); done(); }); }); } // a frame between two stretches, so that the page never stands still
    return new Promise(done => {
      const s = performance.now(), D = Math.min(most, Math.max(least, (to - from) * HOUR)); let over = false;
      const finish = () => { if (over) return; over = true; off(); this.finish = null; show(1); done(); }, off = later(finish, D + LATE);
      const f = (now: number) => { if (over) return; const k = Math.max(0, (now - s) / D); if (k >= 1) finish(); else { show(k); onFrame(f); } };
      this.finish = finish; onFrame(f);
    });
  }
}
