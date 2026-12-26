import {it} from 'node:test';import assert from 'node:assert/strict';
import {randomStreams} from '../js/random.js';import {deliveryTier} from '../js/difficulty.js';
it('contacts and cosmetic variation never consume the delivery sequence',()=>{
 const a=randomStreams(1234),b=randomStreams(1234);const actual=[],expected=[];
 for(let i=0;i<12;i++){for(let n=0;n<i*3;n++)a.result();a.variation();actual.push(a.delivery());expected.push(b.delivery());}
 assert.deepEqual(actual,expected);
});
it('daily/course difficulty does not depend on scoring or saved career',()=>{
 const challenge={kind:'daily'};
 for(let ballNumber=1;ballNumber<=12;ballNumber++){
  assert.equal(deliveryTier({challenge,ballNumber,adaptiveTier:3,progress:{wins:50}}),deliveryTier({challenge,ballNumber,adaptiveTier:0,progress:{losses:50}}));
 }
 assert.equal(deliveryTier({challenge,ballNumber:12}),2);
});
