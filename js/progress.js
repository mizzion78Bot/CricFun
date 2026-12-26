// Browser persistence stays optional: malformed or unavailable storage never stops play.
export const CHASES=Array.from({length:20},(_,i)=>({id:i,title:`Chase ${i+1}`,target:i<6?6+i*2:18+(i-6)*2,balls:i<6?6:12,seed:8401+i*977}));
const count=v=>Number.isFinite(v)&&v>=0?Math.floor(Math.min(v,1e9)):0;
export function freshProgress(){return {version:1,wins:0,losses:0,streak:0,bestStreak:0,fours:0,sixes:0,longestHit:0,bestTotal:0,unlocked:0,stars:Array(20).fill(0),daily:null};}
export function getSaved(storage,key){try{return storage.getItem(key);}catch{return null;}}
export function saveValue(storage,key,value){try{storage.setItem(key,String(value));return true;}catch{return false;}}
export function loadProgress(storage){
 const p=freshProgress();let s;try{s=JSON.parse(getSaved(storage,'cricfun3d_progress'));}catch{}
 if(s&&typeof s==='object'){
  for(const k of ['wins','losses','streak','bestStreak','fours','sixes','bestTotal'])p[k]=count(s[k]);
  p.longestHit=Number.isFinite(s.longestHit)?Math.max(0,Math.min(500,s.longestHit)):0;
  p.unlocked=Math.min(19,count(s.unlocked));
  p.stars=p.stars.map((_,i)=>Math.min(3,count(s.stars?.[i])));
  if(s.daily && /^\d{4}-\d{2}-\d{2}$/.test(s.daily.date) && Number.isFinite(s.daily.runs))p.daily={date:s.daily.date,runs:count(s.daily.runs),stars:Math.min(3,count(s.daily.stars))};
 }
 p.bestTotal=Math.max(p.bestTotal,count(Number(getSaved(storage,'cricfun3d_best'))));
 return p;
}
export function loadBest(storage){const n=Number(getSaved(storage,'cricfun3d_best'));return Number.isFinite(n)?Math.max(0,n):0;}
export function saveProgress(storage,p){return saveValue(storage,'cricfun3d_progress',JSON.stringify(p));}
export function dailySeed(date){let n=2166136261;for(const c of `CricFun:${date}`)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return n;}
export function dailyChase(date=new Date().toISOString().slice(0,10)){return {kind:'daily',title:`Daily · ${date} UTC`,date,seed:dailySeed(date),target:24,balls:12};}
export function starsFor({won,wickets,ballsUsed,maxBalls}){return !won?0:1+(wickets===0?1:0)+(ballsUsed<=maxBalls*.75?1:0);}
export function finishProgress(p,result,challenge){
 p.bestTotal=Math.max(p.bestTotal,count(result.runs));
 if(result.won){p.wins++;p.streak++;p.bestStreak=Math.max(p.bestStreak,p.streak);}else {if(!result.tied)p.losses++;p.streak=0;}
 const stars=starsFor(result);
 if(challenge?.kind==='campaign'){
  p.stars[challenge.id]=Math.max(p.stars[challenge.id]||0,stars);
  if(stars)p.unlocked=Math.max(p.unlocked,Math.min(19,challenge.id+1));
 }
 if(challenge?.kind==='daily')p.daily={date:challenge.date,runs:result.runs,stars};
 return stars;
}
export function shareDaily(challenge,result,stars){return `CricFun Daily ${challenge.date} · ${result.runs}/${result.wickets} · ${stars?'★'.repeat(stars):'Try again'} · ${result.ballsUsed}/${result.maxBalls} balls`;}
