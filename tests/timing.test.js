// timing.test.js - Timing window grades for swing contact
import { describe, it } from 'node:test';
import assert from 'node:assert';

// Timing windows per plan: sweet ±55, good ±110, poor ±180, beyond = miss
function gradeFromError(errorMs) {
  const abs = Math.abs(errorMs);
  if (abs <= 55) return 'sweet';
  if (abs <= 110) return 'good';
  if (abs <= 180) return 'ok';
  return 'poor';
}

describe('timing windows', () => {
  it('sweet spot ±55ms', () => {
    assert.strictEqual(gradeFromError(0), 'sweet');
    assert.strictEqual(gradeFromError(55), 'sweet');
    assert.strictEqual(gradeFromError(-55), 'sweet');
    assert.strictEqual(gradeFromError(56), 'good');
  });

  it('good ±110ms', () => {
    assert.strictEqual(gradeFromError(100), 'good');
    assert.strictEqual(gradeFromError(-100), 'good');
    assert.strictEqual(gradeFromError(110), 'good');
    assert.strictEqual(gradeFromError(111), 'ok');
  });

  it('ok ±180ms', () => {
    assert.strictEqual(gradeFromError(150), 'ok');
    assert.strictEqual(gradeFromError(-150), 'ok');
    assert.strictEqual(gradeFromError(180), 'ok');
    assert.strictEqual(gradeFromError(181), 'poor');
  });

  it('poor beyond ±180ms', () => {
    assert.strictEqual(gradeFromError(200), 'poor');
    assert.strictEqual(gradeFromError(-250), 'poor');
  });
});
