import * as L from '../js/logic.js';
import * as db from '../js/db.js';
import { seedExercises, seedTemplates } from '../js/seed.js';
import { S } from '../js/store.js';
import * as timer from '../js/timer.js';
import { VERSION } from '../js/version.js';
import { detectIOS } from '../js/platform.js';

const lines = [];
let failed = 0;
async function test(name, fn) {
  try { await fn(); lines.push(`OK  ${name}`); } catch (e) { failed++; lines.push(`NG  ${name}: ${e.message}`); }
}
const eq = (a, b) => {
  const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
  if (x !== y) throw new Error(`${x} ≠ ${y}`);
};
const set = (weight, reps, o = {}) => ({ weight, reps, warmup: false, done: true, ...o });
let n = 0;
const wo = (date, sets, exerciseId = 'bench', o = {}) =>
  ({ id: `w${++n}`, name: '', date, startedAt: n, endedAt: n, items: [{ exerciseId, sets }], ...o });
const ex = { repMin: 8, repMax: 12, step: 2.5 };
const hist = (...rows) => rows.map((sets) => ({ date: '2026-01-01', sets }));

await test('版の番号: sw.js と version.js が同じで、更新用のファイルもオフライン対応の一覧にある', async () => {
  const sw = await (await fetch('../sw.js', { cache: 'no-store' })).text();
  eq(Number(sw.match(/VERSION = (\d+)/)[1]), VERSION);
  for (const f of ['js/update.js', 'js/version.js', 'js/platform.js']) eq(sw.includes(`'${f}'`), true);
});
await test('機種の判定: iPhone と iPad だけを見分ける', () => {
  const ios = (userAgent, maxTouchPoints) => detectIOS({ userAgent, maxTouchPoints });
  eq(ios('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)', 5), true);
  eq(ios('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), true); // iPad
  eq(ios('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0), false); // Mac
  eq(ios('Mozilla/5.0 (Linux; Android 16; Pixel 8)', 5), false);
  eq(ios('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10), false);
});
await test('推定1RM', () => {
  eq(L.e1rm(100, 1), 100); eq(L.e1rm(60, 10), 80);
  eq(L.e1rm(60, 13), null); eq(L.e1rm(0, 5), null); eq(L.e1rm(60, 0), null);
});
await test('週は月曜始まり(年またぎ)', () => {
  eq(L.weekStart('2026-12-30'), '2026-12-28'); eq(L.weekStart('2027-01-03'), '2026-12-28');
  eq(L.weekStart('2027-01-04'), '2027-01-04'); eq(L.addDays('2028-02-28', 1), '2028-02-29');
});
await test('履歴はウォームアップ・未完了・進行中を除く', () => {
  const h = L.exerciseHistory([
    wo('2026-01-02', [set(20, 10, { warmup: true }), set(60, 8), set(60, 8, { done: false })]),
    wo('2026-01-01', [set(55, 8)]),
    wo('2026-01-03', [set(99, 1)], 'bench', { endedAt: null }),
  ], 'bench');
  eq(h.map((x) => x.sets.map((s) => s.weight)), [[55], [60]]);
});
await test('履歴の表示: 同じ名前をまとめ、最初に行った順に並べる', () => {
  const w = ['背中', '肩', '背中'].map((name, i) => wo('2026-12-28', [set(i + 1, 1)], 'bench', { name }));
  const ids = w.map((x) => x.id);
  eq(L.groupByName(w).map((g) => [g.name, g.workouts.map((x) => x.id)]), [['背中', [ids[0], ids[2]]], ['肩', [ids[1]]]]);
  eq(w.map((x) => x.id), ids); eq(L.groupByName([]), []);
});
await test('自己ベスト: 初回は通知しない', () => eq(L.checkPR([], [], set(60, 10)), { weight: false, e1rm: false }));
await test('自己ベスト: 重量と推定1RMを別々に判定', () => {
  const h = hist([set(60, 10)]);
  eq(L.checkPR(h, [], set(62.5, 5)), { weight: true, e1rm: false });
  eq(L.checkPR(h, [], set(60, 11)), { weight: false, e1rm: true });
  eq(L.checkPR(h, [], set(60, 10)), { weight: false, e1rm: false });
  eq(L.checkPR(h, [set(62.5, 10)], set(62.5, 10)), { weight: false, e1rm: false });
  eq(L.checkPR(h, [], set(80, 5, { warmup: true })), { weight: false, e1rm: false });
});
await test('提案: 全セット上限で増量', () => {
  const s = L.suggest(hist([set(60, 12), set(60, 12)]), ex);
  eq([s.type, s.sets], ['up', [{ weight: 62.5, reps: 8 }, { weight: 62.5, reps: 8 }]]);
});
await test('提案: 途中なら同じ重量で+1回', () => {
  const s = L.suggest(hist([set(60, 12), set(60, 9)]), ex);
  eq([s.type, s.sets], ['hold', [{ weight: 60, reps: 12 }, { weight: 60, reps: 10 }]]);
});
await test('提案: 下限割れは1回なら維持、2回連続で減量', () => {
  eq(L.suggest(hist([set(60, 8)], [set(60, 7)]), ex).type, 'hold');
  const s = L.suggest(hist([set(60, 7)], [set(60, 6)]), ex);
  eq([s.type, s.sets[0]], ['down', { weight: 55, reps: 8 }]);
});
await test('提案: 軽い重量でも0以下にしない', () => {
  const s = (w) => L.suggest(hist([set(w, 5)], [set(w, 5)]), ex).sets[0].weight;
  eq([s(2.5), s(5)], [2.5, 2.5]);
});
await test('提案: 履歴なしは null / セット数合わせ', () => {
  eq(L.suggest([], ex), null);
  eq(L.fitSets([{ weight: 1 }, { weight: 2 }], 3), [{ weight: 1 }, { weight: 2 }, { weight: 2 }]);
});
await test('連続週数: 進行中の週は途切れにしない', () => {
  const w = ['2026-12-14', '2026-12-16', '2026-12-21', '2026-12-22', '2026-12-28'].map((d) => wo(d, [set(1, 1)]));
  eq(L.streak(w, 2, '2026-12-30'), { current: 2, best: 2, thisWeek: 1 });
  w.push(wo('2026-12-29', [set(1, 1)]));
  eq(L.streak(w, 2, '2026-12-30').current, 3);
  eq(L.streak(w, 2, '2027-01-12').current, 0);
});
await test('連続週数: 同じ日の2回は1日と数える', () =>
  eq(L.streak([wo('2026-12-28', [set(1, 1)]), wo('2026-12-28', [set(1, 1)])], 2, '2026-12-30').current, 0));
await test('部位別セット数と空いた部位', () => {
  const xs = seedExercises();
  const w = [wo('2026-12-28', [set(20, 9, { warmup: true }), set(60, 8), set(60, 8)]), wo('2026-12-23', [set(80, 8)], 'squat')];
  eq(L.setsByPart(w, xs, '2026-12-28')['胸'], 2); eq(L.setsByPart(w, xs, '2026-12-28')['脚'], 0);
  eq(L.staleParts(w, xs, '2026-12-30'), [{ part: '脚', days: 7 }]);
  eq(L.staleParts(w, xs, '2026-12-29'), []);
});
await test('初期データ: テンプレートの種目が存在し、IDが重複しない', () => {
  const ids = seedExercises().map((e) => e.id);
  eq(new Set(ids).size, ids.length);
  eq(seedTemplates().flatMap((t) => t.items).filter((i) => !ids.includes(i.exerciseId)), []);
});

const NAME = 'kintore-test';
const drop = () => new Promise((res, rej) => {
  const r = indexedDB.deleteDatabase(NAME); r.onsuccess = res; r.onerror = rej;
});
await drop();
await db.open(NAME);
await test('バックアップ: 書き出し→消去→読み込みで元に戻る', async () => {
  await db.put('workouts', wo('2026-12-28', [set(60, 8)]));
  const before = await db.exportData();
  const text = JSON.stringify(before);
  await db.importData({ ...before, workouts: [] });
  eq((await db.getAll('workouts')).length, 0);
  await db.importData(JSON.parse(text));
  const after = await db.exportData();
  eq({ ...after, exportedAt: 0 }, { ...before, exportedAt: 0 });
});
await test('バックアップ: 壊れたファイルは拒否し、記録は残る', async () => {
  const good = await db.exportData();
  const bad = [null, {}, { ...good, version: 2 }, { ...good, workouts: 'x' },
    { ...good, workouts: [wo('2026-12-28', [{ weight: '<b>', reps: 1 }])] },
    { ...good, workouts: [wo('2026-12-28', [set(1, 1)], 'unknown')] }, { ...good, settings: [] }];
  for (const b of bad) {
    let threw = false;
    try { await db.importData(b); } catch { threw = true; }
    eq(threw, true);
  }
  eq((await db.getAll('workouts')).length, 1);
});
db.close();
await drop();

// 休憩タイマー: 音と振動を偽物に差し替え、呼ばれた内容を記録する
const RealAudio = window.Audio;
let sounds = [];
let alarmUrl;
let vibes = [];
window.Audio = class {
  constructor(src) { alarmUrl = src; }
  play() { sounds.push('play'); return Promise.resolve(); }
  pause() { sounds.push('pause'); }
};
Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { vibes.push(p); return true; } });
const ring = (settings = { sound: true, vibrate: true }) => {
  timer.stop();
  sounds = [];
  vibes = [];
  S.settings = settings;
  timer.start(0); // 0秒なので、すぐに休憩終了になる
};
const PATTERN = [900, 450, 900, 450, 900];
await test('休憩終了: 音と振動が始まり、すぐには取り消されない', () => {
  ring();
  eq(sounds, ['play']); eq(vibes, [PATTERN]);
});
await test('休憩終了: 次の休憩を始めると音と振動が止まる', () => {
  ring();
  timer.start(60);
  eq(sounds, ['play', 'pause']); eq(vibes, [PATTERN, 0]);
});
await test('休憩終了: タイマーを止めると音と振動が止まる', () => {
  ring();
  timer.stop();
  eq(sounds, ['play', 'pause']); eq(vibes, [PATTERN, 0]);
  timer.stop();
  eq(vibes, [PATTERN, 0]);
});
await test('休憩終了: 設定で音を切ると鳴らない', () => {
  ring({ sound: false, vibrate: true });
  eq(sounds, []); eq(vibes, [PATTERN]);
});
await test('休憩終了: 音は再生でき、音楽を止めずに小さくする5秒以下の長さ', async () => {
  const a = new RealAudio(alarmUrl);
  await new Promise((ok, ng) => { a.onloadedmetadata = ok; a.onerror = () => ng(new Error('読み込めない')); });
  eq(Math.round(a.duration * 10) / 10, 2.7);
});
timer.stop();

document.getElementById('out').textContent = lines.join('\n');
document.getElementById('sum').textContent = failed ? `失敗 ${failed} 件` : `全 ${lines.length} 件成功`;
document.title = failed ? 'FAIL' : 'PASS';
