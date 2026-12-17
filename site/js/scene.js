// Tam ekran sahneler: dosyanın gelişi ve uzmana gösterme. Akışı değiştirmez, yalnızca anlatır.
// Her sahne her an atlanabilir; uygulamanın durumu sahneden önce kaydedilmiştir.
import { el } from './ui.js';
import { courierSvg, fileSvg, learnerSvg, armSvg, expertSvg, expertFaceSvg, smallSealSvg, smallToolSvg } from './pixel.js';
import { splitSubtitles, readingTime, SPEEDS } from './subtitles.js';

const ARRIVAL = 1900; // dosya gelişi en fazla 2 sn
const THINK = 600, REACT = 450; // uzmanın tepki animasyonu toplam 1,05 sn
const FACE = { right: 'smile', wrong: 'brow', neutral: 'hmm' };

// ---------- Ortak çerçeve ----------
let live = null;
export const skipScene = () => live?.();
const fitPx = () => (innerWidth < 700 ? 3 : Math.max(3, Math.floor(Math.min(innerWidth / 200, innerHeight / (innerHeight < 780 ? 140 : 125)))));

function openScene(node, onDone) {
  skipScene();
  const behind = [...document.body.children].filter((n) => !n.inert && n.tagName !== 'SCRIPT' && !n.classList.contains('ghost-layer'));
  const size = () => node.style.setProperty('--px', `${fitPx()}px`);
  size(); addEventListener('resize', size);
  document.body.append(node);
  behind.forEach((n) => { n.inert = true; });
  document.documentElement.classList.add('scene-open');
  const close = () => {
    if (live !== close) return;
    live = null;
    removeEventListener('resize', size);
    behind.forEach((n) => { n.inert = false; });
    document.documentElement.classList.remove('scene-open');
    node.remove();
    onDone();
  };
  live = close;
  return close;
}
const skipButton = () => el('button', { type: 'button', class: 'scene-btn skip', onclick: (e) => { e.stopPropagation(); skipScene(); } }, 'Atla');
const topBar = (title) => el('div', { class: 'scene-top' }, el('strong', {}, title), skipButton());
const draw = (cls, html) => el('div', { class: cls, 'aria-hidden': 'true', html });

