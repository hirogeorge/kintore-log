// 画面共通の部品
import { S } from './store.js';
import { PARTS } from './logic.js';

export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const kg = (n) => `${Math.round(n * 100) / 100}kg`;
export const kg1 = (n) => `${Math.round(n * 10) / 10}kg`;
export const jpDate = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return `${m}/${d}(${'日月火水木金土'[new Date(y, m - 1, d).getDay()]})`;
};
/** 60kg × 10, 9, 8 / 65kg × 6 */
export function setsText(sets) {
  const out = [];
  for (const s of sets) {
    const last = out[out.length - 1];
    if (last && last.w === s.weight) last.r.push(s.reps); else out.push({ w: s.weight, r: [s.reps] });
  }
  return out.map((g) => `${kg(g.w)} × ${g.r.join(', ')}`).join(' / ');
}
/** 数値入力を範囲内に整える。不正なら元の値 */
export function toNum(v, old, { min = 0, max = 999, int = false } = {}) {
  const n = String(v).trim() === '' ? NaN : Number(v);
  if (!Number.isFinite(n)) return old;
  const c = Math.min(max, Math.max(min, n));
  return int ? Math.round(c) : Math.round(c * 100) / 100;
}

/** 入力途中の値。そのまま使える数値なら返し、空欄や範囲外なら null */
export function typedNum(v, range) {
  const n = toNum(v, null, range);
  return n != null && n === Number(v) ? n : null;
}

let toastTimer;
export function toast(msg, ms = 2500) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/** ダイアログを開く。data-value のボタンで閉じ、その値を返す(閉じただけなら null) */
export function dialog(html, onOpen) {
  const d = document.getElementById('dialog');
  d.innerHTML = html;
  return new Promise((resolve) => {
    let value = null;
    d.onclick = (e) => {
      const b = e.target.closest('[data-value]');
      if (b) { value = b.dataset.value; d.close(); }
    };
    d.onclose = () => resolve(value);
    d.showModal();
    d.scrollTop = 0;
    onOpen?.(d);
  });
}
export const ask = async (msg, ok, danger = false) =>
  (await dialog(`<p>${esc(msg)}</p><div class="acts"><button data-value="">やめる</button>
    <button class="${danger ? 'danger' : 'primary'}" data-value="ok">${esc(ok)}</button></div>`)) === 'ok';

export function pickExercise() {
  const list = PARTS.map((p) => {
    const xs = S.exercises.filter((e) => e.part === p && !e.hidden);
    return xs.length ? `<h2>${p}</h2>${xs.map((e) => `<button class="pick" data-value="${esc(e.id)}">${esc(e.name)}</button>`).join('')}` : '';
  }).join('');
  return dialog(`<div class="between"><h3>種目を選ぶ</h3><button class="link" data-value="">閉じる</button></div>${list}`);
}
