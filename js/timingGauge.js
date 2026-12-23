// timingGauge.js - Shared timing-window grading, used by both batting and bowling
// Timing windows per plan: sweet ±55, good ±110, poor ±180, beyond = miss
export function gradeTiming(errorMs) {
  const abs = Math.abs(errorMs);
  if (abs <= 55) return 'sweet';
  if (abs <= 110) return 'good';
  if (abs <= 180) return 'ok';
  return 'miss';
}

// Converts a graded timing quality into a 0-1 accuracy multiplier used to
// perturb a bowler's intended line/length when release timing is off.
export function accuracyFromGrade(quality) {
  switch (quality) {
    case 'sweet': return 1.0;
    case 'good': return 0.75;
    case 'ok': return 0.45;
    default: return 0.15; // miss -> ball sprays well off target
  }
}
