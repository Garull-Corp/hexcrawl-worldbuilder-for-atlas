// Keeps the map smooth on a slow device: it is drawn less sharply, a step at a time, while its frames take too long, and sharply again when there is time to spare. No DOM and no three.js.

/** How sharp each step is, as a share of the device's own resolution along one side. */
export const STEPS = [1, .85, .7, .6, .5];
const SLOW = 26, EASY = 19.5; // milliseconds from one frame to the next. Between the two nothing changes, so that the picture does not swing to and fro
const WAIT = 8, HOLD = 60, LONGEST = 1800; // in stretches of about a second: how long it must go easily before a step up, and how long to leave things be where less sharpness was no help

export class Quality {
  /** Which of STEPS counts now. */
  step = 0;
  private times: number[] = []; private fresh = true; private slow = 0; private easy = 0; private wait = WAIT; private hold = 0; private patience = HOLD;
  private tried: { step: number; ms: number } | null = null; // where the way down began, and how long a frame took there
  private risen = false; // the last step was one up, and may prove too much

  /** lowest: the last step that may be used. */
  constructor(private lowest = STEPS.length - 1) {}
  get scale() { return STEPS[this.step]; }

  /** What came before says nothing about what comes now: the map was hidden, or another place is shown. */
  rest() { this.times = []; this.fresh = true; this.slow = this.easy = 0; }
  /** Sharp again, as if nothing had been learned. */
  reset() { this.rest(); this.step = 0; this.wait = WAIT; this.hold = 0; this.patience = HOLD; this.tried = null; this.risen = false; }

  /** To be told of every frame how long after the last one it came. True if the map is to be drawn at another scale from now on. */
  feed(ms: number): boolean {
    if (ms > 1000) { this.rest(); return false; } // nobody was looking, or something else held the page up
    this.times.push(ms); if (this.times.length < 8 || this.times.reduce((a, b) => a + b) < 1000) return false;
    const all = this.times.sort((a, b) => a - b), kept = all.slice(0, all.length - Math.ceil(all.length / 10)); this.times = []; // a hitch now and then is not what this is about
    if (this.fresh) { this.fresh = false; return false; } // the first stretch goes to making the new pictures
    return this.judge(kept.reduce((a, b) => a + b) / kept.length);
  }

  private judge(ms: number): boolean {
    if (ms < EASY) {
      this.slow = this.hold = 0; this.tried = null; this.easy++;
      if (this.risen && this.easy >= 5) { this.risen = false; this.wait = WAIT; } // the step up has held
      if (!this.step || this.easy < this.wait) return false; this.risen = true; return this.go(this.step - 1);
    }
    this.easy = 0; if (ms <= SLOW) { this.slow = 0; return false; }
    if (this.hold) { this.hold--; return false; } if (++this.slow < 2) return false;
    if (this.risen) { this.risen = false; this.wait = Math.min(this.wait * 2, LONGEST); return this.go(this.step + 1); } // too soon: wait longer before the next try
    if (this.step < this.lowest) { this.tried ??= { step: this.step, ms }; return this.go(this.step + 1); }
    // As low as it goes and still slow. If that has not helped, the pixels are not what takes the time, and the map may as well be sharp.
    const from = this.tried; this.tried = null; this.slow = 0; this.hold = this.patience; if (!from || ms < from.ms * .9) return false;
    this.patience = Math.min(this.patience * 2, LONGEST); return this.go(from.step);
  }
  private go(step: number) { this.step = step; this.rest(); return true; }
}
