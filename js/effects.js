// Pure debris motion: each stump/bail leaves its rest pose continuously on impact.
export function stumpDebris(index,elapsed) {
  const t=Math.max(0,Math.min(1.2,elapsed)),side=index%2?-1:1;
  if(index<3)return {x:side*0.1*t,y:-0.31*(1-Math.exp(-8*t)),z:(0.5+index*0.12)*t,rx:Math.min(1.48,t*(5+index)),rz:side*0.12*t};
  return {x:side*1.1*t,y:Math.max(-0.69,(2.9+(index-3)*0.5)*t-4.905*t*t),z:1.4*t,rx:t*9,rz:side*t*13};
}