// ---------- Sahne 1: dosya gelişi ----------
export function arrivalScene({ title, scenery, onDone }) {
  const [win, clock, door] = scenery;
  const walker = draw('walker', courierSvg());
  const file = el('div', { class: 'file' }, draw('file-shut', fileSvg(false)), draw('file-open', fileSvg(true)), el('strong', { class: 'file-label' }, title));
  const set = el('div', { class: 'set', 'aria-hidden': 'true' }, win, clock, door, walker, el('div', { class: 'desk' }), file);
  const node = el('div', { class: 'scene arrival', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${title}: dosya masana geliyor`, tabindex: '-1', onclick: () => skipScene(),
    onkeydown: (e) => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); skipScene(); } } }, topBar(title), set);
  const close = openScene(node, onDone);
  node.focus({ preventScroll: true });
  const run = (n, frames, duration = ARRIVAL) => n.animate(frames, { duration, fill: 'both' });
  const px = fitPx(), hold = 'step-end';
  // Kararma, kameranın yaklaşması, kuryenin yürüyüşü, dosyanın inişi, açılışı
  const main = run(node, [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .9 }, { opacity: 0 }]);
  run(set, [{ transform: 'scale(.75)', filter: 'brightness(.25)', easing: 'steps(8)' }, { transform: 'none', filter: 'none', offset: .32 }, { transform: 'none', filter: 'none' }]);
  run(door.querySelector('.door-open'), [{ opacity: 1 }, { opacity: 1 }]);
  run(walker, [{ transform: `translateX(0) scaleX(-1)`, offset: 0 }, { transform: `translateX(0) scaleX(-1)`, offset: .06, easing: 'steps(12)' }, { transform: `translateX(calc(var(--walk) * ${-px}px)) scaleX(-1)`, offset: .38 }, { transform: `translateX(calc(var(--walk) * ${-px}px)) scaleX(-1)` }]);
  for (const [cls, a, b] of [['.step-a', 1, 0], ['.step-b', 0, 1]]) walker.querySelector(cls).animate([{ opacity: a }, { opacity: b }], { duration: 180, iterations: 4, easing: 'steps(2, jump-none)', fill: 'forwards' });
  run(walker.querySelector('.carry'), [{ opacity: 1, easing: hold }, { opacity: 0, offset: .4 }, { opacity: 0 }]);
  run(file, [{ opacity: 0, transform: `translateY(${-20 * px}px)`, easing: hold }, { opacity: 1, transform: `translateY(${-20 * px}px)`, offset: .4, easing: 'steps(4)' }, { transform: 'none', opacity: 1, offset: .47, easing: hold }, { transform: 'none', offset: .86, easing: 'steps(4)' }, { transform: 'scale(2)', opacity: 1 }]);
  run(file.querySelector('.file-open'), [{ opacity: 0, easing: hold }, { opacity: 1, offset: .82 }, { opacity: 1 }]);
  run(file.querySelector('.file-label'), [{ opacity: 1, easing: hold }, { opacity: 0, offset: .82 }, { opacity: 0 }]);
  main.onfinish = close;
}

// ---------- Uzmanın konuşması: altyazı ve kontroller ----------
// steps: [{ text, cue }]. cue, adımın ilk parçası görünürken bir kez çağrılır.
// auto: kendiliğinden ilerlesin mi? Son parça her zaman öğrenciyi bekler.
function createTalk({ steps, prefs, auto, onCue = () => {}, onEnd, endLabel }) {
  let parts = [], i = -1, paused = false, timer = 0;
  const counter = el('span', { class: 'talk-count', 'aria-hidden': 'true' });
  const line = el('p', { class: 'subtitle', tabindex: '-1', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const button = (cls, onclick) => el('button', { type: 'button', class: `scene-btn ${cls}`, onclick: (e) => { e.stopPropagation(); onclick(); if (e.detail && line.isConnected) line.focus({ preventScroll: true }); } });
  const pauseBtn = button('pause', () => toggle()), nextBtn = button('next', () => next());
  const speedBtn = button('speed', () => { prefs.setSpeed(SPEEDS[(SPEEDS.indexOf(prefs.speed) + 1) % SPEEDS.length]); play(); });
  const node = el('div', { class: 'talk' }, el('div', { class: 'talk-head' }, el('strong', {}, 'Uzman'), counter), line,
    el('div', { class: 'talk-controls' }, auto ? pauseBtn : null, nextBtn, auto ? speedBtn : null, el('span', { class: 'talk-keys' }, auto ? 'Boşluk: duraklat, Enter: sonraki, Esc: atla' : 'Enter: sonraki, Esc: atla')));
  const last = () => i >= 0 && i === parts.length - 1;
  const label = () => {
    pauseBtn.textContent = paused ? 'Devam et' : 'Duraklat';
    pauseBtn.disabled = !paused && (!auto || last());
    nextBtn.textContent = last() ? endLabel : 'Sonraki cümle';
    speedBtn.textContent = `Hız ${prefs.speed.toLocaleString('tr-TR')}×`; speedBtn.setAttribute('aria-label', `Altyazı hızı ${prefs.speed.toLocaleString('tr-TR')} kat, değiştir`);
  };
  const halt = () => clearTimeout(timer);
  // Geçerli parçayı okuma süresi kadar ekranda tutar, sonra ilerler
  function play() {
    halt(); label();
    if (auto && !paused && i >= 0 && !last()) timer = setTimeout(() => show(i + 1), readingTime(parts[i].text, prefs.speed));
  }
  function show(n) {
    i = n;
    line.textContent = parts[i].text; counter.textContent = `${i + 1} / ${parts.length}`;
    if (parts[i].cue) { onCue(parts[i].cue); parts[i].cue = null; }
    play();
  }
  function next() { if (last()) { halt(); onEnd(); } else show(i + 1); }
  function toggle() { if (pauseBtn.disabled) return; paused = !paused; play(); }
  label();
  return {
    node, line, next, toggle,
    get started() { return i >= 0; },
    start() {
      // Parçalar gerçek genişliğe göre ölçülür: altyazı iki satırı geçmez
      const probe = el('p', { class: 'subtitle probe', 'aria-hidden': 'true' });
      line.after(probe);
      const two = parseFloat(getComputedStyle(probe).lineHeight) * 2 + 1;
      const fits = (t) => { probe.textContent = t; return probe.getBoundingClientRect().height <= two; };
      parts = steps.flatMap((s) => splitSubtitles(s.text, fits).map((text, k) => ({ text, cue: k ? null : s.cue })));
      probe.remove();
      show(0);
    },
    stop: halt,
    key(e) {
      if (e.target.closest?.('button') && e.key !== 'Escape') return false;
      if (e.key === 'Enter') next(); else if (e.key === ' ' && auto) toggle(); else return false;
      e.preventDefault(); return true;
    },
  };
}

// ---------- Sahne 2: uzmana gösterme ----------
const half = (cls, heading, seal, text) => el('div', { class: `half ${cls} ${text.length > 60 ? 'long' : ''}` }, el('div', { class: 'half-seal', html: seal }), el('div', { class: 'half-text' }, el('h3', {}, heading), el('p', {}, text)));
export function expertScene({ title, outcome, mine, expert, trap, steps, prefs, scenery, sounds, onDone }) {
  const [win, clock, door] = scenery;
  const figure = draw('mentor', expertSvg('calm'));
  const look = (face) => { figure.innerHTML = expertSvg(face); figure.dataset.face = face; };
  const left = half('mine', 'Senin kararın', smallSealSvg(mine.seal), mine.text), right = half('theirs', 'Uzman kararı', smallSealSvg(expert.seal), expert.text);
  const sheet = el('div', { class: 'scene-sheet' }, left, right);
  const card = trap ? el('div', { class: 'scene-trap' }, el('strong', {}, 'Tuzak kartı'), el('p', {}, `“${trap}”`)) : null;
  // Mühür aleti iner, iz kalır
  const press = (side, delay = 0) => { const tool = draw('stamp-tool', smallToolSvg()); side.querySelector('.half-seal').append(tool); sounds.seal(delay); setTimeout(() => tool.remove(), 520); };
  const talk = createTalk({ steps, prefs, auto: true, endLabel: 'Sonuca geç', onEnd: () => skipScene(), onCue: (cue) => {
    if (cue === 'seal') { right.classList.add('shown'); press(right, .24); look('talk'); }
    if (cue === 'trap') { card.classList.add('shown'); look('brow'); }
  } });
  const set = el('div', { class: 'set', 'aria-hidden': 'true' }, win, clock, door, draw('learner', learnerSvg()), figure, el('div', { class: 'desk' }), draw('arm', armSvg()), sheet, card);
  const timers = [];
  const react = () => {
    timers.splice(0).forEach(clearTimeout);
    node.classList.add('placed', 'reacting');
    look(FACE[outcome] ?? 'calm'); talk.start();
  };
  const forward = () => (talk.started ? talk.next() : react());
  const node = el('div', { class: `scene meeting is-${outcome ?? 'free'}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': `${title}: uzman değerlendiriyor`, onclick: (e) => { if (!e.target.closest('button')) { forward(); talk.line.focus({ preventScroll: true }); } },
    onkeydown: (e) => { if (e.key === 'Escape') skipScene(); else if (!talk.started && e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); react(); } else if (talk.started) talk.key(e); } },
  topBar(title), set, talk.node);
  openScene(node, () => { timers.forEach(clearTimeout); talk.stop(); onDone(); });
  talk.line.textContent = '…';
  talk.line.focus({ preventScroll: true });
  press(left, .24);
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  at(480, () => node.classList.add('placed')); // öğrenci dosyayı uzatır
  at(850, () => look('think'));
  at(850 + THINK, react);
}

// ---------- Animasyonsuz açıklama: geri bildirim ekranının üstünde ----------
export function explainPanel({ outcome, steps, prefs, onClose }) {
  const talk = createTalk({ steps, prefs, auto: false, endLabel: 'Açıklamayı kapat', onEnd: () => close() });
  const close = () => { talk.stop(); node.remove(); onClose(); };
  const node = el('section', { class: 'explain', 'aria-label': 'Uzmanın açıklaması', onkeydown: (e) => { if (e.key === 'Escape') close(); else talk.key(e); } }, draw('explain-face', expertFaceSvg(FACE[outcome] ?? 'calm')), talk.node);
  return { node, start: () => { talk.start(); talk.line.focus({ preventScroll: true }); }, stop: talk.stop };
}
export const REACTION_MS = THINK + REACT;
