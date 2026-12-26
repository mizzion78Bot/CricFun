// screens.js - Screen elements and controls; no match or motion rules.
import {CameraMode} from './camera.js';
export function createScreens() {
// ===== UI ELEMENTS =====
const startScreen = document.getElementById('startScreen');
const startBtn = document.getElementById('startBtn');
const endScreen = document.getElementById('endScreen');
const endTitle = document.getElementById('endTitle');
const endStats = document.getElementById('endStats');
const againBtn = document.getElementById('againBtn');
const msgEl = document.getElementById('msg');
const scoreEl = document.getElementById('score');
const oversEl = document.getElementById('overs');
const ballNumEl = document.getElementById('ballNum');
const bestEl = document.getElementById('best');
const wktsEl = document.getElementById('wkts');
const reqRateEl = document.getElementById('reqRate');
const timingFill = document.getElementById('timingFill');
const timingPerfect = document.getElementById('timingPerfect');
const viewToggleBtn = document.getElementById('viewToggle') || createViewToggleBtn();
const replayBtn = document.getElementById('replayBtn');

function createViewToggleBtn() {
  const btn = document.createElement('button');
  btn.id = 'viewToggle';
  btn.className = 'btn';
  btn.style.cssText = 'position:fixed;top:92px;bottom:auto;left:auto;right:14px;z-index:12;padding:8px 12px;font-size:11px';
  btn.textContent = 'CLASSIC VIEW';
  document.body.appendChild(btn);
  return btn;
}

function updateViewButton(playerView) {
  viewToggleBtn.textContent = playerView === CameraMode.FIRST ? 'Use classic view' : 'Use helmet view';
}

// ===== TIMING FEEDBACK (PERFECT / EARLY / LATE) =====
const feedbackEl = document.createElement('div');
feedbackEl.id = 'timingFeedback';
document.body.appendChild(feedbackEl);


return { startScreen, startBtn, endScreen, endTitle, endStats, againBtn, msgEl, scoreEl, oversEl, ballNumEl, bestEl, wktsEl, reqRateEl, timingFill, timingPerfect, viewToggleBtn, replayBtn, feedbackEl, updateViewButton };
}
