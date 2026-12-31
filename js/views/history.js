// 履歴画面(カレンダーと、記録の修正・削除)
import { S, save, del, today, exById } from '../store.js';
import { sortWorkouts, groupByName, isFinished, volume, addDays, weekStart } from '../logic.js';
import { esc, kg1, setsText, jpDate, toNum, typedNum, toast, ask, pickExercise } from '../ui.js';

let root;
let month; // "YYYY-MM"
let day;
let draft = null; // 修正中の記録

export function enter(el) {
  root = el;
  draft = null;
  const last = sortWorkouts(S.workouts.filter(isFinished)).pop();
  day = last ? last.date : today();
  month = day.slice(0, 7);
  root.onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (b) actions[b.dataset.a](b.dataset);
  };
  root.oninput = onTyping;
  root.onchange = onInput;
  render();
}
const render = () => (draft ? renderEdit() : renderCalendar());

/** 1回分の記録。修正と削除は、まとめて表示しているときも1回ごとに行う */
const session = (w, no) => `<div class="session">${no ? `<h4>${no}回目</h4>` : ''}
    ${w.items.map((i) => {
      const work = i.sets.filter((s) => !s.warmup);
      const warm = i.sets.filter((s) => s.warmup);
      return `<p><b>${esc(exById(i.exerciseId).name)}</b><br><span class="num">${work.length ? setsText(work) : ''}</span>
        ${warm.length ? `<span class="sub num">(W-up ${setsText(warm)})</span>` : ''}</p>`;
    }).join('')}
    <div class="between"><button class="link" data-a="edit" data-id="${esc(w.id)}">修正</button>
    <button class="link danger" data-a="remove" data-id="${esc(w.id)}">削除</button></div></div>`;

function renderCalendar() {
  const [y, m] = month.split('-').map(Number);
  const list = sortWorkouts(S.workouts.filter(isFinished));
  const has = new Set(list.map((w) => w.date));
  const count = new Set(list.filter((w) => w.date.startsWith(month)).map((w) => w.date)).size;
  let cells = '';
  let d = weekStart(`${month}-01`);
  do {
    for (let i = 0; i < 7; i++, d = addDays(d, 1)) {
      if (!d.startsWith(month)) { cells += '<span></span>'; continue; }
      const cls = [has.has(d) && 'has', d === today() && 'today', d === day && 'sel'].filter(Boolean).join(' ');
      cells += `<button class="${cls}" data-a="day" data-d="${d}" aria-label="${jpDate(d)}${has.has(d) ? ' 記録あり' : ''}">${Number(d.slice(8))}</button>`;
    }
  } while (d.startsWith(month));
  const detail = groupByName(list.filter((w) => w.date === day)).map(({ name, workouts }) => `<section class="card">
    <div class="between"><h3>${esc(name)}</h3><span class="sub">総重量 ${kg1(workouts.reduce((a, w) => a + volume(w), 0))}</span></div>
    ${workouts.map((w, i) => session(w, workouts.length > 1 ? i + 1 : 0)).join('')}</section>`).join('');
  root.innerHTML = `<h1>履歴</h1>
    <section class="card"><div class="between"><button data-a="move" data-n="-1" aria-label="前の月">‹</button>
      <b>${y}年${m}月 <span class="sub">${count}日</span></b><button data-a="move" data-n="1" aria-label="次の月">›</button></div>
      <div class="cal" style="margin-top:8px">${[...'月火水木金土日'].map((x) => `<small>${x}</small>`).join('')}${cells}</div></section>
    ${day.startsWith(month) ? `<h2>${jpDate(day)}</h2>${detail || '<p class="sub">この日の記録はありません。</p>'}` : ''}`;
}

function renderEdit() {
  root.innerHTML = `<h1>記録を修正</h1>
    <label class="field"><span>日付</span><input type="date" data-f="date" max="${today()}" value="${draft.date}"></label>
    ${draft.items.map((item, i) => `<section class="card"><h3>${esc(exById(item.exerciseId).name)}</h3>
      ${item.sets.map((s, j) => `<div class="eset">
        <label>重量 kg<input type="number" inputmode="decimal" step="any" min="0" data-f="weight" data-i="${i}" data-s="${j}" value="${s.weight}"></label>
        <label>回数<input type="number" inputmode="numeric" min="1" data-f="reps" data-i="${i}" data-s="${j}" value="${s.reps}"></label>
        <label>W-up<br><input type="checkbox" data-f="warmup" data-i="${i}" data-s="${j}" ${s.warmup ? 'checked' : ''}></label>
        <button class="link danger" data-a="delSet" data-i="${i}" data-s="${j}" aria-label="セットを削除">✕</button></div>`).join('')}
      <button class="link" data-a="addSet" data-i="${i}">+ セット追加</button></section>`).join('')}
    <button class="wide" data-a="addItem">+ 種目を追加</button>
    <div class="row" style="margin-top:16px"><button class="grow" data-a="cancel">やめる</button><button class="grow primary" data-a="save">保存</button></div>`;
}
function onTyping(e) {
  const { f, i, s } = e.target.dataset;
  if (!draft || (f !== 'weight' && f !== 'reps')) return;
  const v = typedNum(e.target.value, f === 'reps' ? { int: true, min: 1 } : {});
  if (v != null) draft.items[i].sets[s][f] = v;
}
function onInput(e) {
  const { f, i, s } = e.target.dataset;
  if (!draft || !f) return;
  if (f === 'date') {
    if (e.target.value && e.target.value <= today()) draft.date = e.target.value; else e.target.value = draft.date;
    return;
  }
  const set = draft.items[i].sets[s];
  if (f === 'warmup') { set.warmup = e.target.checked; return; }
  set[f] = toNum(e.target.value, Number(e.target.defaultValue), f === 'reps' ? { int: true, min: 1 } : {});
  e.target.value = e.target.defaultValue = set[f];
}

const actions = {
  move({ n }) {
    const [y, m] = month.split('-').map(Number);
    const t = y * 12 + (m - 1) + Number(n);
    month = `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
    render();
  },
  day({ d }) { day = d; render(); },
  edit({ id }) {
    draft = structuredClone(S.workouts.find((w) => w.id === id));
    render();
    scrollTo(0, 0);
  },
  async remove({ id }) {
    if (!(await ask('この記録を削除しますか? 元に戻せません。', '削除', true))) return;
    await del('workouts', id);
    render();
  },
  addSet({ i }) {
    const { sets, exerciseId } = draft.items[i];
    const last = sets[sets.length - 1] || { weight: exById(exerciseId).start, reps: exById(exerciseId).repMin };
    sets.push({ weight: last.weight, reps: last.reps, warmup: false, done: true });
    render();
  },
  delSet({ i, s }) { draft.items[i].sets.splice(s, 1); render(); },
  async addItem() {
    const id = await pickExercise();
    if (!id || !draft) return;
    draft.items.push({ exerciseId: id, sets: [{ weight: exById(id).start, reps: exById(id).repMin, warmup: false, done: true }] });
    render();
  },
  cancel() { draft = null; render(); },
  async save() {
    const row = { ...draft, items: draft.items.filter((i) => i.sets.length) };
    if (!row.items.length) { toast('セットがありません。記録ごと消すときは「削除」を使ってください', 4000); return; }
    await save('workouts', row);
    day = row.date;
    month = day.slice(0, 7);
    draft = null;
    render();
    scrollTo(0, 0);
    toast('保存しました');
  },
};
