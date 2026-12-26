import {it} from 'node:test';import assert from 'node:assert/strict';
import {DEFAULT_PROFILE,PROFILE_KEY,loadProfile,normalizeProfile,ProfileSelection} from '../js/profile.js';
function store(values={}){return {getItem:k=>values[k]??null,setItem:(k,v)=>values[k]=v};}
it('new players get independent sensible defaults; corrupt values recover',()=>{
 assert.deepEqual(loadProfile(store()),{profile:DEFAULT_PROFILE,configured:false});
 for(const v of ['{bad','null','[]'])assert.deepEqual(loadProfile(store({[PROFILE_KEY]:v})).profile,DEFAULT_PROFILE);
 assert.deepEqual(normalizeProfile({hand:'bad',headgear:'bad',view:'bad',buttonSide:'bad'}),DEFAULT_PROFILE);
});
it('valid old hand/helmet/view saves migrate independently',()=>{
 for(const hand of ['right','left'])for(const helmet of ['true','false']){
  const x=loadProfile(store({cricfun3d_handedness:hand,cricfun3d_helmet:helmet,cricfun3d_view:'classic'}));
  assert.equal(x.profile.hand,hand);assert.equal(x.profile.headgear,helmet==='true'?'helmet':'cap');assert.equal(x.profile.view,'classic');assert.equal(x.configured,true);
 }
});
it('a paused change saves selection but cannot alter active play until the next ball',()=>{
 const storage=store(),p=new ProfileSelection(storage);p.change({hand:'left',headgear:'cap',buttonSide:'right'},false);
 assert.equal(p.active.hand,'right');assert.equal(p.selected.hand,'left');assert.equal(p.nextBall().headgear,'cap');assert.equal(p.active.buttonSide,'right');
 assert.deepEqual(new ProfileSelection(storage).active,p.active);
 p.change({view:'classic'},true);assert.equal(p.active.headgear,'cap');assert.equal(p.active.view,'classic');
});
