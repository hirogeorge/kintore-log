// IndexedDB への保存と、バックアップの書き出し・読み込み
import { seedExercises, seedTemplates, seedSettings } from './seed.js';
import { PARTS } from './logic.js';

const STORES = ['exercises', 'templates', 'workouts', 'settings'];
let db;

const done = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error || new Error('保存が中断されました'));
});
const result = (req) => new Promise((res, rej) => {
  req.onsuccess = () => res(req.result);
  req.onerror = () => rej(req.error);
});

export async function open(name = 'kintore-log') {
  const req = indexedDB.open(name, 1);
  req.onupgradeneeded = () => {
    for (const s of STORES) req.result.createObjectStore(s, { keyPath: 'id' });
    const put = (s, rows) => rows.forEach((r, order) => req.transaction.objectStore(s).put({ ...r, order }));
    put('exercises', seedExercises());
    put('templates', seedTemplates());
    put('settings', [seedSettings()]);
  };
  db = await result(req);
  db.onversionchange = () => db.close();
}
export const close = () => db.close();
export const getAll = (store) => result(db.transaction(store).objectStore(store).getAll());
export function put(store, value) {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  return done(tx);
}
export function remove(store, id) {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(id);
  return done(tx);
}

export async function exportData() {
  const out = { app: 'kintore-log', version: 1, exportedAt: new Date().toISOString() };
  for (const s of STORES) out[s] = await getAll(s);
  return out;
}

/** 形式が正しくなければ、理由を付けてエラーにする */
export function validate(data) {
  const need = (ok, what) => { if (!ok) throw new Error(`バックアップの形式が正しくありません(${what})`); };
  const str = (v) => typeof v === 'string' && v.length > 0;
  const num = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  need(data && data.app === 'kintore-log', 'このアプリのファイルではありません');
  need(data.version === 1, '対応していないバージョン');
  for (const s of STORES) {
    need(Array.isArray(data[s]) && data[s].every((r) => r && str(r.id)), s);
    need(new Set(data[s].map((r) => r.id)).size === data[s].length, `${s}の重複`);
  }
  for (const e of data.exercises) {
    need(str(e.name) && PARTS.includes(e.part) && num(e.start) && num(e.step) && e.step > 0
      && num(e.repMin) && e.repMin >= 1 && num(e.repMax) && e.repMax >= e.repMin, '種目');
  }
  const ids = new Set(data.exercises.map((e) => e.id));
  for (const t of data.templates) {
    need(str(t.name) && Array.isArray(t.items)
      && t.items.every((i) => i && ids.has(i.exerciseId) && num(i.sets) && i.sets >= 1 && i.sets <= 20), 'テンプレート');
  }
  for (const w of data.workouts) {
    need(/^\d{4}-\d{2}-\d{2}$/.test(w.date) && !Number.isNaN(Date.parse(w.date)) && num(w.startedAt)
      && (w.endedAt == null || num(w.endedAt)) && typeof w.name === 'string' && Array.isArray(w.items), 'トレーニング');
    for (const i of w.items) {
      need(i && ids.has(i.exerciseId) && Array.isArray(i.sets)
        && i.sets.every((s) => s && num(s.weight) && num(s.reps)), 'セット');
    }
  }
  const st = data.settings.find((s) => s.id === 'main');
  need(st && num(st.restSec) && st.restSec >= 1 && num(st.weeklyGoal) && st.weeklyGoal >= 1 && st.weeklyGoal <= 7, '設定');
}

/** 今の記録をすべて置き換える。途中で失敗した場合は元のまま残る */
export async function importData(data) {
  validate(data);
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) {
    tx.objectStore(s).clear();
    data[s].forEach((r) => tx.objectStore(s).put(r));
  }
  return done(tx);
}
