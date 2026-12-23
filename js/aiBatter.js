// aiBatter.js - AI opponent batting decision model (pure logic)
// Produces a swing decision that is fed straight into the existing Batter
// class (commitSwing + contact grading), so boundary/catch/wicket physics
// are reused unchanged from the player's batting mode.

// difficulty: 0 (nervous) .. 1 (aggressive) - scales with how many runs the
// player scored in their own batting innings (higher score batting -> harder
// AI chase), per the match-design plan.
export function decideSwing(delivery, difficulty, rng) {
  // Base chance to commit to a shot at all (a very nervous AI sometimes
  // leaves tentative deliveries alone, same as a real batter easing in).
  const baseSwingChance = 0.55 + difficulty * 0.35;
  const swing = rng() < baseSwingChance;

  if (!swing) {
    return { swing: false, direction: { x: 0, y: 0 }, power: 0, timingErrorMs: 0 };
  }

  // Timing error shrinks (gets better) as difficulty rises, and widens for
  // genuinely tough deliveries (yorker/bouncer/spin), mirroring real
  // batting difficulty against varied bowling.
  const deliveryDifficulty = {
    full_toss: -40, half_volley: -30, stock: 0, slower: 20,
    inswing: 25, outswing: 25, off_spin: 15, leg_spin: 15,
    yorker: 45, bouncer: 35,
  }[delivery?.deliveryType] ?? 0;

  const spreadMs = Math.max(20, 160 - difficulty * 90 + deliveryDifficulty);
  // Box-Muller-ish approximation using two rng() calls for a roughly
  // bell-shaped error distribution instead of uniform noise.
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  const gaussian = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const timingErrorMs = gaussian * spreadMs * 0.4;

  // Shot direction/power: more aggressive AI goes for power and attacking
  // angles; nervous AI plays straighter and softer.
  const aggression = 0.3 + difficulty * 0.9;
  const angle = (rng() - 0.5) * Math.PI * (0.3 + difficulty * 0.5);
  const direction = { x: Math.sin(angle), y: rng() < difficulty * 0.4 ? 0.8 : 0 };
  const power = Math.min(1.5, 0.5 + aggression * (0.6 + rng() * 0.4));

  return { swing: true, direction, power, timingErrorMs };
}
