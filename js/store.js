// 画面で共有するデータ
import * as db from './db.js';
import { toKey, exerciseHistory, suggest, fitSets } from './logic.js';

export const S = { exercises: [], templates: [], workouts: [], settings: null };

export async function load() {
  // 保存先は ID 順で返すので、登録順(order)に並べ直す
  for (const s of ['exercises', 'templates', 'workouts']) {
    S[s] = (await db.getAll(s)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  S.settings = (await db.getAll('settings')).find((x) => x.id === 'main');
}
export async function save(store, row) {
  // 続けて変更しても前の変更を失わないよう、先に画面側のデータへ反映する
  if (store === 'settings') S.settings = row;
  else {
    const i = S[store].findIndex((r) => r.id === row.id);
    if (i < 0) S[store].push(row); else S[store][i] = row;
  }
  await db.put(store, row);
}
export async function del(store, id) {
  await db.remove(store, id);
  S[store] = S[store].filter((r) => r.id !== id);
}
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const today = () => toKey(new Date());
export const exById = (id) => S.exercises.find((e) => e.id === id);
export const active = () => S.workouts.find((w) => w.endedAt == null);

/** 提案(なければ初期重量)を入力済みにした種目を作る */
export function makeItem(exerciseId, count) {
  const ex = exById(exerciseId);
  const s = suggest(exerciseHistory(S.workouts, exerciseId), ex);
  const base = s ? s.sets : [{ weight: ex.start, reps: ex.repMin }];
  const sets = fitSets(base, count || (s ? s.sets.length : 3));
  return { exerciseId, sets: sets.map((x) => ({ ...x, warmup: false, done: false })) };
}
