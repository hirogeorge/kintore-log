// 設定画面
import { S, save, del, load, newId, exById } from '../store.js';
import { PARTS, toKey } from '../logic.js';
import { exportData, importData, validate } from '../db.js';
import { esc, kg, toNum, typedNum, toast, dialog, ask, pickExercise } from '../ui.js';
import * as timer from '../timer.js';
import { VERSION } from '../version.js';
import { isIOS } from '../platform.js';

let root;
export function enter(el) {
  root = el;
  root.onclick = (e) => {
    const b = e.target.closest('[data-a]');
    if (b) actions[b.dataset.a](b.dataset);
  };
  root.oninput = onTyping;
  root.onchange = onInput;
  render();
}
function render() {
  const s = S.settings;
  root.innerHTML = `<div class="between"><h1>設定</h1><span class="sub num">Ver. ${VERSION}</span></div>
    <section class="card"><h3>記録</h3>
      <label class="field"><span>休憩時間(秒)</span><input type="number" inputmode="numeric" data-f="restSec" value="${s.restSec}"></label>
      <label class="field"><span>週の目標日数(1〜7)</span><input type="number" inputmode="numeric" data-f="weeklyGoal" value="${s.weeklyGoal}"></label>
      <label class="check"><input type="checkbox" data-f="sound" ${s.sound ? 'checked' : ''}>休憩終了時に音を鳴らす</label>
      ${isIOS ? '<p class="sub">iPhone では振動は使えません。消音モードのときは、音も鳴らないことがあります。</p>'
    : `<label class="check"><input type="checkbox" data-f="vibrate" ${s.vibrate ? 'checked' : ''}>休憩終了時に振動させる</label>`}</section>
    <section class="card"><h3>バックアップ</h3>
      <p class="sub">記録はこのスマホの中だけにあります。機種変更や故障に備えて、書き出したファイルを ${isIOS ? 'iCloud Drive' : 'Google ドライブ'} などに保存してください。</p>
      <p class="sub">最後の書き出し: ${s.lastBackupAt ? toKey(new Date(s.lastBackupAt)).replaceAll('-', '/') : 'まだありません'}</p>
      <div class="row"><button class="grow primary" data-a="exportFile">書き出す</button><button class="grow" data-a="importFile">読み込む</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden></section>
    <section class="card"><h3>テンプレート</h3>
      ${S.templates.map((t) => `<button class="set" data-a="template" data-id="${esc(t.id)}"><span class="val">${esc(t.name)}</span><span class="sub">${t.items.length}種目</span></button>`).join('')}
      <button class="link" data-a="template">+ テンプレートを作る</button></section>
    <section class="card"><h3>種目</h3>
      ${PARTS.map((p) => `<details><summary>${p}(${S.exercises.filter((e) => e.part === p).length})</summary>
        ${S.exercises.filter((e) => e.part === p).map((e) => `<button class="set" data-a="exercise" data-id="${esc(e.id)}"><span class="val" style="font-size:16px">${esc(e.name)}</span>
          <span class="sub">${e.hidden ? '非表示' : `${e.repMin}〜${e.repMax}回 / +${kg(e.step)}`}</span></button>`).join('')}</details>`).join('')}
      <button class="link" data-a="exercise">+ 種目を作る</button></section>`;
}
const range = (f) => ({ int: true, ...(f === 'weeklyGoal' ? { min: 1, max: 7 } : { min: 10, max: 900 }) });
/** 入力中にアプリを離れても失わないよう、1文字ごとに保存する */
async function onTyping(e) {
  const { f } = e.target.dataset;
  if (!f || e.target.type === 'checkbox') return;
  const v = typedNum(e.target.value, range(f));
  if (v != null) await save('settings', { ...S.settings, [f]: v });
}
async function onInput(e) {
  if (e.target.id === 'file') { await readFile(e.target); return; }
  const { f } = e.target.dataset;
  if (!f) return;
  const s = { ...S.settings };
  if (e.target.type === 'checkbox') s[f] = e.target.checked;
  else {
    s[f] = toNum(e.target.value, Number(e.target.defaultValue), range(f)); // 空欄なら入力前の値に戻す
    e.target.value = e.target.defaultValue = s[f];
  }
  await save('settings', s);
}
async function readFile(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
    validate(data);
  } catch (e) {
    toast(e instanceof SyntaxError ? 'バックアップのファイルではありません' : e.message, 5000);
    return;
  }
  const msg = `今の記録(${S.workouts.length}件)をすべて消して、ファイルの記録(${data.workouts.length}件)に置き換えます。よろしいですか?`;
  if (!(await ask(msg, '置き換える', true))) return;
  await importData(data);
  timer.stop();
  await load();
  render();
  toast('読み込みました');
}

