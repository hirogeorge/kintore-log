// 休憩タイマー。残り時間は終了時刻から計算するので、アプリを離れてもずれない
import { S } from './store.js';
import { toast } from './ui.js';

const KEY = 'kintore-timer';
let state = null; // { endAt, total }
let tick = null;
let audio = null;
let lock = null;
let ringing = false; // 終了の音・振動を出したか
let beeps = []; // 予約した音。途中で止めるために残す
const el = () => document.getElementById('timer');
const persist = () => {
  try { state ? localStorage.setItem(KEY, JSON.stringify(state)) : localStorage.removeItem(KEY); } catch { /* 保存できなくても動作は続ける */ }
};

async function wake() {
  if (!state || lock || document.hidden || !navigator.wakeLock) return;
  try {
    const l = await navigator.wakeLock.request('screen');
    if (!state || lock) { l.release(); return; }
    lock = l;
    l.addEventListener('release', () => { if (lock === l) lock = null; });
  } catch { /* 省電力モードなどでは取得できない */ }
}
function beep() {
  if (!audio || !S.settings.sound) return;
  for (let i = 0; i < 3; i++) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    const t = audio.currentTime + i * 0.9;
    o.frequency.value = i === 2 ? 1175 : 880;
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.66);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.75);
    beeps.push(o);
  }
}
/** 鳴っている(予約済みの)終了の音と振動を止める */
function silence() {
  if (!ringing) return;
  ringing = false;
  for (const o of beeps) o.stop();
  beeps = [];
  navigator.vibrate?.(0);
}

export function start(sec) {
  silence(); // 音声の再開より先に止めないと、残った音が鳴ることがある
  // 音はタップ操作の中で準備しないと鳴らせない
  try { audio ??= new AudioContext(); audio.resume(); } catch { audio = null; }
  state = { endAt: Date.now() + sec * 1000, total: sec };
  run();
}
export function stop() {
  silence();
  state = null;
  persist();
  clearInterval(tick);
  lock?.release();
  lock = null;
  el().hidden = true;
}
function run() {
  persist();
  el().innerHTML = `<div class="bar"></div><div class="in">
    <div class="left num" role="timer"><small>休憩</small><span></span></div>
    <button data-t="-15">−15秒</button><button data-t="15">+15秒</button><button data-t="skip">終了</button></div>`;
  el().hidden = false;
  clearInterval(tick);
  tick = setInterval(update, 250);
  update();
  wake();
}
function update() {
  if (!state) return;
  const ms = state.endAt - Date.now();
  if (ms <= 0) {
    stop();
    if (ms > -5000) {
      ringing = true;
      beep();
      if (S.settings.vibrate) navigator.vibrate?.([900, 450, 900, 450, 900]);
    }
    toast('休憩終了。次のセットへ!', 4000);
    return;
  }
  const s = Math.ceil(ms / 1000);
  el().querySelector('.left span').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  el().querySelector('.bar').style.transform = `scaleX(${Math.min(1, ms / 1000 / state.total)})`;
}
export function init() {
  el().onclick = (e) => {
    const v = e.target.closest('[data-t]')?.dataset.t;
    if (!v || !state) return;
    if (v === 'skip') { stop(); return; }
    state.endAt += Number(v) * 1000;
    state.total = Math.max(state.total, (state.endAt - Date.now()) / 1000);
    persist();
    if (state.endAt <= Date.now()) stop(); else update();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { update(); wake(); } });
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch { state = null; }
  if (state && state.endAt > Date.now()) run(); else stop();
}
