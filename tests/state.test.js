// state.test.js - Central game state transitions and rules
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';

// Mock localStorage before importing state.js (which reads it at module load)
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
  clear: () => {},
};

const { State, Phases } = await import('../js/state.js');

describe('State.resetMatch', () => {
  beforeEach(() => {
    State.runs = 99;
    State.wkts = 3;
    State.balls = 11;
    State.phase = Phases.OVER;
    State.deliveryIndex = 5;
  });

  it('resets runs, wickets, balls, phase, delivery index', () => {
    State.resetMatch();
    assert.strictEqual(State.runs, 0);
    assert.strictEqual(State.wkts, 0);
    assert.strictEqual(State.balls, 0);
    assert.strictEqual(State.phase, 'menu');
    assert.strictEqual(State.deliveryIndex, 0);
  });
});

describe('State.addRuns', () => {
  beforeEach(() => {
    State.runs = 0;
    State.best = 0;
  });

  it('adds runs and updates best when exceeded', () => {
    State.addRuns(24);
    assert.strictEqual(State.runs, 24);
    assert.strictEqual(State.best, 24);
  });

  it('does not lower best on lower score', () => {
    State.best = 50;
    State.addRuns(24);
    assert.strictEqual(State.best, 50);
  });
});

describe('State.addWicket', () => {
  beforeEach(() => { State.wkts = 0; });

  it('increments wickets', () => {
    State.addWicket();
    State.addWicket();
    assert.strictEqual(State.wkts, 2);
  });
});

describe('State.isOver', () => {
  beforeEach(() => {
    State.wkts = 0;
    State.balls = 0;
    State.maxWickets = 3;
    State.maxBalls = 12;
  });

  it('is over when wickets exhausted', () => {
    State.wkts = 3;
    assert.strictEqual(State.isOver(), true);
  });

  it('is over when balls exhausted', () => {
    State.balls = 12;
    assert.strictEqual(State.isOver(), true);
  });

  it('is not over mid-innings', () => {
    State.wkts = 1; State.balls = 4;
    assert.strictEqual(State.isOver(), false);
  });
});

describe('State.isWin', () => {
  beforeEach(() => { State.target = 24; });

  it('is win when runs meet target', () => {
    State.runs = 24;
    assert.strictEqual(State.isWin(), true);
  });

  it('is not win below target', () => {
    State.runs = 23;
    assert.strictEqual(State.isWin(), false);
  });
});

describe('State.requiredRate', () => {
  beforeEach(() => {
    State.target = 24;
    State.maxBalls = 12;
  });

  it('returns null when no balls remain', () => {
    State.balls = 12;
    State.runs = 10;
    assert.strictEqual(State.requiredRate(), null);
  });

  it('computes runs-per-over needed from runs remaining and balls remaining', () => {
    State.balls = 6;
    State.runs = 12;
    // 12 runs needed off 6 balls = rate of 12
    assert.strictEqual(State.requiredRate(), 12);
  });

  it('treats a met target as zero required rate', () => {
    State.balls = 6;
    State.runs = 30;
    assert.strictEqual(State.requiredRate(), 0);
  });
});

describe('State.stakesTier', () => {
  beforeEach(() => {
    State.target = 24;
    State.maxBalls = 12;
  });

  it('is cruising (0) well below the target with balls in hand', () => {
    State.balls = 2;
    State.runs = 14; // 10 needed off 10 balls = rate 6
    assert.strictEqual(State.stakesTier(), 0);
  });

  it('is under pressure (1) once required rate reaches 9', () => {
    State.balls = 6;
    State.runs = 15; // 9 needed off 6 = rate 9
    assert.strictEqual(State.stakesTier(), 1);
  });

  it('is must-attack (2) once required rate reaches 12', () => {
    State.balls = 6;
    State.runs = 12; // 12 needed off 6 = rate 12
    assert.strictEqual(State.stakesTier(), 2);
  });

  it('is last-ball tension (3) with 2 or fewer balls left regardless of rate', () => {
    State.balls = 10;
    State.runs = 23; // only 1 run needed, trivial rate
    assert.strictEqual(State.stakesTier(), 3);
  });
});
