// Where the runs went, one useful fact and one tip. Pure logic; the page draws it.
import {sideSign} from './sides.js';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export class InningsLog {
  constructor() { this.balls = []; }
  add(ball) { this.balls.push({runs: 0, wicket: false, x: 0, z: 0, ...ball}); }
  get runs() { return this.balls.reduce((n, b) => n + b.runs, 0); }
  // Runs since the last wicket
  partnership() {
    let runs = 0, balls = 0;
    for (let i = this.balls.length - 1; i >= 0 && !this.balls[i].wicket; i--) { runs += this.balls[i].runs; balls += this.balls[i].wide ? 0 : 1; }
    return {runs, balls};
  }
  offSideRuns(hand) { return this.balls.filter(b => b.shot && b.x * sideSign(b.hand ?? hand) > 0).reduce((n, b) => n + b.runs, 0); }
  fact(hand = 'right') {
    const total = this.runs;
    if (!total) return 'Still looking for the first run.';
    const off = this.offSideRuns(hand), boundary = this.balls.filter(b => b.runs >= 4 && b.shot).reduce((n, b) => n + b.runs, 0);
    if (boundary * 2 > total) return `${boundary} of the ${plural(total, 'run')} came in boundaries.`;
    return off * 2 >= total ? `${off} of the ${plural(total, 'run')} came on the off side.` : `${total - off} of the ${plural(total, 'run')} came straight or to leg.`;
  }
  best() {
    const shots = this.balls.filter(b => b.shot && b.runs > 0);
    return shots.sort((a, b) => b.runs - a.runs || Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z))[0] || null;
  }
  tip() {
    const count = f => this.balls.filter(f).length;
    const ranked = [
      [count(b => b.how === 'run out') * 2, 'Your partner shakes their head when a run is too risky. Trust the sign.'],
      [count(b => b.tooFull), 'Keep the big leg-side swing for short balls. Drive the full ones.'],
      [count(b => b.awkward), 'Match the swipe to the line: wide balls to the off side, straight ones to leg.'],
      [count(b => b.quality === 'miss' && b.timingError < 0), 'You are often early. Wait until the ball is almost on you.'],
      [count(b => b.quality === 'miss' && b.timingError > 0), 'You are often late. Start your swipe a touch sooner.'],
      [count(b => b.how === 'caught') * 2, 'A smooth swipe keeps the ball down, away from the catchers.'],
      [count(b => b.how === 'bowled' || b.how === 'lbw'), 'A tap defends the straight balls you are unsure about.'],
    ].sort((a, b) => b[0] - a[0]);
    return ranked[0][0] ? ranked[0][1] : 'Good judgement. Try placing the ball wider of the fielders next time.';
  }
}
