// aiBatter.js - AI opponent batting decision model (pure logic)
// Produces a swing decision that is fed straight into the existing Batter
// class (commitSwing + contact grading), so boundary/catch/wicket physics
// are reused unchanged from the player's batting mode.

// difficulty: 0 (nervous) .. 1 (aggressive) - scales with how many runs the
// player scored in their own batting innings (higher score batting -> harder
// AI chase), per the match-design plan.
//
// delivery: { deliveryType, line, onStumps, repeats, paceChanged, speed }. Only
// deliveryType is required. line = x at the stumps (+ = off side of a right-hander),
// repeats = how many balls in a row have been this type.
// pressure: 0 (runs needed slowly) .. 1 (must hit boundaries).
export function decideSwing(delivery, difficulty, rng, pressure = 0) {
  const { deliveryType: type, line = 0, onStumps = false, repeats = 0, paceChanged = false, speed = 28 } = delivery || {};

  // A very nervous AI sometimes leaves tentative deliveries alone, same as a real
  // batter easing in. Nobody leaves a ball that is hitting the stumps.
  let swingChance = 0.55 + difficulty * 0.35 + pressure * 0.2;
  if (onStumps) swingChance = 0.97;
  else if (Math.abs(line) > 0.55) swingChance *= 0.7;
  if (rng() >= swingChance) {
    return { swing: false, direction: { x: 0, y: 0 }, power: 0, timingErrorMs: 0 };
  }

  // Timing error shrinks (gets better) as difficulty rises, and widens for
  // genuinely tough deliveries (yorker/bouncer/spin), mirroring real
  // batting difficulty against varied bowling.
  const deliveryDifficulty = {
    full_toss: -45, long_hop: -40, half_volley: -30, stock: 0, slower: 10,
    inswing: 25, outswing: 25, off_spin: 15, leg_spin: 15,
    yorker: 45, bouncer: 35,
  }[type] ?? 0;
  const surprise = (paceChanged ? 20 : 0) - Math.min(repeats, 3) * 18; // it learns a repeated ball
  const spreadMs = Math.max(25, 105 - difficulty * 45 + deliveryDifficulty + surprise + (speed - 28) * 2);
  // Box-Muller: a bell-shaped error instead of uniform noise.
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  const timingErrorMs = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * spreadMs;

  // Shot: directions and powers are the same as a player's swipe (see batter.js).
  const easy = deliveryDifficulty <= -30;
  const attack = (0.1 + difficulty * 0.25 + pressure * 0.35) * (easy ? 1.6 : type === 'yorker' ? 0.4 : 1);
  const defend = easy ? 0 : Math.max(0, 0.35 - difficulty * 0.2 - pressure * 0.35);
  const choice = rng();
  const angle = (rng() - 0.5) * 1.3 + (Math.abs(line) > 0.15 ? Math.sign(line) * 0.2 : 0);
  const straight = { x: Math.sin(angle), y: Math.cos(angle) };
  const effort = rng();
  let direction = straight, power;
  if (choice < attack) {
    direction = { x: straight.x * 0.8, y: 1 }; // over the top
    power = 0.6 + 0.4 * effort;
  } else if (choice > 1 - defend) {
    direction = { x: 0, y: 1 };
    power = 0.2;
  } else if (type === 'bouncer' || type === 'long_hop' || Math.abs(line) > 0.3) {
    direction = { x: line > 0.15 ? 1 : -1, y: 0 }; // cut or pull
    power = 0.35 + 0.45 * effort;
  } else {
    power = 0.35 + 0.24 * effort; // along the ground
  }
  return { swing: true, direction, power, timingErrorMs };
}
