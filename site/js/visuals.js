// Görsel parçalar: mühür, reyting kartı, kule, kanıt kâğıtları, rozet panosu, ses
import { el, inlineMd, mdEl, prose } from './ui.js';
import { art } from './office.js';
import { sealSvg, badgeSvg, faceSvg, bigFaceSvg } from './pixel.js';
import { markerTool } from './marker.js';
import { towerFloors, revealedLevel, shownRating, titleOf } from './game.js';

// ---------- Mühür ----------
export const stamp = ({ text = '', icon, tone = 'mine', label }) => el('div', { class: `stamp ${tone}`, role: 'img', 'aria-label': label, html: sealSvg({ text, icon }) });

// ---------- Değerlendirici reytingi: oyuncu kartı ----------
export const num = (n) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
export const signed = (n) => `${n < 0 ? '−' : '+'}${num(Math.abs(n))}`;
export const HOT_STREAK = 3;
export function ratingCard(run, { big = false, flash = false } = {}) {
  const { name, tier } = titleOf(run.value), hot = run.streak >= HOT_STREAK;
  return el('div', { class: `card tier-${tier} ${big ? 'big' : ''} ${hot ? 'hot' : ''} ${hot && flash ? 'flash' : ''}`, role: 'img',
    'aria-label': `Değerlendirici reytingi ${shownRating(run.value)}, unvan ${name}${hot ? `, seri ${run.streak}` : ''}` },
  el('span', { class: 'card-side' }, el('strong', {}, String(shownRating(run.value))), el('small', {}, big ? 'Reyting' : 'DEĞ')),
  el('span', { class: 'card-face', html: big ? bigFaceSvg() : faceSvg() }),
  big ? el('span', { class: 'card-name' }, name) : null);
}

// ---------- Kule ----------
const SHORT = new Set(['N', 'P', 'L', 'F', 'NA', 'NR']);
export function tower(C, results, { fresh = null } = {}) {
  const floors = towerFloors(C.tasks, results);
  const level = revealedLevel(C.tasks, results);
  const l2 = C.case.assessment.level2Ratings ?? {};
  const order = (id) => C.tasks.findIndex((t) => t.id === id) + 1;
  const flag = level === null ? null : el('div', { class: `flag ${fresh && C.tasks.find((t) => t.id === fresh)?.stage === 'pa-ml-rating' ? 'fresh' : ''}` }, `Ulaşılan seviye: Level ${level}`);
  const win = (w) => {
    const code = w.done && typeof w.answer === 'string' && SHORT.has(w.answer) ? w.answer : w.done ? '✓' : '';
    return el('span', { class: `win ${w.done ? 'lit' : ''} ${w.done && w.task === fresh ? 'fresh' : ''}`, role: 'img',
      'aria-label': `Görev ${order(w.task)}: ${w.done ? (code === '✓' ? 'tamamlandı' : `tamamlandı, uzman derecesi ${code}`) : 'bekliyor'}` }, code);
  };
  return el('div', { class: 'tower' },
    level === 3 ? flag : null,
    el('div', { class: 'storey scaffold' }, el('p', { class: 'storey-name' }, 'Level 3'),
      el('div', { class: 'floors' }, floors.map((f) => el('div', { class: `floor ${f.complete ? 'complete' : ''}` },
        el('span', { class: 'floor-name' }, f.area), el('span', { class: 'wins' }, f.windows.map(win)))))),
    level === 2 ? flag : null,
    Object.keys(l2).length ? el('div', { class: 'storey solid' }, el('p', { class: 'storey-name' }, 'Level 2'),
      el('div', { class: 'floor' }, Object.entries(l2).map(([pa, r]) => el('span', { class: 'room' }, el('span', { class: 'win lit' }, r), el('small', {}, pa))))) : null,
    level === 1 ? flag : null,
    el('div', { class: 'ground', 'aria-hidden': 'true' }));
}

