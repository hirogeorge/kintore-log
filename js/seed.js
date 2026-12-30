// 初期の種目とテンプレート
const ex = (id, name, part, start, step = 2.5, repMin = 8, repMax = 12) =>
  ({ id, name, part, start, step, repMin, repMax, hidden: false });

export const seedExercises = () => [
  ex('bench', 'ベンチプレス', '胸', 20),
  ex('incline-bench', 'インクラインベンチプレス', '胸', 20),
  ex('db-press', 'ダンベルプレス', '胸', 10, 2),
  ex('chest-press', 'チェストプレス', '胸', 20, 5),
  ex('pec-fly', 'ペックフライ', '胸', 20, 5, 10, 15),
  ex('deadlift', 'デッドリフト', '背中', 40, 5, 5, 8),
  ex('lat-pulldown', 'ラットプルダウン', '背中', 25, 5),
  ex('seated-row', 'シーテッドロー', '背中', 25, 5),
  ex('bent-row', 'ベントオーバーロウ', '背中', 20),
  ex('one-row', 'ワンハンドロウ', '背中', 10, 2),
  ex('squat', 'スクワット', '脚', 20),
  ex('leg-press', 'レッグプレス', '脚', 40, 10),
  ex('leg-extension', 'レッグエクステンション', '脚', 20, 5, 10, 15),
  ex('leg-curl', 'レッグカール', '脚', 20, 5, 10, 15),
  ex('rdl', 'ルーマニアンデッドリフト', '脚', 30),
  ex('calf-raise', 'カーフレイズ', '脚', 20, 5, 10, 15),
  ex('ohp', 'ショルダープレス', '肩', 20),
  ex('db-shoulder', 'ダンベルショルダープレス', '肩', 8, 2),
  ex('side-raise', 'サイドレイズ', '肩', 4, 1, 10, 15),
  ex('rear-delt', 'リアデルトフライ', '肩', 10, 5, 10, 15),
  ex('barbell-curl', 'バーベルカール', '腕', 15),
  ex('db-curl', 'ダンベルカール', '腕', 6, 1),
  ex('pushdown', 'トライセプスプレスダウン', '腕', 10, 2.5, 10, 15),
  ex('skull-crusher', 'スカルクラッシャー', '腕', 15),
  ex('ab-crunch', 'アブドミナルクランチ', '体幹', 20, 5, 10, 15),
  ex('back-extension', 'バックエクステンション', '体幹', 20, 5, 10, 15),
];

const tpl = (id, name, ids) => ({ id, name, items: ids.map((exerciseId) => ({ exerciseId, sets: 3 })) });
export const seedTemplates = () => [
  tpl('t-chest', '胸の日', ['bench', 'incline-bench', 'pec-fly', 'pushdown']),
  tpl('t-back', '背中の日', ['deadlift', 'lat-pulldown', 'seated-row', 'barbell-curl']),
  tpl('t-legs', '脚の日', ['squat', 'leg-press', 'leg-extension', 'leg-curl']),
  tpl('t-shoulder', '肩・腕の日', ['ohp', 'side-raise', 'db-curl', 'pushdown']),
  tpl('t-full', '全身', ['squat', 'bench', 'lat-pulldown', 'ohp']),
];
export const seedSettings = () => ({
  id: 'main', restSec: 90, weeklyGoal: 2, sound: true, vibrate: true, lastBackupAt: null, firstUsedAt: Date.now(),
});
