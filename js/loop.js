// Browser frame scheduling, deliberately independent of game rules and three.js.
export function createLoop({clock,step,draw,isStopped,onSlow=()=>{},speed=()=>1}) {
  let running=false,lastTime=0,average=1/60,frames=0,quality=0;
  function frame(time) {
    requestAnimationFrame(frame);
    const seconds=Math.max(0,(time-lastTime)/1000);lastTime=time;
    const stopped=isStopped();clock.advance(seconds*speed(),step,stopped);
    if(!stopped && seconds>0 && seconds<0.2) {
      average=average*0.97+seconds*0.03;frames++;
      if(frames>120 && average>1/45 && quality<1){quality=1;onSlow(1);}
      if(frames>240 && average>1/30 && quality<2){quality=2;onSlow(2);}
    }
    draw();
  }
  return {start(){if(running)return;running=true;lastTime=performance.now();requestAnimationFrame(frame);},resetTime(){lastTime=performance.now();},get quality(){return quality;}};
}
