// contact.test.js - From a finished swing to the ball leaving the bat
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { Batter, ShotType } from '../js/batter.js';
import { CFG, exitVelocity } from '../js/physics.js';

const BALL = { x: 0, y: 1, z: CFG.contactZ };
const INCOMING = { x: 0, y: -1, z: 25 };

// Swings so that the bat arrives errorMs after the ball does.
function swing(direction, { errorMs = 0, power = 0.8, hand = 'right' } = {}) {
  const batter = new Batter(hand);
  batter.startBacklift(0);
  batter.commitSwing(direction, power, 1);
  const ideal = 1 + 0.12 - errorMs / 1000;
  for (let i = 0; i < 10; i++) batter.update(1 / 60, BALL, ideal);
  return batter;
}

describe('a graded swing always reaches the game', () => {
  for (const [errorMs, quality] of [[0, 'sweet'], [80, 'good'], [-80, 'good'], [150, 'ok'], [-150, 'ok'], [250, 'miss']]) {
    it(`${errorMs} ms is handed over once as ${quality}`, () => {
      const batter = swing({ x: 0, y: 1 }, { errorMs });
      assert.strictEqual(batter.takeContact()?.quality, quality);
      assert.strictEqual(batter.takeContact(), null);
    });
  }
});

describe('shot direction', () => {
  for (const hand of ['right', 'left']) {
    it(`goes where a ${hand}-hander swiped`, () => {
      assert.ok(swing({ x: 0, y: 1 }, { hand }).shotDirection().z < -0.8);
      assert.ok(swing({ x: 1, y: 0 }, { hand }).shotDirection().x > 0.9);
      assert.ok(swing({ x: -1, y: 0 }, { hand }).shotDirection().x < -0.9);
      assert.ok(swing({ x: 0.7, y: -0.7 }, { hand }).shotDirection().z > 0.5);
    });
  }

  it('early goes to leg and late goes to off, mirrored for left-handers', () => {
    const x = (errorMs, hand) => swing({ x: 0, y: 1 }, { errorMs, hand }).shotDirection().x;
    assert.ok(x(-100, 'right') < 0 && x(100, 'right') > 0);
    assert.ok(x(-100, 'left') > 0 && x(100, 'left') < 0);
  });

  it('a long upward swipe is lofted and a short one stays down', () => {
    assert.strictEqual(swing({ x: 0, y: 1 }, { power: 0.9 }).shotType, ShotType.LOFT);
    assert.strictEqual(swing({ x: 0, y: 1 }, { power: 0.4 }).shotType, ShotType.DRIVE);
  });
});

describe('exit velocity', () => {
  const speed = (options) => {
    const v = exitVelocity(swing({ x: 0, y: 1 }, options).getBatFace(), INCOMING);
    return Math.hypot(v.x, v.y, v.z);
  };

  it('is a real number that grows with timing and power', () => {
    assert.ok(Number.isFinite(speed()));
    assert.ok(speed({ errorMs: 0 }) > speed({ errorMs: 80 }));
    assert.ok(speed({ errorMs: 80 }) > speed({ errorMs: 150 }));
    assert.ok(speed({ power: 1 }) > speed({ power: 0.5 }));
  });
});
