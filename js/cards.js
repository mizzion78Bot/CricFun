// Small pictures and cards drawn over the game. No rules here.
const el = id => document.getElementById(id);

// Umpire's view: where the ball hit the pads (hollow) and where it was going (solid).
export function showBallPath({impact, path, out, reason}) {
  const X = x => 60 + Math.max(-0.5, Math.min(0.5, x)) * 100, Y = y => 84 - Math.max(0, Math.min(1.1, y)) * 70;
  const stump = x => `<rect x="${X(x) - 2}" y="${Y(0.711)}" width="4" height="${84 - Y(0.711)}" rx="1.5" fill="#eadfc8"/>`;
  const colour = out ? '#ff8a75' : '#8fd6a8';
  el('ballPath').innerHTML = `<svg viewBox="0 0 120 92" role="img" aria-label="${reason}"><line x1="6" y1="85" x2="114" y2="85" stroke="#ffffff55"/>${[-0.114, 0, 0.114].map(stump).join('')}<line x1="${X(impact.x)}" y1="${Y(impact.y)}" x2="${X(path.x)}" y2="${Y(path.y)}" stroke="${colour}" stroke-width="2" stroke-dasharray="4 3"/><circle cx="${X(impact.x)}" cy="${Y(impact.y)}" r="4" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="${X(path.x)}" cy="${Y(path.y)}" r="5" fill="${colour}"/></svg><span></span>`;
  el('ballPath').querySelector('span').textContent = reason;
  el('ballPath').hidden = false;
}
export function hideBallPath() { el('ballPath').hidden = true; }

export function showOverCard({runs, wickets, partnership, fact}) {
  el('overScore').textContent = `${runs}/${wickets}`;
  el('overPartnership').textContent = `This pair: ${partnership.runs} off ${partnership.balls}`;
  el('overFact').textContent = fact;
  el('overCard').classList.remove('hidden');
}
export function hideOverCard() { el('overCard').classList.add('hidden'); }

// Every scoring shot from above. The bowler is at the top, as you see it when batting.
export function drawRunMap(log) {
  const box = el('runMapBox'), shots = log.balls.filter(b => b.shot && b.runs > 0);
  box.classList.toggle('hidden', !log.balls.length);
  if (!log.balls.length) return;
  const canvas = el('runMap'), g = canvas.getContext('2d'), size = canvas.width, c = size / 2, scale = (c - 6) / 62;
  g.clearRect(0, 0, size, size);
  g.fillStyle = '#2d6446'; g.beginPath(); g.arc(c, c, c - 3, 0, 7); g.fill();
  g.strokeStyle = '#ffffff66'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#cdb68e'; g.fillRect(c - 3, c - 20 * scale, 6, 20 * scale);
  for (const b of shots) {
    g.strokeStyle = b.runs >= 6 ? '#ffd166' : b.runs >= 4 ? '#ffffff' : '#9fd0b4'; g.lineWidth = b.runs >= 4 ? 4 : 2.5;
    g.beginPath(); g.moveTo(c, c); g.lineTo(c + b.x * scale, c + b.z * scale); g.stroke();
  }
  const best = log.best();
  el('bestShot').textContent = best ? `Best shot: ${best.shot.toLowerCase()} for ${best.runs}` : 'No scoring shots this time';
  el('matchTip').textContent = `Tip: ${log.tip()}`;
}
