// One simulation clock. Rendering may be irregular; rules always tick at 120 Hz.
export const STEP = 1 / 120;
export class GameClock {
  constructor() { this.now = 0; this.accumulator = 0; this.freeze = 0; this.timers = []; this.id = 0; }
  after(seconds, fn) { const id = ++this.id; this.timers.push({ id, at: this.now + seconds, fn }); return id; }
  cancel(id) { this.timers = this.timers.filter(t => t.id !== id); }
  clear() { this.timers = []; }
  advance(seconds, step, paused = false) {
    if (paused) { this.accumulator = 0; return; }
    this.accumulator += Math.max(0, seconds);
    while (this.accumulator + 1e-10 >= STEP) {
      this.accumulator = Math.max(0, this.accumulator - STEP);
      if (this.freeze > 0) { this.freeze = Math.max(0, this.freeze - STEP); continue; }
      this.now += STEP;
      // Remove each timer just before calling it: callbacks may cancel other timers.
      for (const timer of [...this.timers]) {
        if (timer.at <= this.now + 1e-10 && this.timers.includes(timer)) {
          this.cancel(timer.id); timer.fn();
        }
      }
      step(STEP);
    }
  }
  get alpha() { return this.accumulator / STEP; }
}
