// Increment on every release: activate deletes older CricFun asset caches.
const CACHE='cricfun-2026-12-26-v7';
const ASSETS=[
  "./",
  "index.html",
  "css/game.css",
  "manifest.webmanifest",
  "cricfun-logo.png",
  "favicon-64.png",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "vendor/three.module.min.js",
  "vendor/THREE-LICENSE.txt",
  "js/aiBatter.js",
  "js/audio.js",
  "js/batPose.js",
  "js/batter.js",
  "js/bowler.js",
  "js/bowlerControl.js",
  "js/camera.js",
  "js/clock.js",
  "js/contest.js",
  "js/defenceSimulation.js",
  "js/delivery.js",
  "js/difficulty.js",
  "js/fielding.js",
  "js/feedback.js",
  "js/effects.js",
  "js/guidance.js",
  "js/input.js",
  "js/loop.js",
  "js/main.js",
  "js/match.js",
  "js/physics.js",
  "js/practice.js",
  "js/progress.js",
  "js/profile.js",
  "js/profileScreen.js",
  "js/figure.js",
  "js/sides.js",
  "js/shotChoice.js",
  "js/dismissals.js",
  "js/running.js",
  "js/fieldPlay.js",
  "js/runMap.js",
  "js/bowlingPlan.js",
  "js/headgear.js",
  "js/cards.js",
  "js/random.js",
  "js/scene.js",
  "js/screens.js",
  "js/shotResult.js",
  "js/state.js",
  "js/timingGauge.js"
];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cricfun-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
  event.respondWith(fetch(request).then(response=>{
    if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)));}
    return response;
  }).catch(async()=>{
    const cached=await caches.match(request,{ignoreSearch:true});
    if(cached)return cached;
    if(request.mode==='navigate')return caches.match(new URL('index.html',self.registration.scope));
    return new Response('Offline asset unavailable',{status:503});
  }));
});
