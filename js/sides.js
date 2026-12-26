// +x is always screen-right. Off side follows the batter; the physical bowler does not.
export function sideSign(hand='right'){return hand==='left'?-1:1;}
export function relativeLine(worldX,hand='right',guard=0){return (worldX-guard)*sideSign(hand);}
export function worldLine(offSideX,hand='right',guard=0){return guard+offSideX*sideSign(hand);}
export function guardOffset(guard='middle',hand='right'){return ({leg:-0.12,middle:0,off:0.12}[guard]||0)*sideSign(hand);}
export function isWideAt(point,hand='right',guard=0){const x=relativeLine(point.x,hand,guard);return x>0.85||x<-.65||point.y>1.85;}
export function movementHint(type,hand='right'){
 const x=type==='inswing'||type==='off_spin'?-1:type==='outswing'||type==='leg_spin'?1:0;
 return x===0?'Straight':x*sideSign(hand)>0?'Moving away':'Coming in';
}
export function fieldForHand(field,hand='right',guard=0){return field.map(f=>({...f,x:f.name==='keeper'?worldLine(.4,hand,guard):f.x*sideSign(hand)}));}
export const COMPUTER_HANDS=['right','left','right'];
// A repeatable one-in-three route choice without taking a draw from the delivery deck.
export function roundTheWicket(seed,ballNumber,hand){return hand==='left'&&((Math.imul(seed>>>0,31)+(ballNumber|0)*17)>>>0)%3===0;}
