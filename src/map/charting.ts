// The order in which land is charted. Each new sheet of land is matched to those already there, so the same sheets in another order are other land.

/** What the queue needs of the map. charted: whether a sheet is there. chart: makes one, or throws. after: it is there now. failed: it is not, and all others wait for it. */
export interface Chart { charted(k: string): boolean; chart(k: string): Promise<void>; after(k: string): void; failed(k: string): void }

/** The sheets still to be made, one after another. Those saved with the journey come first and as they were saved, whatever is asked for meanwhile. */
export class Charting {
  readonly jobs: string[]; private begun = false; private busy = false; private halted = false;
  constructor(saved: string[], private map: Chart) { this.jobs = [...saved]; }
  /** Whether the first sheet of jobs has failed. It keeps its place, and nothing is made ahead of it, until retry(). */
  get stuck() { return this.halted; }
  /** One more sheet, after all others. Nothing is made before the first run(). */
  ask(k: string) { if (this.jobs.includes(k) || this.map.charted(k)) return; this.jobs.push(k); if (this.begun) void this.run(); }
  /** Goes on with the sheet that failed. */
  retry() { this.halted = false; return this.run(); }
  /** Makes all that was asked for. Called again meanwhile it does nothing: two at once would make a sheet twice and leave out the next. */
  async run() {
    this.begun = true; if (this.busy || this.halted) return; this.busy = true;
    while (this.jobs.length && !this.halted) {
      const k = this.jobs[0]; try { if (!this.map.charted(k)) await this.map.chart(k); } catch (e) { console.error(e); this.halted = true; }
      try { if (this.halted) this.map.failed(k); else { this.jobs.shift(); this.map.after(k); } } catch (e) { console.error(e); } // what is shown of it must not hold up the rest
    }
    this.busy = false;
  }
}
