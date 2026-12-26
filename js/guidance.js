// The timing aid behaves like stabilisers: fade with success, restore after misses.
export function ringOpacity(mode,progress) {
  if(mode==='off') return 0;if(mode==='always') return 1;
  if(progress.faced<6 || progress.misses>=2)return 1;
  return Math.max(0,1-progress.confident*0.18);
}
export function recordTiming(progress,quality) {
  progress.faced++;
  if(quality==='sweet'||quality==='good'){progress.confident++;progress.misses=0;}
  else if(!quality||quality==='miss'){progress.misses++;if(progress.misses>=2)progress.confident=0;}
  return progress;
}
