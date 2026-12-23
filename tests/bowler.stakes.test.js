// bowler.stakes.test.js - delivery selection shifts toward riskier deliveries under pressure
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { Bowler, DeliveryType } from '../js/bowler.js';

function seededRng(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

const RISKY = new Set([DeliveryType.YORKER, DeliveryType.BOUNCER, DeliveryType.OUTSWING, DeliveryType.INSWING]);

function riskyShare(stakesTier, trials = 400) {
  let risky = 0;
  for (let i = 0; i < trials; i++) {
    const bowler = new Bowler();
    const rng = seededRng(1000 + i);
    bowler.selectDelivery(10, rng, stakesTier); // ball 10 = post-mix phase
    if (RISKY.has(bowler.deliveryType)) risky++;
  }
  return risky / trials;
}

describe('Bowler.selectDelivery stakes ramp', () => {
  it('increases the share of risky deliveries as stakes tier rises', () => {
    const calm = riskyShare(0);
    const pressure = riskyShare(1);
    const attack = riskyShare(2);
    assert.ok(attack >= pressure, `attack share (${attack}) should be >= pressure share (${pressure})`);
    assert.ok(pressure >= calm, `pressure share (${pressure}) should be >= calm share (${calm})`);
    assert.ok(attack > calm, `attack share (${attack}) should exceed calm share (${calm})`);
  });

  it('bumps pace up at the highest stakes tier', () => {
    const bowler = new Bowler();
    const rng = seededRng(42);
    bowler.selectDelivery(10, rng, 0);
    const calmPace = bowler.pace;

    const bowler2 = new Bowler();
    const rng2 = seededRng(42);
    bowler2.selectDelivery(10, rng2, 2);
    const attackPace = bowler2.pace;

    assert.ok(attackPace >= calmPace, `attack pace (${attackPace}) should be >= calm pace (${calmPace})`);
  });
});
