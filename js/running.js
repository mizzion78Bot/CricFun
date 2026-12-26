// The race between the runners and the throw. Pure logic, shared by both sides.
export const RUN = {
  start: 0.25,    // s after contact before the call
  first: 2.6,     // s for the first run
  next: 2.75,     // s for each later run, including the turn
  gather: 0.45,   // s for a fielder to pick up and set
  throwSpeed: 27, // m/s
  sure: 0.4,      // s in hand that anyone would call safe
  chance: -0.3,   // s behind at which a run is still worth thinking about
  max: 3,
};
export const ENDS = {striker: -1.22, bowler: -18.9};

export function runTime(n) { return RUN.start + RUN.first + (n - 1) * RUN.next; }
// A throw goes to the end the running batters are heading for.
export function throwArrival(pickupTime, spot, run) {
  const z = run % 2 ? ENDS.bowler : ENDS.striker;
  const near = Math.min(Math.hypot(spot.x, spot.z - z), Math.hypot(spot.x, spot.z - (run % 2 ? ENDS.striker : ENDS.bowler)) + 1.5);
  return pickupTime + RUN.gather + near / RUN.throwSpeed;
}
export function margin(pickup, run) { return throwArrival(pickup.time, pickup.spot, run) - runTime(run); }

// What a sensible pair would do. choice = the first run that needs a decision.
export function planRuns(pickup) {
  let safe = 0, choice = null;
  for (let run = 1; run <= RUN.max; run++) {
    const left = margin(pickup, run);
    if (left >= RUN.sure) { safe = run; continue; }
    if (left >= RUN.chance) choice = run;
    break;
  }
  return {safe, choice, sign: choice === null ? 'no' : margin(pickup, choice) > 0.12 ? 'yes' : margin(pickup, choice) > -0.05 ? 'wait' : 'no'};
}
// attempted = how many runs the pair set off for.
export function resolveRuns(pickup, attempted, needed = Infinity) {
  for (let run = 1; run <= attempted; run++) {
    if (margin(pickup, run) < 0) return {runs: run - 1, runOut: true, end: run % 2 ? 'bowler' : 'striker', time: throwArrival(pickup.time, pickup.spot, run), close: true};
    if (run >= needed) return {runs: run, runOut: false, time: runTime(run), won: true, close: false};
  }
  return {runs: attempted, runOut: false, time: attempted ? runTime(attempted) : pickup.time + 0.3, close: attempted > 0 && margin(pickup, attempted) < 0.18};
}
// Where the pair are, 0..1 along run number `run`, at time t after contact.
export function runnerAt(t, attempted) {
  if (attempted < 1 || t <= RUN.start) return {run: attempted ? 1 : 0, progress: 0, completed: 0};
  for (let run = 1; run <= attempted; run++) {
    if (t < runTime(run)) {
      const from = run === 1 ? RUN.start : runTime(run - 1);
      const p = (t - from) / (runTime(run) - from);
      return {run, progress: p * p * (3 - 2 * p) * 0.35 + p * 0.65, completed: run - 1};
    }
  }
  return {run: attempted, progress: 1, completed: attempted};
}
// The computer takes safe runs and gambles more as the pressure grows.
export function computerRuns(plan, rng, pressure = 0) {
  if (plan.choice === null) return plan.safe;
  const chance = {yes: 0.75, wait: 0.35, no: 0.06}[plan.sign] + pressure * 0.2;
  return rng() < chance ? plan.choice : plan.safe;
}

// One ball's worth of calling. 'help' takes the safe runs and only asks about a real
// choice; 'manual' asks about every run; 'auto' is the computer, already decided.
export const ASK_SECONDS = 0.45; // of game time; the game slows down while you choose
export class RunningCall {
  constructor(pickup, {mode = 'help', runs = null} = {}) {
    this.pickup = pickup; this.mode = mode; this.plan = planRuns(pickup);
    this.attempted = mode === 'manual' ? 0 : runs ?? this.plan.safe;
    this.asking = null; this.closed = mode === 'auto';
  }
  // The next run worth asking about, or null.
  candidate() {
    if (this.closed) return null;
    const next = this.attempted + 1;
    if (next > RUN.max) return null;
    if (this.mode === 'help') return next === this.plan.choice ? next : null;
    return margin(this.pickup, next) > -1 ? next : null;
  }
  askTime(run) { return run === 1 ? 0.12 : runTime(run - 1) - 0.6; }
  sign(run) { const left = margin(this.pickup, run); return left > 0.12 ? 'yes' : left > -0.05 ? 'wait' : 'no'; }
  update(t) {
    const run = this.candidate();
    if (run === null) { this.asking = null; return; }
    if (t >= this.askTime(run) + ASK_SECONDS) { this.answer(false); return; } // no answer means stay
    this.asking = t >= this.askTime(run) ? run : null;
  }
  answer(go) {
    if (this.closed) return;
    const run = this.asking ?? this.candidate();
    if (go && run) this.attempted = run; else this.closed = true;
    this.asking = null;
  }
  settled() { return this.candidate() === null; }
  result(needed = Infinity) { return resolveRuns(this.pickup, this.attempted, needed); }
}
