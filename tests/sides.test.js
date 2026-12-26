import {it} from 'node:test';import assert from 'node:assert/strict';
import {sideSign,worldLine,relativeLine,guardOffset,isWideAt,movementHint,fieldForHand,roundTheWicket,COMPUTER_HANDS} from '../js/sides.js';import {FIELD} from '../js/fielding.js';
it('relative off/leg, guard, keeper and field follow each hand',()=>{
 for(const hand of ['right','left']){
  const m=sideSign(hand);assert.equal(worldLine(.35,hand),.35*m);assert.equal(relativeLine(.35*m,hand),.35);assert.equal(guardOffset('off',hand),.12*m);
  const f=fieldForHand(FIELD,hand);assert.equal(f.find(x=>x.name==='keeper').x,.4*m);assert.equal(f[0].x,FIELD[0].x*m);
  assert.equal(isWideAt({x:.8*m,y:1},hand),false);assert.equal(isWideAt({x:-.8*m,y:1},hand),true);
 }
});
it('the same physical break comes in to one hand and moves away from the other',()=>{
 assert.equal(movementHint('off_spin','right'),'Coming in');assert.equal(movementHint('off_spin','left'),'Moving away');assert.equal(COMPUTER_HANDS[1],'left');
});
it('right-arm bowler chooses round wicket about a third to a left-hander only',()=>{
 let count=0;for(let n=0;n<600;n++){count+=roundTheWicket(n,7,'left');assert.equal(roundTheWicket(n,7,'right'),false);}assert.ok(count>=190&&count<=210);
});
