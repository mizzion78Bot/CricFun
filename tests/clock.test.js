import {it} from 'node:test';
import assert from 'node:assert/strict';
import {GameClock} from '../js/clock.js';
it('identical simulation ticks and timer results at 20, 30, 60 and 120 fps',()=>{
  const results=[20,30,60,120].map(fps=>{
    const c=new GameClock();let position=0, timerPosition;
    c.after(0.8,()=>{timerPosition=position;});
    for(let f=0;f<fps*3;f++) c.advance(1/fps,dt=>{position+=dt*30;});
    return [position,timerPosition,c.now];
  });
  results.forEach(r=>assert.deepEqual(r,results[0]));
});
it('pause freezes timers, motion and hit stop; resume preserves remaining wait',()=>{
  const c=new GameClock();let called=0;c.after(1,()=>called++);
  c.advance(0.5,()=>{});const now=c.now;c.freeze=0.06;
  c.advance(50,()=>assert.fail('paused tick'),true);assert.equal(c.now,now);assert.equal(c.freeze,0.06);
  c.advance(0.5,()=>{});assert.equal(called,0);c.advance(0.1,()=>{});assert.equal(called,1);
});
it('timer callbacks can cancel pending timers and schedule another safely',()=>{
  const c=new GameClock();let calls=[];c.after(0.1,()=>{calls.push(1);c.clear();c.after(0.1,()=>calls.push(3));});
  c.after(0.1,()=>calls.push(2));c.advance(0.3,()=>{});assert.deepEqual(calls,[1,3]);
});
