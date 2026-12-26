// What the bowler remembers about this batter. Fixed courses (daily, chases) ignore it.
export class BowlingPlan {
  constructor() { this.full = 0; this.sides = []; }
  saw({length = -6, choice = null}) {
    this.full = length > -7 ? this.full + 1 : 0;
    if (!choice || choice.shotType === 'block') return;
    const leg = ['pull', 'sweep'].includes(choice.shotType), off = ['coverDrive', 'cut', 'backPunch', 'lateCut'].includes(choice.key);
    this.sides = [...this.sides, leg ? 'leg' : off ? 'off' : 'straight'].slice(-3);
  }
  next() {
    const same = this.sides.length === 3 && this.sides.every(s => s === this.sides[0]) ? this.sides[0] : null;
    return {setUp: this.full >= 2, avoid: same === 'straight' ? null : same};
  }
}
