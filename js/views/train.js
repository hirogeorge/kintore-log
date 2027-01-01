// トレーニング画面(開始前 / 記録中)
import { S, save, del, newId, today, exById, active, makeItem } from '../store.js';
import { exerciseHistory, suggest, checkPR, streak, staleParts, volume, workSets, badges, sortWorkouts, isFinished, daysBetween } from '../logic.js';
import { esc, kg, kg1, setsText, jpDate, toNum, typedNum, toast, dialog, ask, pickExercise } from '../ui.js';
import * as timer from '../timer.js';
import { inIOSBrowser } from '../platform.js';

let root;
let starting = false; // 二重タップで2件作らないため
let sel = null; // 編集中のセット { i, s }

export function enter(el) {
  root = el;
  sel = null;
  root.onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (b) actions[b.dataset.a](b.dataset);
  };
  root.oninput = onTyping;
  root.onchange = onInput;
  render();
}
const render = () => (active() ? renderActive(active()) : renderIdle());

// ---- 開始前 ----
function renderIdle() {
  const st = streak(S.workouts, S.settings.weeklyGoal, today());
  const stale = staleParts(S.workouts, S.exercises, today());
  const finished = sortWorkouts(S.workouts.filter(isFinished));
  const since = Date.now() - (S.settings.lastBackupAt || S.settings.firstUsedAt || 0);
  const backup = finished.length && since > 30 * 86400000;
  const tpls = S.templates.map((t) => {
    const last = finished.filter((w) => w.templateId === t.id).pop();
    const d = last && daysBetween(last.date, today());
    const names = t.items.map((i) => exById(i.exerciseId)).filter((e) => e && !e.hidden).map((e) => e.name);
    return `<button class="tpl" data-a="start" data-id="${esc(t.id)}"><b>${esc(t.name)}</b>
      <span class="sub">${esc(names.join('、'))}</span>
      ${last ? `<span class="sub">前回: ${d === 0 ? '今日' : `${d}日前`}</span>` : ''}</button>`;
  }).join('');
  root.innerHTML = `<h1>トレーニング</h1>
    ${inIOSBrowser ? '<p class="note">📲 記録を始める前に、Safari の共有ボタンから「ホーム画面に追加」をして、ホーム画面のアイコンから開いてください。ここで付けた記録は、追加したアプリには引き継がれません。</p>' : ''}
    <div class="tiles">
      <div class="tile"><small>今週</small><b class="num">${st.thisWeek} / ${S.settings.weeklyGoal}日</b><small>${st.thisWeek >= S.settings.weeklyGoal ? '目標達成!' : `あと${S.settings.weeklyGoal - st.thisWeek}日で達成`}</small></div>
      <div class="tile"><small>連続達成</small><b class="num">${st.current}週</b><small>最長 ${st.best}週</small></div>
    </div>
    ${backup ? '<p class="note">💾 30日以上バックアップしていません。「設定」から書き出せます。</p>' : ''}
    ${stale.length ? `<p class="note">⏰ しばらく空いています: ${stale.map((x) => `${x.part}(${x.days}日)`).join('、')}</p>` : ''}
    <h2>メニューを選んで開始</h2>${tpls}
    <button class="wide" data-a="start">種目を自分で選んで開始</button>`;
}

// ---- 記録中 ----
function firstUndone(w, from = 0) {
  const n = w.items.length;
  for (let k = 0; k < n; k++) {
    const i = (from + k) % n;
    const s = w.items[i].sets.findIndex((x) => !x.done);
    if (s >= 0) return { i, s };
  }
  return null;
}
const rowText = (s) => `${kg(s.weight)} × ${s.reps}回`;

