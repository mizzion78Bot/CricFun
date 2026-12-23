// bowlerControl.test.js
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { BowlerControl } from '../js/bowlerControl.js';

describe('BowlerControl.release', () => {
  it('releasing exactly at the ideal window yields sweet accuracy and near-zero error', () => {
    const bc = new BowlerControl();
    bc.startAim(0, 0, 1000);
    const result = bc.release(0, 0, 1000 + bc.releaseWindowMs);
    assert.strictEqual(result.quality, 'sweet');
    assert.strictEqual(result.accuracy, 1.0);
  });

  it('releasing well outside the window yields a miss and low accuracy', () => {
    const bc = new BowlerControl();
    bc.startAim(0, 0, 1000);
    const result = bc.release(0, 0, 1000 + bc.releaseWindowMs + 400);
    assert.strictEqual(result.quality, 'miss');
    assert.ok(result.accuracy < 0.3);
  });

  it('maps rightward drag to positive (off-side) line, capped at 1', () => {
    const bc = new BowlerControl();
    bc.startAim(0, 0, 1000);
    const result = bc.release(500, 0, 1000 + bc.releaseWindowMs);
    assert.strictEqual(result.line, 1);
  });

  it('maps upward drag (negative dy) to a fuller length, capped at 1', () => {
    const bc = new BowlerControl();
    bc.startAim(0, 0, 1000);
    const result = bc.release(0, -500, 1000 + bc.releaseWindowMs);
    assert.strictEqual(result.length, 1);
  });

  it('clears active state after release', () => {
    const bc = new BowlerControl();
    bc.startAim(0, 0, 1000);
    assert.strictEqual(bc.active, true);
    bc.release(0, 0, 1000 + bc.releaseWindowMs);
    assert.strictEqual(bc.active, false);
  });
});
