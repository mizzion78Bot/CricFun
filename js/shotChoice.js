// What shot does this swipe mean against this ball? Pure logic.
// The swipe picks the side; the length picks the feet. Like golf, the ball in front of
// you decides which club makes sense.
import {relativeLine} from './sides.js';

const SPIN = new Set(['off_spin', 'leg_spin']);

// pitch = z of the first bounce. A full toss never bounces before the bat.
export function readDelivery({type, pitch, at, hand = 'right', guard = 0}) {
  const length = pitch > -4.6 ? 'full' : pitch > -8.2 ? 'good' : 'short';
  return {
    type, length: type === 'long_hop' || type === 'bouncer' ? 'short' : length,
    spin: SPIN.has(type), line: relativeLine(at.x, hand, guard), height: at.y,
    headHigh: at.y > 1.35, yorker: type === 'yorker',
  };
}

// fit = how well the shot suits the ball. low/high = lines it can reach in comfort,
// measured from the guard, + towards the off side.
const SHOTS = {
  coverDrive:   {name: 'Cover drive', motion: 'drive', shotType: 'drive', fit: 1, low: -0.02, high: 0.62},
  straightDrive:{name: 'Straight drive', motion: 'drive', shotType: 'drive', fit: 1, low: -0.25, high: 0.4},
  loft:         {name: 'Loft over the top', motion: 'loft', shotType: 'loft', fit: 1, low: -0.3, high: 0.38},
  flick:        {name: 'Flick off the pads', motion: 'flick', shotType: 'pull', fit: 1, low: -0.65, high: 0.16},
  slog:         {name: 'Slog across the line', motion: 'pull', shotType: 'pull', fit: 0.32, low: -0.6, high: 0.1, tooFull: true},
  backPunch:    {name: 'Back-foot punch', motion: 'backfoot', shotType: 'drive', fit: 0.86, low: 0, high: 0.65},
  lateCut:      {name: 'Late cut', motion: 'latecut', shotType: 'cut', fit: 0.85, low: 0.1, high: 0.8},
  push:         {name: 'Push down the ground', motion: 'drive', shotType: 'drive', fit: 0.8, low: -0.25, high: 0.38},
  goodLoft:     {name: 'Loft on the up', motion: 'loft', shotType: 'loft', fit: 0.52, low: -0.25, high: 0.35},
  workLeg:      {name: 'Work to leg', motion: 'flick', shotType: 'pull', fit: 0.85, low: -0.6, high: 0.18},
  cut:          {name: 'Cut', motion: 'cut', shotType: 'cut', fit: 1, low: 0.1, high: 0.85},
  backDefence:  {name: 'Back-foot defence', motion: 'backfoot', shotType: 'drive', fit: 0.6, low: -0.4, high: 0.5},
  shortLoft:    {name: 'Swing off the back foot', motion: 'loft', shotType: 'loft', fit: 0.32, low: -0.3, high: 0.3, tooShort: true},
  pull:         {name: 'Pull', motion: 'pull', shotType: 'pull', fit: 1, low: -0.65, high: 0.3},
  hook:         {name: 'Hook', motion: 'pull', shotType: 'pull', fit: 0.82, low: -0.55, high: 0.25},
  sweep:        {name: 'Sweep', motion: 'sweep', shotType: 'sweep', fit: 1, low: -0.6, high: 0.24},
  defence:      {name: 'Defence', motion: 'block', shotType: 'block', fit: 0.9, low: -0.6, high: 0.6},
  backBlock:    {name: 'Back-foot defence', motion: 'backfoot', shotType: 'block', fit: 0.9, low: -0.6, high: 0.6},
};
export const SHOT_NAMES = Object.fromEntries(Object.entries(SHOTS).map(([k, s]) => [k, s.name]));

// direction.x is on the screen (+ = right); a left-hander's off side is on the left.
export function chooseShot({direction, power, hand = 'right', delivery, late = false}) {
  const big = power >= 0.6, side = direction.x * (hand === 'left' ? -1 : 1);
  const zone = side > 0.38 ? 'off' : side < -0.38 ? 'leg' : 'straight';
  const {length, spin, headHigh, yorker} = delivery;
  let key;
  if (power < 0.3) key = length === 'short' ? 'backBlock' : 'defence';
  else if (length === 'short') {
    key = zone === 'off' ? 'cut' : zone === 'leg' ? (headHigh ? 'hook' : 'pull') : big ? 'shortLoft' : 'backDefence';
  } else if (length === 'full') {
    key = zone === 'off' ? 'coverDrive' : zone === 'leg' ? (spin ? 'sweep' : big ? 'slog' : 'flick') : big ? 'loft' : 'straightDrive';
  } else {
    key = zone === 'off' ? (late ? 'lateCut' : 'backPunch') : zone === 'leg' ? (big ? 'slog' : 'workLeg') : big ? 'goodLoft' : 'push';
  }
  const shot = SHOTS[key];
  // Reaching for a wide ball, or being cramped by one too close, spoils any shot.
  const miss = Math.max(0, shot.low - delivery.line, delivery.line - shot.high);
  const awkward = miss > 0.05 ? (delivery.line > shot.high ? 'reaching' : 'cramped') : null;
  let fit = shot.fit * Math.max(0.25, 1 - miss * 2.6);
  if (yorker && power >= 0.3) fit *= shot.motion === 'loft' ? 0.2 : 0.6; // hard to get under
  return {key, name: shot.name, motion: shot.motion, shotType: shot.shotType, fit, awkward,
    tooFull: !!shot.tooFull || (yorker && big), tooShort: !!shot.tooShort};
}

export function choiceReason(choice) {
  if (!choice) return null;
  if (choice.tooFull) return 'Too full for the big swing';
  if (choice.tooShort) return 'Too short to drive';
  if (choice.awkward === 'reaching') return 'Too wide for that shot';
  if (choice.awkward === 'cramped') return 'Cramped for room';
  return null;
}
