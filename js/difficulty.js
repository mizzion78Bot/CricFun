// Quiet assistance after repeated misses, bounded so the timing skill still matters.
export function difficultyFor(progress,ballNumber) {
  const experience=Math.min(0.2,(progress.wins||0)*0.018);
  const within=Math.max(0,ballNumber-3)/60;
  return Math.max(0.1,Math.min(0.95,0.3+experience+within-(progress.losses||0)*0.008));
}
export function timingHelp(misses) {return Math.min(0.2,Math.max(0,misses-1)*0.05);}
