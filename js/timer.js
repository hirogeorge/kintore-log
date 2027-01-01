// 休憩タイマー。残り時間は終了時刻から計算するので、アプリを離れてもずれない
import { S } from './store.js';
import { toast } from './ui.js';
import { isIOS } from './platform.js';

const KEY = 'kintore-timer';
let state = null; // { endAt, total }
let tick = null;
let audio = null; // 終了の音
// iPhone 用の終了の音。iPhone は、タップした瞬間でないと audio 要素の音を鳴らせず、鳴らすと音楽も止まるため、Web Audio を使う
let ctx = null;
let buffer = null;
let source = null;
let lock = null;
let ringing = false; // 終了の音・振動を出したか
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
/**
 * 終了の音(WAV)を作る。Web Audio で直接鳴らすと、Android は他のアプリの音楽を下げてくれない。
 * audio 要素で5秒以下の音を鳴らすと、その間だけ音楽が小さくなる。5秒を超えると音楽が止まるので、長くしないこと
 */
function makeWav() {
  const rate = 22050;
  const n = Math.round(rate * 2.7);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); // PCM、モノラル
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const beat = Math.floor(i / rate / 0.9);
    const t = i / rate - beat * 0.9;
    const w = 2 * Math.PI * (beat === 2 ? 1175 : 880) * t;
    const env = Math.max(0, Math.min(1, t / 0.01, (0.75 - t) / 0.1)); // 0.75秒間、同じ大きさで鳴らす
    // 倍音を重ねて、音楽に埋もれにくくする
    const x = (Math.sin(w) + Math.sin(3 * w) / 2 + Math.sin(5 * w) / 4) / 1.75;
    v.setInt16(44 + i * 2, Math.round(x * env * 32000), true);
  }
  return v.buffer;
}
const makeAlarm = () => new Audio(URL.createObjectURL(new Blob([makeWav()], { type: 'audio/wav' })));
/** 終了の音を用意する。iPhone ではタップした瞬間に呼ばないと、あとで音が鳴らない */
function prepare() {
  try {
    if (!isIOS) { audio ??= makeAlarm(); return; }
    if (!ctx) {
      ctx = new AudioContext();
      ctx.decodeAudioData(makeWav()).then((b) => { buffer = b; }).catch(console.error);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => { /* タップの前や、電話中など */ });
  } catch (e) { console.error(e); } // 音が使えなくても、タイマーは動かす
}
function beep() {
  if (!S.settings.sound) return;
  if (isIOS) {
    if (!buffer || ctx.state !== 'running') return; // 止まっているときに予約すると、次のタップで遅れて鳴ってしまう
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
    return;
  }
  if (!audio) return;
  audio.currentTime = 0;
  audio.play()?.catch(() => { /* 途中で止めたときや、再生が許可されないとき */ });
}
/** 鳴っている(予約済みの)終了の音と振動を止める */
function silence() {
  if (!ringing) return;
  ringing = false;
  audio?.pause();
  source?.stop();
  source = null;
  navigator.vibrate?.(0);
}

export function start(sec) {
  silence();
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
  prepare();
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
  // アプリを開き直したり、別のアプリから戻ったりすると音が止まっているので、次のタップで使えるようにする
  if (isIOS) document.addEventListener('click', () => { if (state) prepare(); });
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch { state = null; }
  if (state && state.endAt > Date.now()) run(); else stop();
}
