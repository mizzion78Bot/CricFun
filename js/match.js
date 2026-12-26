// match.js - Two-innings match wrapper (bat then bowl), single result (pure logic)

// AI batter difficulty scales with how many runs the player scored batting,
// per the v2 design plan: a bigger total makes the AI chase more aggressive
// and dangerous, a small total makes it nervous and error-prone.
export const AI_PAR_TOTAL = 24;

export function aiDifficultyFromRuns(runs, target) {
  if (!target || target <= 0) return 0.3;
  const ratio = runs / target;
  return Math.max(0.15, Math.min(0.95, ratio));
}

export const MatchPhase = {
  BATTING: 'batting',
  BOWLING: 'bowling',
  RESULT: 'result',
};

export class Match {
  constructor() {
    this.phase = MatchPhase.BATTING;
    this.playerBatRuns = 0;
    this.playerBatWkts = 0;
    this.aiBatRuns = 0;
    this.aiBatWkts = 0;
    this.ballsLeft = 0; // balls the AI had left when its innings ended
    this.target = 0; // what the AI must chase, set once the player's innings ends
  }

  endBattingInnings(runsScored, wicketsLost) {
    this.playerBatRuns = runsScored;
    this.playerBatWkts = wicketsLost;
    this.target = runsScored + 1; // defend what you set, +1 to win outright
    this.phase = MatchPhase.BOWLING;
  }

  endBowlingInnings(aiRuns, aiWkts, ballsLeft = 0) {
    this.ballsLeft = ballsLeft;
    this.aiBatRuns = aiRuns;
    this.aiBatWkts = aiWkts;
    this.phase = MatchPhase.RESULT;
  }

  // Scores level: nobody wins
  tied() {
    return this.aiBatRuns === this.target - 1;
  }

  // true = player successfully defended the total
  playerWon() {
    return this.aiBatRuns < this.target - 1;
  }

  resultSummary() {
    const won = this.playerWon();
    const tied = this.tied();
    const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const margin = tied ? 'Scores level'
      : won ? `You defended it by ${count(this.target - 1 - this.aiBatRuns, 'run')}`
      : `Chased down with ${count(this.ballsLeft, 'ball')} to spare`;
    return {
      won,
      tied,
      margin,
      playerBatRuns: this.playerBatRuns,
      playerBatWkts: this.playerBatWkts,
      aiBatRuns: this.aiBatRuns,
      aiBatWkts: this.aiBatWkts,
      target: this.target,
    };
  }
}

// Complete one legal ball (a wide adds a run but not a ball), independent of UI.
export function advanceInnings(state, match) {
  const balls=state.balls+(state.wide?0:1);
  const finished=state.wkts>=state.maxWickets || balls>=state.maxBalls || state.runs>=state.target;
  if(!finished)return {kind:'next',balls};
  if(state.gameMode==='match') {
    if(state.innings==='bat') {
      match.endBattingInnings(state.runs,state.wkts);
      return {kind:'break',balls,target:match.target};
    }
    match.endBowlingInnings(state.runs,state.wkts,state.maxBalls-balls);
    return {kind:'match-result',balls,summary:match.resultSummary()};
  }
  return {kind:'chase-result',balls,won:state.runs>=state.target};
}