// ---------- Kanıtlar ----------
export const KIND = { document: 'Doküman', interview: 'Mülakat', metric: 'Metrik', email: 'E-posta', record: 'Kayıt', chat: 'Sohbet', survey: 'Anket' };

// Sohbet dökümünde "Ad: “söz”" kalıbını konuşma balonuna çevirir; sözler aynen kalır
function chatBody(text) {
  const re = /([A-ZÇĞİÖŞÜ][\wçğıöşüÇĞİÖŞÜ ]{1,30}): “([^”]+)”/g;
  const out = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const before = text.slice(last, m.index).trim();
    if (before) out.push(mdEl(before));
    out.push(el('div', { class: 'bubble' }, el('strong', {}, m[1]), el('span', { html: inlineMd(m[2]) })));
    last = m.index + m[0].length;
  }
  if (!out.length) return prose(text);
  const rest = text.slice(last).trim();
  if (rest) out.push(mdEl(rest));
  return el('div', {}, out);
}
function table(rows) {
  const keys = Object.keys(rows[0]);
  return el('table', { class: 'practice-table' }, el('tr', {}, keys.map((k) => el('th', {}, k))), rows.map((r) => el('tr', {}, keys.map((k) => el('td', {}, r[k])))));
}
// Açılmış kanıt: süs yalnızca kenarda, metin düz beyaz kâğıtta
export function evidencePaper(ev, { onClose, marks, onMarks }) {
  const body = el('div', { class: 'ev-body' }, ev.kind === 'chat' ? chatBody(ev.body) : prose(ev.body), ev.table?.length ? table(ev.table) : null);
  return el('article', { class: `paper kind-${ev.kind}`, 'data-paper': ev.id, 'aria-label': `${ev.id}, ${KIND[ev.kind] ?? ev.kind}` },
    el('header', { class: 'paper-head' }, art(ev.kind),
      el('div', {}, el('h3', { tabindex: '-1' }, `${ev.id} `, el('span', { html: inlineMd(ev.title) })), el('p', { class: 'ev-source' }, [KIND[ev.kind] ?? ev.kind, ev.source].filter(Boolean).join('. '))),
      el('button', { type: 'button', class: 'put', 'aria-label': `${ev.id} kanıtını yerine koy`, onclick: onClose }, 'Yerine koy')),
    markerTool(body, marks, onMarks), body,
    backToTask());
}
export const backToTask = () => el('button', { type: 'button', class: 'put back-to-task', onclick: () => { const h = document.querySelector('main h1'); h.focus({ preventScroll: true }); window.scrollTo(0, 0); } }, 'Soruya dön');

// ---------- Rozet panosu ----------
export const badgeBoard = (list, fresh = []) => el('ul', { class: 'pins', 'aria-label': 'Rozet panosu' }, list.map((b) =>
  el('li', { class: `${b.earned ? 'won' : ''} ${fresh.includes(b.id) ? 'fresh' : ''}`, title: `${b.name}: ${b.how}`, 'aria-label': `${b.name}, ${b.earned ? 'kazanıldı' : 'henüz kazanılmadı'}` },
    el('span', { class: 'badge-art', 'aria-hidden': 'true', html: badgeSvg(b.id, b.earned) }))));
export const badgeArt = (b) => el('span', { class: 'badge-art', role: 'img', 'aria-label': b.earned ? 'Kazanıldı' : 'Kazanılmadı', html: badgeSvg(b.id, b.earned) });

// ---------- Ses: varsayılan kapalı, dosya yok ----------
let audio;
function tone(delay, from, to, length, volume) {
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length * .65);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(volume, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + length);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + length + .02);
  } catch { /* ses desteklenmiyorsa sessiz devam */ }
}
export const sealSound = (delay = 0) => tone(delay, 170, 48, .2, .5);
// Çekmece: kısa sürtünme, sonunda tok bir durma
export const drawerSound = () => { tone(0, 210, 320, .1, .12); tone(.1, 120, 70, .08, .25); };
export const badgeSound = (delay = 0) => tone(delay, 1250, 720, .09, .22);
