import {getSaved,saveValue} from './progress.js';
export const PROFILE_KEY='cricfun3d_profile';
export const DEFAULT_PROFILE=Object.freeze({hand:'right',headgear:'helmet',view:'first',buttonSide:'right',running:'help'});
const choices={hand:['right','left'],headgear:['helmet','cap'],view:['first','classic'],buttonSide:['left','right'],running:['help','manual']};
export function normalizeProfile(input={}) {
 const p={...DEFAULT_PROFILE};for(const key of Object.keys(choices))if(choices[key].includes(input?.[key]))p[key]=input[key];return p;
}
export function loadProfile(storage) {
 const hand=getSaved(storage,'cricfun3d_handedness'),helmet=getSaved(storage,'cricfun3d_helmet'),view=getSaved(storage,'cricfun3d_view');
 const legacy=normalizeProfile({hand,headgear:helmet==='false'?'cap':'helmet',view});
 const migrated=['right','left'].includes(hand)||['true','false'].includes(helmet);
 let saved;try{saved=JSON.parse(getSaved(storage,PROFILE_KEY));}catch{}
 if(saved&&typeof saved==='object'&&!Array.isArray(saved)){
  const valid={...legacy};for(const k of Object.keys(choices))if(choices[k].includes(saved[k]))valid[k]=saved[k];
  return {profile:valid,configured:saved.configured===true||migrated};
 }
 return {profile:legacy,configured:migrated};
}
export function saveProfile(storage,profile) {return saveValue(storage,PROFILE_KEY,JSON.stringify({...normalizeProfile(profile),version:1,configured:true}));}
export function profileSummary(p){return `${p.hand==='left'?'Left':'Right'}-handed, ${p.headgear==='helmet'?'helmet':'no helmet'}`;}
export class ProfileSelection {
 constructor(storage){this.storage=storage;const loaded=loadProfile(storage);this.active=loaded.profile;this.configured=loaded.configured;this.pending=null;if(this.configured)saveProfile(storage,this.active);}
 get selected(){return this.pending||this.active;}
 change(patch,betweenBalls=false){const next=normalizeProfile({...this.selected,...patch});saveProfile(this.storage,next);this.configured=true;if(betweenBalls){this.active=next;this.pending=null;}else this.pending=next;return next;}
 nextBall(){if(this.pending){this.active=this.pending;this.pending=null;}return this.active;}
}
