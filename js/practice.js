// Pure practice feedback. A missed ball is never a successful shot decision.
export function isShotCorrectForDelivery(shotType, deliveryType) {
  const goodMatches = {
    'yorker': ['block', 'drive'],
    'full_toss': ['drive', 'loft'],
    'half_volley': ['drive', 'loft'],
    'bouncer': ['block', 'pull'],
    'stock': ['drive', 'block', 'cut', 'pull'],
    'inswing': ['drive', 'block'],
    'outswing': ['drive', 'block'],
    'off_spin': ['drive', 'cut', 'sweep'],
    'leg_spin': ['drive', 'pull', 'sweep'],
    'slower': ['block', 'drive'],
  };
  const good = goodMatches[deliveryType] || ['drive', 'block'];
  return good.includes(shotType);
}

export function isPracticeSuccess(shot,delivery,quality){return quality!=='miss' && isShotCorrectForDelivery(shot,delivery);}
