// match.js - Two-innings match wrapper (bat then bowl), single result (pure logic)

// AI batter difficulty scales with how many runs the player scored batting,
// per the v2 design plan: a bigger total makes the AI chase more aggressive
// and dangerous, a small total makes it nervous and error-prone.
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
    this.target = 0; // what the AI must chase, set once the player's innings ends
  }

  endBattingInnings(runsScored, wicketsLost) {
    this.playerBatRuns = runsScored;
    this.playerBatWkts = wicketsLost;
    this.target = runsScored + 1; // defend what you set, +1 to win outright
    this.phase = MatchPhase.BOWLING;
  }

  endBowlingInnings(aiRuns, aiWkts) {
    this.aiBatRuns = aiRuns;
    this.aiBatWkts = aiWkts;
    this.phase = MatchPhase.RESULT;
  }

  // true = player successfully defended the total (AI did not reach target)
  playerWon() {
    return this.aiBatRuns < this.target;
  }

  resultSummary() {
    const won = this.playerWon();
    const margin = won
      ? `defended by ${this.target - 1 - this.aiBatRuns} runs`
      : `chased down, lost by ${10 - this.aiBatWkts} wickets in hand`;
    return {
      won,
      margin,
      playerBatRuns: this.playerBatRuns,
      playerBatWkts: this.playerBatWkts,
      aiBatRuns: this.aiBatRuns,
      aiBatWkts: this.aiBatWkts,
      target: this.target,
    };
  }
}
