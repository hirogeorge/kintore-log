// 折れ線グラフ(SVG)。points: [{ date, value, note }]
import { daysBetween } from './logic.js';
import { esc, kg1, jpDate } from './ui.js';

const W = 340;
const H = 200;
const M = { l: 38, r: 16, t: 24, b: 24 };

function ticks(lo, hi) {
  const raw = (hi - lo) / 3 || 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw);
  const out = [];
  for (let v = Math.floor(lo / step) * step; ; v += step) {
    out.push(Math.round(v * 100) / 100);
    if (v >= hi) return out;
  }
}
export function lineChart(el, points, label) {
  const vals = points.map((p) => p.value);
  const pad = Math.max(1, (Math.max(...vals) - Math.min(...vals)) * 0.1);
  const ys = ticks(Math.max(0, Math.min(...vals) - pad), Math.max(...vals) + pad);
  const [lo, hi] = [ys[0], ys[ys.length - 1]];
  const span = daysBetween(points[0].date, points[points.length - 1].date);
  const x = (p) => (span ? M.l + (daysBetween(points[0].date, p.date) / span) * (W - M.l - M.r) : (W + M.l - M.r) / 2);
  const y = (v) => H - M.b - ((v - lo) / (hi - lo)) * (H - M.t - M.b);
  const last = points[points.length - 1];
  const falling = points.length > 1 && points[points.length - 2].value > last.value; // 線と重ならない側に数値を置く
  const md = (k) => `${Number(k.slice(5, 7))}/${Number(k.slice(8))}`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    ${ys.map((v) => `<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${M.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${span ? `<text x="${M.l}" y="${H - 6}">${md(points[0].date)}</text>` : ''}
    <text x="${span ? W - M.r : x(last)}" y="${H - 6}" text-anchor="${span ? 'end' : 'middle'}">${md(last.date)}</text>
    <line class="cross" y1="${M.t}" y2="${H - M.b}" visibility="hidden"/>
    <polyline class="line" points="${points.map((p) => `${x(p)},${y(p.value)}`).join(' ')}"/>
    ${points.length <= 20 ? points.map((p) => `<circle class="dot" cx="${x(p)}" cy="${y(p.value)}" r="4"/>`).join('') : ''}
    <circle class="dot focus" cx="${x(last)}" cy="${y(last.value)}" r="5.5"/>
    <text class="last" x="${Math.min(x(last), W - M.r)}" y="${y(last.value) + (falling ? 22 : -11)}" text-anchor="${span ? 'end' : 'middle'}">${kg1(last.value)}</text>
  </svg><div class="tip num" hidden></div>`;
  const svg = el.querySelector('svg');
  const cross = el.querySelector('.cross');
  const focus = el.querySelector('.focus');
  const tip = el.querySelector('.tip');
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const p = points.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a));
    cross.setAttribute('x1', x(p));
    cross.setAttribute('x2', x(p));
    cross.setAttribute('visibility', 'visible');
    focus.setAttribute('cx', x(p));
    focus.setAttribute('cy', y(p.value));
    tip.textContent = `${jpDate(p.date)} ${kg1(p.value)}(${p.note})`;
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(r.width - half, Math.max(half, (x(p) / W) * r.width))}px`;
  };
  svg.onpointerdown = svg.onpointermove = move;
  svg.onpointerleave = (e) => {
    if (e.pointerType !== 'mouse') return; // スマホでは、指を離しても値を残す
    tip.hidden = true;
    cross.setAttribute('visibility', 'hidden');
    focus.setAttribute('cx', x(last));
    focus.setAttribute('cy', y(last.value));
  };
}
