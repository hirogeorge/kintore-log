import * as db from './db.js';
import { load } from './store.js';
import { esc, toast } from './ui.js';
import * as timer from './timer.js';
import * as train from './views/train.js';
import * as history from './views/history.js';
import * as growth from './views/growth.js';
import * as settings from './views/settings.js';

const views = { train, history, growth, settings };
const root = document.getElementById('view');

function show(tab) {
  root.onclick = root.oninput = root.onchange = root.onsubmit = null;
  for (const b of document.querySelectorAll('#tabs button')) {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  views[tab].enter(root);
  scrollTo(0, 0);
}

addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  toast(`エラー: ${e.reason?.message || e.reason}`, 6000);
});

try {
  await db.open();
  await load();
  navigator.storage?.persist?.();
  timer.init();
  document.getElementById('tabs').onclick = (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) show(b.dataset.tab);
  };
  show('train');
} catch (e) {
  console.error(e);
  root.innerHTML = `<h1>記録を開けませんでした</h1><p>${esc(e.message)}</p><p>アプリを閉じて、開き直してください。</p>`;
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