function renderActive(w) {
  if (!sel || !w.items[sel.i]?.sets[sel.s]) sel = firstUndone(w);
  const cards = w.items.map((item, i) => {
    const ex = exById(item.exerciseId);
    const hist = exerciseHistory(S.workouts, ex.id);
    const last = hist[hist.length - 1];
    const sug = suggest(hist, ex);
    const top = sug && sug.sets.reduce((a, b) => (b.weight > a.weight ? b : a));
    let no = 0;
    const rows = item.sets.map((s, j) => {
      const label = s.warmup ? 'W-up' : `${++no}`;
      if (sel && sel.i === i && sel.s === j) return editor(s, i, j, label, ex);
      return `<button class="set ${s.done ? 'done' : ''}" data-a="select" data-i="${i}" data-s="${j}">
        <span class="no">${label}</span><span class="val num" data-row="${i}-${j}">${rowText(s)}</span>
        <span class="mark">${s.done ? '✓ 完了' : ''}</span></button>`;
    }).join('');
    return `<section class="card"><div class="between"><h3>${esc(ex.name)}</h3><span class="sub">${ex.part}</span></div>
      <p class="sub">${last ? `前回 ${jpDate(last.date)}: ${setsText(last.sets)}` : '初めての種目です。無理のない重量から始めましょう'}</p>
      ${sug ? `<div class="suggest">${{ up: '⬆️', hold: '➡️', down: '⬇️' }[sug.type]} <b>今回 ${kg(top.weight)}・目標 ${ex.repMin}〜${ex.repMax}回</b><br>${sug.reason}</div>` : ''}
      ${rows}
      <div class="between"><button class="link" data-a="addSet" data-i="${i}">+ セット追加</button>
      <button class="link danger" data-a="removeItem" data-i="${i}">種目を外す</button></div></section>`;
  }).join('');
  const all = w.items.flatMap((x) => x.sets);
  root.innerHTML = `<div class="between"><h1>${esc(w.name)}</h1><span class="sub num">${all.filter((s) => s.done).length} / ${all.length} セット</span></div>
    ${cards}
    <button class="wide" data-a="addItem">+ 種目を追加</button>
    <button class="wide primary complete" style="margin-top:16px" data-a="finish">トレーニングを終了</button>
    <button class="wide link danger" data-a="discard">記録せずに中止</button>`;
}
function editor(s, i, j, label, ex) {
  const step = (f, unit, d, name) => `<div class="stepper">
    <button data-a="step" data-f="${f}" data-d="${-d}" aria-label="${name}を${d}${unit}減らす">−</button>
    <label><input type="number" inputmode="${f === 'weight' ? 'decimal' : 'numeric'}" step="any" min="0" data-f="${f}" value="${s[f]}" aria-label="${name}"><span>${unit}</span></label>
    <button data-a="step" data-f="${f}" data-d="${d}" aria-label="${name}を${d}${unit}増やす">+</button></div>`;
  return `<div class="editor" data-i="${i}" data-s="${j}">
    <div class="between"><b>${s.warmup ? 'ウォームアップ' : `${label}セット目`}</b>
      <label class="check sub"><input type="checkbox" data-f="warmup" ${s.warmup ? 'checked' : ''}>ウォームアップ</label></div>
    ${step('weight', 'kg', ex.step, '重量')}${step('reps', '回', 1, '回数')}
    ${s.done ? '<button class="wide" data-a="undo">完了を取り消す</button>' : '<button class="wide primary complete" data-a="complete">✓ 完了</button>'}
    <button class="link danger" data-a="delSet">このセットを削除</button></div>`;
}

/** 値を変更。重量は、まだ終えていない後続セットの同じ重量にも反映する */
function setValue(w, f, v, old = w.items[sel.i].sets[sel.s][f]) {
  const sets = w.items[sel.i].sets;
  sets[sel.s][f] = v;
  if (f === 'weight' && !sets[sel.s].done && !sets[sel.s].warmup) {
    sets.slice(sel.s + 1).forEach((s) => { if (!s.done && !s.warmup && s.weight === old) s.weight = v; });
  }
}
/** 入力中にアプリを離れても失わないよう、1文字ごとに保存する */
async function onTyping(e) {
  const { f } = e.target.dataset;
  const w = active();
  if (!f || f === 'warmup' || !w || !sel) return;
  const v = typedNum(e.target.value, { int: f === 'reps' });
  if (v == null) return;
  w.items[sel.i].sets[sel.s][f] = v;
  await save('workouts', w);
}
async function onInput(e) {
  const f = e.target.dataset.f;
  const w = active();
  if (!f || !w || !sel) return;
  const cur = w.items[sel.i].sets[sel.s];
  if (f === 'warmup') {
    cur.warmup = e.target.checked;
    render();
  } else {
    const old = Number(e.target.defaultValue); // 入力を始める前の値
    setValue(w, f, toNum(e.target.value, old, { int: f === 'reps' }), old);
    syncValues(w);
  }
  await save('workouts', w);
}
// 入力直後のタップを取りこぼさないよう、画面を作り直さずに数字だけ更新する
function syncValues(w) {
  const cur = w.items[sel.i].sets[sel.s];
  for (const f of ['weight', 'reps']) {
    const el = root.querySelector(`.editor input[data-f=${f}]`);
    el.value = el.defaultValue = cur[f];
  }
  for (const el of root.querySelectorAll('[data-row]')) {
    const [i, s] = el.dataset.row.split('-');
    el.textContent = rowText(w.items[i].sets[s]);
  }
}

