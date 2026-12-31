// 計算ルール。画面や保存処理には依存しない。

export const PARTS = ['胸', '背中', '脚', '肩', '腕', '体幹'];
const DAY = 86400000;

// ---- 日付("YYYY-MM-DD" のローカル日付で扱う) ----
export function toKey(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const utc = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export function addDays(key, n) {
  return new Date(utc(key) + n * DAY).toISOString().slice(0, 10);
}
export function daysBetween(from, to) {
  return Math.round((utc(to) - utc(from)) / DAY);
}
/** その日を含む週の月曜日 */
export function weekStart(key) {
  const dow = new Date(utc(key)).getUTCDay();
  return addDays(key, -((dow + 6) % 7));
}

// ---- 記録の取り出し ----
export const isFinished = (w) => w.endedAt != null;
/** 計算対象のセット(完了済み・ウォームアップ以外・1回以上) */
export const workSets = (sets) => sets.filter((s) => s.done && !s.warmup && s.reps > 0);

export function sortWorkouts(workouts) {
  return [...workouts].sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);
}

/** 同じ名前のトレーニングをまとめる。並びは、その名前が最初に出てきた順 */
export function groupByName(workouts) {
  const map = new Map();
  for (const w of workouts) {
    if (!map.has(w.name)) map.set(w.name, []);
    map.get(w.name).push(w);
  }
  return [...map].map(([name, rows]) => ({ name, workouts: rows }));
}

/** 種目の履歴(古い順)。終了済みで、対象セットがあるトレーニングだけを返す */
export function exerciseHistory(workouts, exerciseId) {
  return sortWorkouts(workouts.filter(isFinished))
    .map((w) => ({
      date: w.date,
      workoutId: w.id,
      sets: workSets(w.items.filter((i) => i.exerciseId === exerciseId).flatMap((i) => i.sets)),
    }))
    .filter((h) => h.sets.length > 0);
}

// ---- 推定1RMと自己ベスト ----
export function e1rm(weight, reps) {
  if (!(weight > 0) || !(reps >= 1) || reps > 12) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}
export function bestE1rm(sets) {
  const v = sets.map((s) => e1rm(s.weight, s.reps)).filter((x) => x != null);
  return v.length ? Math.max(...v) : null;
}
export function bests(history) {
  let weight = null;
  let rm = null;
  for (const h of history) {
    for (const s of h.sets) {
      if (s.weight > 0 && (!weight || s.weight > weight.value)) {
        weight = { value: s.weight, reps: s.reps, date: h.date };
      }
      const v = e1rm(s.weight, s.reps);
      if (v != null && (!rm || v > rm.value + 1e-9)) {
        rm = { value: v, weight: s.weight, reps: s.reps, date: h.date };
      }
    }
  }
  return { weight, e1rm: rm };
}
/**
 * 自己ベスト判定。
 * history: 過去の履歴 / earlier: 今回のトレーニングで先に終えたセット
 */
export function checkPR(history, earlier, set) {
  const none = { weight: false, e1rm: false };
  if (!history.length || set.warmup || !(set.reps > 0) || !(set.weight > 0)) return none;
  const b = bests([...history, { date: '', sets: workSets(earlier) }]);
  const rm = e1rm(set.weight, set.reps);
  return {
    weight: !!b.weight && set.weight > b.weight.value,
    e1rm: rm != null && !!b.e1rm && rm > b.e1rm.value + 1e-9,
  };
}

