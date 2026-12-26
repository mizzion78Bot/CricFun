// Separate bags of randomness: playing a shot must not draw the next delivery.
export function seededRandom(seed) {
  let value=seed>>>0;
  return ()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/0x100000000;};
}
export function randomStreams(seed) {
  return {delivery:seededRandom(seed),result:seededRandom(seed^0x9e3779b9),variation:seededRandom(seed^0xa341316c)};
}
