// 成長画面
import { S, today, exById } from '../store.js';
import { PARTS, streak, badges, setsByPart, weekStart, addDays, exerciseHistory, bests, e1rm } from '../logic.js';
import { esc, kg, kg1, jpDate } from '../ui.js';
import { lineChart } from '../chart.js';

let root;
let exId = null;

export function enter(el) {
  root = el;
  root.onchange = (e) => {
    if (e.target.id === 'ex') { exId = e.target.value; renderExercise(); }
  };
  render();
}
function render() {
  const goal = S.settings.weeklyGoal;
  const st = streak(S.workouts, goal, today());
  const monday = weekStart(today());
  const now = setsByPart(S.workouts, S.exercises, monday);
  const prev = setsByPart(S.workouts, S.exercises, addDays(monday, -7));
  const max = Math.max(10, ...Object.values(now));
  const used = S.exercises.filter((e) => exerciseHistory(S.workouts, e.id).length);
  if (!used.some((e) => e.id === exId)) {
    // 最初は、いちばん多く記録している種目を表示
    exId = used.length ? used.reduce((a, b) => (exerciseHistory(S.workouts, b.id).length > exerciseHistory(S.workouts, a.id).length ? b : a)).id : null;
  }
  root.innerHTML = `<h1>成長</h1>
    <section class="card"><h3>種目別の伸び</h3>
      ${exId ? `<label class="field"><span>種目</span><select id="ex">${PARTS.map((p) => {
        const xs = used.filter((e) => e.part === p);
        return xs.length ? `<optgroup label="${p}">${xs.map((e) => `<option value="${esc(e.id)}" ${e.id === exId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</optgroup>` : '';
      }).join('')}</select></label><div id="exbody"></div>` : '<p class="sub">トレーニングを記録すると、ここにグラフが表示されます。</p>'}</section>
    <section class="card"><h3>今週の部位別セット数</h3><p class="sub">ウォームアップを除く</p>
      ${PARTS.map((p) => `<div class="hbar"><span>${p}</span><div class="track">${now[p] ? `<div class="fill" style="width:${(now[p] / max) * 100}%"></div>` : ''}</div>
        <span class="num">${now[p]} <span class="sub">先週 ${prev[p]}</span></span></div>`).join('')}</section>
    <div class="tiles"><div class="tile"><small>連続達成(週${goal}日)</small><b class="num">${st.current}週</b></div>
      <div class="tile"><small>最長</small><b class="num">${st.best}週</b></div></div>
    <h2>バッジ</h2><div class="badges">${badges(S.workouts, goal, today()).map((b) => `<div class="badge ${b.earned ? '' : 'off'}"><i aria-hidden="true">${b.icon}</i>${b.label}<br>
      <small class="num">${b.earned ? '獲得' : `${Math.floor(b.value * 10) / 10} / ${b.target}`}</small></div>`).join('')}</div>`;
  if (exId) renderExercise();
}
function renderExercise() {
  const hist = exerciseHistory(S.workouts, exId);
  const b = bests(hist);
  const points = hist.map((h) => {
    const top = h.sets.map((s) => ({ s, v: e1rm(s.weight, s.reps) })).filter((x) => x.v != null).sort((p, q) => q.v - p.v)[0];
    return top && { date: h.date, value: top.v, note: `${kg(top.s.weight)}×${top.s.reps}` };
  }).filter(Boolean);
  const el = root.querySelector('#exbody');
  el.innerHTML = `<div class="tiles">
      <div class="tile"><small>最大重量</small><b class="num">${b.weight ? kg(b.weight.value) : '−'}</b><small>${b.weight ? `${b.weight.reps}回 ${jpDate(b.weight.date)}` : ''}</small></div>
      <div class="tile"><small>推定1RM</small><b class="num">${b.e1rm ? kg1(b.e1rm.value) : '−'}</b><small>${b.e1rm ? `${kg(b.e1rm.weight)}×${b.e1rm.reps} ${jpDate(b.e1rm.date)}` : ''}</small></div></div>
    ${points.length ? `<p class="sub">推定1RMの推移(kg)</p><div class="chart"></div>
      <details><summary>数値で見る</summary><table><thead><tr><th>日付</th><th>推定1RM</th><th>セット</th></tr></thead>
      <tbody class="num">${[...points].reverse().map((p) => `<tr><td>${p.date.slice(0, 4)}/${jpDate(p.date)}</td><td>${kg1(p.value)}</td><td>${p.note}</td></tr>`).join('')}</tbody></table></details>`
      : '<p class="sub">推定1RMは、12回以下のセットから計算します。</p>'}
    <p class="sub">推定1RM: 1回だけ挙げられる最大重量の目安です。</p>`;
  if (points.length) lineChart(el.querySelector('.chart'), points, `${exById(exId).name}の推定1RMの推移。最新は${kg1(points[points.length - 1].value)}`);
}