const actions = {
  async start({ id }) {
    if (active() || starting) return;
    starting = true;
    const t = S.templates.find((x) => x.id === id);
    const items = (t?.items || [])
      .filter((i) => exById(i.exerciseId) && !exById(i.exerciseId).hidden)
      .map((i) => makeItem(i.exerciseId, i.sets));
    sel = null;
    try {
      await save('workouts', { id: newId(), name: t?.name || 'フリー', templateId: t?.id || null, date: today(), startedAt: Date.now(), endedAt: null, items });
    } finally { starting = false; }
    render();
    scrollTo(0, 0);
    if (!items.length) actions.addItem();
  },
  select({ i, s }) {
    sel = { i: +i, s: +s };
    render();
  },
  async step({ f, d }) {
    const w = active();
    const v = w.items[sel.i].sets[sel.s][f];
    setValue(w, f, toNum(v + Number(d), v, { int: f === 'reps' }));
    syncValues(w);
    await save('workouts', w);
  },
  async complete() {
    const w = active();
    const item = w.items[sel.i];
    const set = item.sets[sel.s];
    if (set.done) return;
    if (!(set.reps > 0)) { toast('回数を入力してください'); return; }
    timer.start(S.settings.restSec);
    const earlier = w.items.filter((x) => x.exerciseId === item.exerciseId).flatMap((x) => x.sets).filter((s) => s !== set);
    const pr = checkPR(exerciseHistory(S.workouts, item.exerciseId), earlier, set);
    set.done = true;
    const msg = [pr.weight && `最大重量 ${kg(set.weight)}`, pr.e1rm && '推定1RM'].filter(Boolean);
    toast(msg.length ? `🎉 自己ベスト更新! ${msg.join('・')}` : '記録しました', msg.length ? 4000 : 1200);
    sel = firstUndone(w, sel.i);
    render();
    root.querySelector('.editor')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    await save('workouts', w);
  },
  async undo() {
    const w = active();
    w.items[sel.i].sets[sel.s].done = false;
    render();
    await save('workouts', w);
  },
  async addSet({ i }) {
    const w = active();
    const { exerciseId, sets } = w.items[i];
    const ex = exById(exerciseId);
    const last = sets[sets.length - 1] || { weight: ex.start, reps: ex.repMin };
    sets.push({ weight: last.weight, reps: last.reps, warmup: false, done: false });
    sel = { i: +i, s: sets.length - 1 };
    render();
    await save('workouts', w);
  },
  async delSet() {
    const w = active();
    if (w.items[sel.i].sets[sel.s].done && !(await ask('完了したセットを削除しますか?', '削除', true))) return;
    w.items[sel.i].sets.splice(sel.s, 1);
    sel = null;
    render();
    await save('workouts', w);
  },
  async addItem() {
    const id = await pickExercise();
    const w = active();
    if (!id || !w) return;
    w.items.push(makeItem(id));
    sel = { i: w.items.length - 1, s: 0 };
    render();
    root.querySelector('.editor')?.scrollIntoView({ block: 'center' });
    await save('workouts', w);
  },
  async removeItem({ i }) {
    const w = active();
    if (w.items[i].sets.some((s) => s.done) && !(await ask('記録したセットごと、この種目を外しますか?', '外す', true))) return;
    w.items.splice(i, 1);
    sel = null;
    render();
    await save('workouts', w);
  },
  async discard() {
    const w = active();
    if (!(await ask('このトレーニングの記録をすべて捨てますか?', '捨てる', true))) return;
    await del('workouts', w.id);
    timer.stop();
    render();
    scrollTo(0, 0);
  },
  async finish() {
    const w = active();
    const all = w.items.flatMap((x) => x.sets);
    if (!all.some((s) => s.done)) { toast('完了したセットがまだありません'); return; }
    const left = all.filter((s) => !s.done).length;
    if (!(await ask(left ? `未完了の${left}セットは記録されません。終了しますか?` : 'トレーニングを終了しますか?', '終了する'))) return;

    const had = new Set(badges(S.workouts, S.settings.weeklyGoal, today()).filter((b) => b.earned).map((b) => b.id));
    const prs = [];
    for (const id of new Set(w.items.map((x) => x.exerciseId))) {
      const hist = exerciseHistory(S.workouts, id);
      const sets = w.items.filter((x) => x.exerciseId === id).flatMap((x) => x.sets).filter((s) => s.done);
      const hit = sets.map((s, k) => checkPR(hist, sets.slice(0, k), s));
      const kinds = [hit.some((h) => h.weight) && '最大重量', hit.some((h) => h.e1rm) && '推定1RM'].filter(Boolean);
      if (kinds.length) prs.push(`${exById(id).name}(${kinds.join('・')})`);
    }
    const items = w.items.map((x) => ({ ...x, sets: x.sets.filter((s) => s.done) })).filter((x) => x.sets.length);
    const finished = { ...w, items, endedAt: Date.now() };
    await save('workouts', finished);
    timer.stop();
    const got = badges(S.workouts, S.settings.weeklyGoal, today()).filter((b) => b.earned && !had.has(b.id));
    render();
    scrollTo(0, 0);
    await dialog(`<h3>お疲れさまでした!</h3>
      <p>${items.reduce((a, x) => a + workSets(x.sets).length, 0)}セット・総重量 ${kg1(volume(finished))}・${Math.max(1, Math.round((finished.endedAt - w.startedAt) / 60000))}分</p>
      ${prs.length ? `<p>🎉 自己ベスト: ${esc(prs.join('、'))}</p>` : ''}
      ${got.length ? `<p>${got.map((b) => `${b.icon} 「${b.label}」を獲得`).join('<br>')}</p>` : ''}
      <div class="acts"><button class="primary" data-value="ok">閉じる</button></div>`);
  },
};
