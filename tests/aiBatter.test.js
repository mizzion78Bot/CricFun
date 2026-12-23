// aiBatter.test.js
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { decideSwing } from '../js/aiBatter.js';

function seededRng(seed) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

describe('aiBatter.decideSwing', () => {
  it('swings more often at higher difficulty, averaged over many trials', () => {
    function swingRate(difficulty, trials = 300) {
      let swings = 0;
      for (let i = 0; i < trials; i++) {
        const rng = seededRng(i + 1);
        const d = decideSwing({ deliveryType: 'stock' }, difficulty, rng);
        if (d.swing) swings++;
      }
      return swings / trials;
    }
    const low = swingRate(0.1);
    const high = swingRate(0.9);
    assert.ok(high >= low, `high-difficulty swing rate (${high}) should be >= low (${low})`);
  });

  it('non-swings have zero power and no direction', () => {
    const rng = () => 0.99; // forces the swing-chance check to fail for low difficulty
    const d = decideSwing({ deliveryType: 'stock' }, 0, rng);
    assert.strictEqual(d.swing, false);
    assert.strictEqual(d.power, 0);
  });

  it('timing error spread narrows (gets better) as difficulty rises', () => {
    function avgAbsError(difficulty, trials = 200) {
      let total = 0, count = 0;
      for (let i = 0; i < trials; i++) {
        const rng = seededRng(i + 1000);
        const d = decideSwing({ deliveryType: 'stock' }, difficulty, rng);
        if (d.swing) { total += Math.abs(d.timingErrorMs); count++; }
      }
      return count ? total / count : 0;
    }
    const sloppy = avgAbsError(0.1);
    const sharp = avgAbsError(0.9);
    assert.ok(sharp <= sloppy, `sharp AI avg error (${sharp}) should be <= sloppy (${sloppy})`);
  });

  it('tougher deliveries (yorker) produce larger average timing error than easy ones (full toss) at equal difficulty', () => {
    function avgAbsError(deliveryType, trials = 200) {
      let total = 0, count = 0;
      for (let i = 0; i < trials; i++) {
        const rng = seededRng(i + 2000);
        const d = decideSwing({ deliveryType }, 0.5, rng);
        if (d.swing) { total += Math.abs(d.timingErrorMs); count++; }
      }
      return count ? total / count : 0;
    }
    const easy = avgAbsError('full_toss');
    const hard = avgAbsError('yorker');
    assert.ok(hard > easy, `yorker avg error (${hard}) should exceed full_toss (${easy})`);
  });
});
