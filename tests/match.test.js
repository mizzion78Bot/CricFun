// match.test.js
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { Match, MatchPhase, aiDifficultyFromRuns } from '../js/match.js';

describe('aiDifficultyFromRuns', () => {
  it('is nervous (low) for a small target', () => {
    const d = aiDifficultyFromRuns(8, 40);
    assert.ok(d < 0.4);
  });
  it('is aggressive (high) when the player set a big total', () => {
    const d = aiDifficultyFromRuns(50, 40);
    assert.ok(d > 0.7);
  });
  it('is clamped between 0.15 and 0.95', () => {
    assert.ok(aiDifficultyFromRuns(0, 40) >= 0.15);
    assert.ok(aiDifficultyFromRuns(500, 40) <= 0.95);
  });
});

describe('Match two-innings flow', () => {
  it('starts in the batting phase', () => {
    const m = new Match();
    assert.strictEqual(m.phase, MatchPhase.BATTING);
  });

  it('moves to bowling after the batting innings ends, with target = runs + 1', () => {
    const m = new Match();
    m.endBattingInnings(32, 2);
    assert.strictEqual(m.phase, MatchPhase.BOWLING);
    assert.strictEqual(m.target, 33);
    assert.strictEqual(m.playerBatRuns, 32);
  });

  it('moves to result after the bowling innings ends', () => {
    const m = new Match();
    m.endBattingInnings(32, 2);
    m.endBowlingInnings(20, 3);
    assert.strictEqual(m.phase, MatchPhase.RESULT);
  });

  it('player wins by defending when AI falls short of target', () => {
    const m = new Match();
    m.endBattingInnings(32, 2); // target 33
    m.endBowlingInnings(28, 3);
    assert.strictEqual(m.playerWon(), true);
  });

  it('player loses when AI reaches the target', () => {
    const m = new Match();
    m.endBattingInnings(32, 2); // target 33
    m.endBowlingInnings(33, 1);
    assert.strictEqual(m.playerWon(), false);
  });

  it('resultSummary reports a consistent won flag and both innings scores', () => {
    const m = new Match();
    m.endBattingInnings(40, 1);
    m.endBowlingInnings(35, 4);
    const summary = m.resultSummary();
    assert.strictEqual(summary.won, true);
    assert.strictEqual(summary.playerBatRuns, 40);
    assert.strictEqual(summary.aiBatRuns, 35);
  });
});
