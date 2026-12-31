// 新しい版のお知らせ。新しい版はサービスワーカーが裏でダウンロードし、画面を読み込み直すと切り替わる
export function init() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const bar = document.getElementById('update');
  let updating = !!sw.controller; // 初めて入れたときは、お知らせを出さない
  sw.addEventListener('controllerchange', () => {
    if (updating) bar.hidden = false;
    updating = true;
  });
  bar.querySelector('button').onclick = () => location.reload();
  sw.register('sw.js').then((reg) => {
    // 閉じずに裏から戻しただけでは更新が確認されないので、戻るたびに確認する
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => { /* オフライン */ });
    });
  }).catch(console.error);
}