// ---- 次回の提案 ----
const round2 = (n) => Math.round(n * 100) / 100;
function reduce(weight, step) {
  if (!(weight > 0)) return weight;
  let w = round2(Math.round((weight * 0.9) / step) * step);
  if (w >= weight) w = round2(weight - step);
  return w > 0 ? w : weight;
}
/** 戻り値: { type, sets: [{weight, reps}], reason } / 履歴がなければ null */
export function suggest(history, ex) {
  if (!history.length) return null;
  const last = history[history.length - 1].sets;
  const prev = history[history.length - 2]?.sets;
  const missed = (sets) => sets.some((s) => s.reps < ex.repMin);

  if (last.every((s) => s.reps >= ex.repMax)) {
    return {
      type: 'up',
      sets: last.map((s) => ({ weight: round2(s.weight + ex.step), reps: ex.repMin })),
      reason: `前回は全セット${ex.repMax}回を達成。重量を上げましょう`,
    };
  }
  if (prev && missed(last) && missed(prev)) {
    return {
      type: 'down',
      sets: last.map((s) => ({ weight: reduce(s.weight, ex.step), reps: ex.repMin })),
      reason: `2回続けて${ex.repMin}回に届かず。少し軽くして立て直しましょう`,
    };
  }
  return {
    type: 'hold',
    sets: last.map((s) => ({ weight: s.weight, reps: Math.min(s.reps + 1, ex.repMax) })),
    reason: '同じ重量で、回数を1回増やしましょう',
  };
}
/** セット数を n に合わせる(足りない分は最後のセットを繰り返す) */
export function fitSets(sets, n) {
  return Array.from({ length: n }, (_, i) => ({ ...sets[Math.min(i, sets.length - 1)] }));
}

// ---- 習慣化 ----
/** 週(月曜)ごとの実施日数 */
export function daysPerWeek(workouts) {
  const map = new Map();
  for (const d of new Set(workouts.filter(isFinished).map((w) => w.date))) {
    const k = weekStart(d);
    map.set(k, (map.get(k) || 0) + 1);
  }
  return map;
}
export function streak(workouts, goal, today) {
  const weeks = daysPerWeek(workouts);
  const ok = (k) => (weeks.get(k) || 0) >= goal;
  const thisWeek = weekStart(today);
  let current = ok(thisWeek) ? 1 : 0; // 進行中の週は未達でも途切れにしない
  for (let k = addDays(thisWeek, -7); ok(k); k = addDays(k, -7)) current++;
  let best = 0;
  for (const k of weeks.keys()) {
    if (!ok(k) || ok(addDays(k, -7))) continue;
    let n = 0;
    for (let j = k; ok(j); j = addDays(j, 7)) n++;
    best = Math.max(best, n);
  }
  return { current, best, thisWeek: weeks.get(thisWeek) || 0 };
}
export function setsByPart(workouts, exercises, monday) {
  const part = new Map(exercises.map((e) => [e.id, e.part]));
  const out = Object.fromEntries(PARTS.map((p) => [p, 0]));
  for (const w of workouts) {
    if (!isFinished(w) || weekStart(w.date) !== monday) continue;
    for (const i of w.items) {
      const p = part.get(i.exerciseId);
      if (p in out) out[p] += workSets(i.sets).length;
    }
  }
  return out;
}
/** 記録したことがあり、7日以上空いている部位(空きが長い順) */
export function staleParts(workouts, exercises, today, limit = 7) {
  const part = new Map(exercises.map((e) => [e.id, e.part]));
  const last = new Map();
  for (const w of workouts.filter(isFinished)) {
    for (const i of w.items) {
      const p = part.get(i.exerciseId);
      if (!p || !workSets(i.sets).length) continue;
      if (!last.has(p) || last.get(p) < w.date) last.set(p, w.date);
    }
  }
  return [...last]
    .map(([p, d]) => ({ part: p, days: daysBetween(d, today) }))
    .filter((x) => x.days >= limit)
    .sort((a, b) => b.days - a.days);
}
export function volume(w) {
  return w.items.flatMap((i) => workSets(i.sets)).reduce((a, s) => a + s.weight * s.reps, 0);
}
export function badges(workouts, goal, today) {
  const done = workouts.filter(isFinished);
  const count = done.length;
  const tons = done.reduce((a, w) => a + volume(w), 0) / 1000;
  const best = streak(workouts, goal, today).best;
  const make = (icon, targets, value, name, unit) =>
    targets.map((t) => ({ id: `${name}${t}`, icon, label: `${name}${t}${unit}`, earned: value >= t, value, target: t }));
  return [
    ...make('🏋️', [1, 10, 30, 50, 100], count, '通算', '回'),
    ...make('🔥', [4, 12, 26, 52], best, '連続', '週'),
    ...make('🏔️', [10, 50, 100, 500], tons, '総重量', 't'),
  ];
}
