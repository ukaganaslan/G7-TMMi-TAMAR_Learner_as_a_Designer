// Değerlendirici ofisi: hareket yardımcıları, duvar sahnesi, çekmeceler ve kurye
import { el } from './ui.js';
import { iconSvg, windowSvg, clockFaceSvg, clockHandsSvg, doorSvg, cupSvg, radiatorSvg, boxesSvg, tiles } from './pixel.js';

// ---------- Hareket ----------
// Durum her zaman hemen değişir; animasyon yalnızca üstüne biner, tıklamayı ve okumayı bekletmez.
const LIMIT = 800;
export const motion = { on: true };
export function play(node, frames, { duration = 300, delay = 0, easing = 'ease-out', limit = LIMIT } = {}) {
  if (!motion.on || !node?.animate) return null;
  return node.animate(frames, { duration: Math.min(duration, limit - delay), delay, easing, fill: 'backwards' });
}
const middle = (r) => [r.left + r.width / 2, r.top + r.height / 2];
let layer; // ekran dışına taşan kopyaları kırpar, sayfa genişlemez
// Çizimin kopyasını bir yerden ötekine uçurur. Sprite'lar ölçeklenmez; yalnızca kâğıt (scale) küçülür
export function fly(ghost, from, to, { duration = 320, delay = 0, fade = false, scale = false, limit = LIMIT } = {}) {
  if (!motion.on || !from?.width || !to?.width) return null;
  const g = el('div', { class: 'ghost', 'aria-hidden': 'true', inert: true }, ghost);
  layer ??= document.body.appendChild(el('div', { class: 'ghost-layer', 'aria-hidden': 'true' }));
  layer.append(g);
  if (scale) g.style.width = `${from.width}px`;
  const own = g.getBoundingClientRect(), [fx, fy] = middle(from), [tx, ty] = middle(to);
  g.style.left = `${fx - own.width / 2}px`; g.style.top = `${scale ? from.top : fy - own.height / 2}px`;
  const dy = scale ? ty - (from.top + own.height / 2) : ty - fy;
  const s = scale ? Math.min(to.width / own.width, to.height / own.height) : 1;
  const a = g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${tx - fx}px, ${dy}px) scale(${s})`, opacity: fade ? 0 : 1 }],
    { duration: Math.min(duration, limit - delay), delay, easing: 'steps(14)', fill: 'forwards' });
  if (delay) g.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay });
  a.onfinish = a.oncancel = () => g.remove();
  return a;
}

// ---------- Nesneler ----------
export const art = (kind) => el('span', { class: 'art', 'aria-hidden': 'true', html: iconSvg(kind) });

// ---------- Duvar sahnesi ----------
// Dolaptaki çekmeceler kanıt türlerine göredir; listede olmayan tür doküman çekmecesine girer
export const DRAWERS = { document: 'Doküman', interview: 'Mülakat', email: 'E-posta', chat: 'Sohbet', metric: 'Metrik', record: 'Kayıt' };
export const drawerOf = (kind) => (kind in DRAWERS ? kind : 'document');

// Sahne bir kez kurulur, ekranlar değiştikçe güncellenir (pencere ışığı böylece yumuşak geçer)
export function buildWall(root, { onDrawer }) {
  for (const [name, value] of Object.entries(tiles())) document.documentElement.style.setProperty(name, value);
  const draw = (cls, html) => el('div', { class: cls, 'aria-hidden': 'true', html });
  const win = draw('window', windowSvg()), hands = draw('hands', ''), cup = draw('cup', cupSvg()), door = draw('door', doorSvg());
  const clock = el('div', { class: 'clock', 'aria-hidden': 'true' }, draw('clock-face', clockFaceSvg()), hands);
  const clockLabel = el('span', { class: 'clock-label', 'aria-hidden': 'true' });
  const board = el('div', { class: 'board', role: 'group', 'aria-label': 'Beyaz tahta: olgunluk kulesi' });
  const pano = el('div', { class: 'pano' });
  const drawers = Object.fromEntries(Object.entries(DRAWERS).map(([kind, name]) => [kind,
    el('button', { type: 'button', class: 'drawer', 'data-kind': kind, 'aria-expanded': 'false', onclick: () => onDrawer(kind) }, el('span', { class: 'drawer-name' }, name), el('span', { class: 'drawer-tag' }))]));
  const archive = el('div', { class: 'drawer archive' });
  const cabinet = el('div', { class: 'cabinet', role: 'group', 'aria-label': 'Dosya dolabı' }, Object.values(drawers), archive);
  root.append(el('div', { class: 'wall-row' },
    el('div', { class: 'window-spot' }, win, draw('radiator', radiatorSvg())), el('div', { class: 'clock-spot' }, clock, clockLabel),
    el('div', { class: 'pano-spot' }, pano, draw('boxes', boxesSvg())), board, door, cabinet), cup);
  let shown = '';
  return {
    board, pano, drawers, archive, cup, cabinet,
    // Sahnelerin arka planı: aynı pencere, saat ve kapı, o anki ışıkla
    scenery: () => [win, clock, door].map((n) => n.cloneNode(true)),
    day({ t, phase }) {
      document.body.dataset.day = phase;
      win.querySelector('.sun').style.transform = `translate(${Math.round(1 + t * 32)}px, ${Math.round(15 - Math.sin(Math.PI * (0.12 + t * 0.82)) * 14)}px)`;
    },
    time(ms, label) {
      const second = motion.on ? Math.floor(ms / 1000) * 6 : null;
      const key = [Math.round(ms / 10000), second].join();
      if (key !== shown) { shown = key; hands.innerHTML = clockHandsSvg(ms / 120000, ms / 10000, second); }
      if (clockLabel.textContent !== label) clockLabel.textContent = label;
    },
  };
}
