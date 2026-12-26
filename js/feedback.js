// Present outcomes from the player's side of the contest.
export function crowdReaction(bowling,{wicket=false,runs=0}={}) {
  if(wicket)return bowling?'roar':'groan';
  return bowling?(runs<=1?'roar':'groan'):'roar';
}
export function contactCaption(face,bowling) {
  if(!bowling)return face.reason;
  if(face.edge)return 'An edge';
  if(face.quality==='miss')return 'Beaten';
  if(face.fit<0.4)return 'Wrong shot';
  return face.quality==='sweet'?'Clean strike':face.quality==='ok'?'Mistimed':'Into the field';
}