const actions = {
  async exportFile() {
    const data = await exportData();
    const file = new File([JSON.stringify(data)], `kintore-backup-${toKey(new Date())}.json`, { type: 'application/json' });
    // iPhone のホーム画面のアプリではダウンロードできないことがあるので、共有メニューから保存してもらう
    const share = isIOS && navigator.canShare?.({ files: [file] });
    if (share) {
      try { await navigator.share({ files: [file] }); } catch (e) {
        if (e.name !== 'AbortError') throw e;
        return; // 共有メニューを閉じただけなら、書き出したことにしない
      }
    } else {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    await save('settings', { ...S.settings, lastBackupAt: Date.now() });
    render();
    toast(share ? '書き出しました' : '「ダウンロード」フォルダに書き出しました', 4000);
  },
  importFile() { root.querySelector('#file').click(); },

  async exercise({ id }) {
    const e = id ? exById(id) : { name: '', part: '胸', start: 20, step: 2.5, repMin: 8, repMax: 12, hidden: false, order: Date.now() };
    const num = (f, label) => `<label class="field grow"><span>${label}</span><input type="number" inputmode="decimal" step="any" name="${f}" value="${e[f]}"></label>`;
    const v = await dialog(`<h3>${id ? '種目を編集' : '種目を作る'}</h3>
      <label class="field"><span>名前</span><input name="name" maxlength="40" value="${esc(e.name)}"></label>
      <label class="field"><span>部位</span><select name="part">${PARTS.map((p) => `<option ${p === e.part ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <div class="row">${num('repMin', '目標回数(下限)')}${num('repMax', '目標回数(上限)')}</div>
      <div class="row">${num('step', '重量の増加幅 kg')}${num('start', '最初の重量 kg')}</div>
      ${id ? `<label class="check"><input type="checkbox" name="hidden" ${e.hidden ? 'checked' : ''}>使わないので非表示にする(記録は残る)</label>` : ''}
      <div class="acts"><button data-value="">やめる</button><button class="primary" data-value="ok">保存</button></div>`);
    if (v !== 'ok') return;
    const d = document.getElementById('dialog');
    const get = (n) => d.querySelector(`[name=${n}]`);
    const name = get('name').value.trim();
    if (!name) { toast('名前が空のため、保存しませんでした'); return; }
    const repMin = toNum(get('repMin').value, e.repMin, { int: true, min: 1, max: 100 });
    await save('exercises', {
      ...e, id: id || newId(), name, part: get('part').value, repMin,
      repMax: toNum(get('repMax').value, e.repMax, { int: true, min: repMin, max: 100 }),
      step: toNum(get('step').value, e.step, { min: 0.25, max: 50 }),
      start: toNum(get('start').value, e.start),
      hidden: get('hidden')?.checked || false,
    });
    render();
    toast('保存しました');
  },

  async template({ id }) {
    const t = id ? structuredClone(S.templates.find((x) => x.id === id)) : { id: newId(), name: '', items: [], order: Date.now() };
    for (;;) {
      const v = await dialog(`<h3>${id ? 'テンプレートを編集' : 'テンプレートを作る'}</h3>
        <label class="field"><span>名前</span><input name="name" maxlength="30" value="${esc(t.name)}"></label>
        ${t.items.map((x, i) => `<div class="row" style="margin-top:6px"><span class="grow">${esc(exById(x.exerciseId).name)}</span>
          <button data-value="minus:${i}" aria-label="セットを減らす">−</button><span class="num">${x.sets}セット</span><button data-value="plus:${i}" aria-label="セットを増やす">+</button>
          <button class="link" data-value="up:${i}" aria-label="上へ移動" ${i ? '' : 'disabled'}>↑</button><button class="link danger" data-value="del:${i}" aria-label="外す">✕</button></div>`).join('')}
        <button class="link" data-value="add">+ 種目を追加</button>
        <div class="acts">${id ? '<button class="danger" data-value="remove">削除</button>' : ''}<button data-value="">やめる</button><button class="primary" data-value="ok">保存</button></div>`);
      if (!v) return;
      t.name = document.querySelector('#dialog [name=name]').value.trim();
      const [cmd, i] = v.split(':');
      if (cmd === 'plus') t.items[i].sets = Math.min(20, t.items[i].sets + 1);
      if (cmd === 'minus') t.items[i].sets = Math.max(1, t.items[i].sets - 1);
      if (cmd === 'up') t.items.splice(i - 1, 0, t.items.splice(i, 1)[0]);
      if (cmd === 'del') t.items.splice(i, 1);
      if (cmd === 'add') {
        const ex = await pickExercise();
        if (ex) t.items.push({ exerciseId: ex, sets: 3 });
      }
      if (cmd === 'remove' && await ask(`「${t.name}」を削除しますか? 過去の記録は残ります。`, '削除', true)) {
        await del('templates', id);
        break;
      }
      if (cmd === 'ok') {
        if (t.name && t.items.length) { await save('templates', t); toast('保存しました'); break; }
        toast('名前と種目を入れてください');
      }
    }
    render();
  },
};
