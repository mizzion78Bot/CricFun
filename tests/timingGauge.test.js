// timingGauge.test.js
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { gradeTiming, accuracyFromGrade } from '../js/timingGauge.js';

describe('gradeTiming (shared bat/bowl timing window)', () => {
  it('grades sweet within ±55ms', () => {
    assert.strictEqual(gradeTiming(0), 'sweet');
    assert.strictEqual(gradeTiming(55), 'sweet');
    assert.strictEqual(gradeTiming(-55), 'sweet');
  });
  it('grades good within ±110ms', () => {
    assert.strictEqual(gradeTiming(100), 'good');
    assert.strictEqual(gradeTiming(110), 'good');
  });
  it('grades ok within ±180ms', () => {
    assert.strictEqual(gradeTiming(150), 'ok');
  });
  it('grades miss beyond ±180ms', () => {
    assert.strictEqual(gradeTiming(250), 'miss');
  });
});

describe('accuracyFromGrade', () => {
  it('is highest for sweet and lowest for miss, monotonic', () => {
    const sweet = accuracyFromGrade('sweet');
    const good = accuracyFromGrade('good');
    const ok = accuracyFromGrade('ok');
    const miss = accuracyFromGrade('miss');
    assert.ok(sweet > good);
    assert.ok(good > ok);
    assert.ok(ok > miss);
  });
});
