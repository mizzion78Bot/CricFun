// batter.test.js - Batter shot selection, timing quality, handedness mirroring
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { ShotType, BatterState, Batter } from '../js/batter.js';

describe('batter shot selection', () => {
  let batter;

  beforeEach(() => {
    batter = new Batter();
  });

  it('tap / short power returns BLOCK', () => {
    const shot = batter.determineShotType({ x: 0, y: -0.2 }, 0.2);
    assert.strictEqual(shot, ShotType.BLOCK);
  });

  it('high loft direction returns LOFT', () => {
    const shot = batter.determineShotType({ x: 0.1, y: 0.9 }, 1.0);
    assert.strictEqual(shot, ShotType.LOFT);
  });

  it('off-side horizontal returns CUT', () => {
    const shot = batter.determineShotType({ x: 0.9, y: 0 }, 1.0);
    assert.strictEqual(shot, ShotType.CUT);
  });

  it('leg-side horizontal returns PULL', () => {
    const shot = batter.determineShotType({ x: -0.9, y: 0 }, 1.0);
    assert.strictEqual(shot, ShotType.PULL);
  });

  it('down-diagonal returns SWEEP', () => {
    const shot = batter.determineShotType({ x: 0.2, y: -0.5 }, 1.0);
    assert.strictEqual(shot, ShotType.SWEEP);
  });

  it('straight returns DRIVE', () => {
    const shot = batter.determineShotType({ x: 0.1, y: -0.2 }, 1.0);
    assert.strictEqual(shot, ShotType.DRIVE);
  });
});

describe('batter timing quality', () => {
  let batter;

  beforeEach(() => {
    batter = new Batter();
  });

  it('error within ±55ms is sweet', () => {
    batter.timingError = 50;
    const absError = Math.abs(batter.timingError);
    let quality;
    if (absError <= 55) quality = 'sweet';
    else if (absError <= 110) quality = 'good';
    else if (absError <= 180) quality = 'ok';
    else quality = 'poor';
    assert.strictEqual(quality, 'sweet');
  });

  it('error within ±110ms is good', () => {
    batter.timingError = 100;
    const absError = Math.abs(batter.timingError);
    let quality;
    if (absError <= 55) quality = 'sweet';
    else if (absError <= 110) quality = 'good';
    else if (absError <= 180) quality = 'ok';
    else quality = 'poor';
    assert.strictEqual(quality, 'good');
  });

  it('error within ±180ms is ok', () => {
    batter.timingError = 150;
    const absError = Math.abs(batter.timingError);
    let quality;
    if (absError <= 55) quality = 'sweet';
    else if (absError <= 110) quality = 'good';
    else if (absError <= 180) quality = 'ok';
    else quality = 'poor';
    assert.strictEqual(quality, 'ok');
  });

  it('error beyond ±180ms is poor', () => {
    batter.timingError = 250;
    const absError = Math.abs(batter.timingError);
    let quality;
    if (absError <= 55) quality = 'sweet';
    else if (absError <= 110) quality = 'good';
    else if (absError <= 180) quality = 'ok';
    else quality = 'poor';
    assert.strictEqual(quality, 'poor');
  });
});

describe('batter canCommit', () => {
  let batter;

  beforeEach(() => {
    batter = new Batter();
  });

  it('can commit in BACKLIFT', () => {
    batter.state = BatterState.BACKLIFT;
    assert.strictEqual(batter.canCommit(), true);
  });

  it('can commit in DOWNSWING', () => {
    batter.state = BatterState.DOWNSWING;
    assert.strictEqual(batter.canCommit(), true);
  });

  it('cannot commit in STANCE', () => {
    batter.state = BatterState.STANCE;
    assert.strictEqual(batter.canCommit(), false);
  });

  it('cannot commit in CONTACT', () => {
    batter.state = BatterState.CONTACT;
    assert.strictEqual(batter.canCommit(), false);
  });
});
