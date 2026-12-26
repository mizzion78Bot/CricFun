import {it} from 'node:test';import assert from 'node:assert/strict';
import {crowdReaction,contactCaption} from '../js/feedback.js';
it('cheers a wicket when bowling and a boundary when batting',()=>{
 assert.equal(crowdReaction(true,{wicket:true}),'roar');assert.equal(crowdReaction(false,{wicket:true}),'groan');
 assert.equal(crowdReaction(true,{runs:6}),'groan');assert.equal(crowdReaction(false,{runs:4}),'roar');
});
it('a computer perfect hit is described without congratulating the player',()=>{
 const f={quality:'sweet',reason:'Perfect',fit:1};assert.equal(contactCaption(f,false),'Perfect');assert.equal(contactCaption(f,true),'Clean strike');
});
