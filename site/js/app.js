// Uygulama akışı: giriş → ön test → vaka → görevler (+geri bildirim) → son test → sonuç
// Yol herkes için aynıdır; oyun katmanı (game.js) akışı değiştirmez.
import { el, mdEl, inlineMd, prose, refList } from './ui.js';
import { getType, describeAnswer, describeExpert, stampText } from './tasks.js';
import { CONFIDENCE, RATING, isGraded, ratingRun, shownRating, titleOf, triggeredIds, trapStates, badges, daylight, outcomeOf, addTime, clockText, timeWords, topicOf } from './game.js';
import { stamp, ratingCard, num, signed, HOT_STREAK, tower, evidencePaper, backToTask, badgeBoard, badgeArt, sealSound, badgeSound, drawerSound, KIND } from './visuals.js';
import { art, buildWall, motion, play, fly, DRAWERS, drawerOf } from './office.js';
import { arrivalScene, expertScene, explainPanel, skipScene } from './scene.js';
import { SPEEDS } from './subtitles.js';
import { LINES, lineFor } from './lines.js';
import { tickSvg } from './pixel.js';

const FILES = ['case', 'outcomes', 'evidence', 'tasks', 'misconceptions', 'tests'];
const STORE_KEY = 'sergenella-progress-v2';
const SOUND_KEY = 'sergenella-sound', MOTION_KEY = 'sergenella-motion', SPEED_KEY = 'sergenella-speed';
const $ = (id) => document.getElementById(id);
const app = $('app'), side = $('side'), path = $('path'), tally = $('tally'), soundBtn = $('sound'), motionBtn = $('motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 999px)');

let C; // içerik
let S; // durum
let wall; // ofis sahnesi
let sound = false;
let explain = null; // animasyonsuz modda açık duran uzman açıklaması
let sealed = null; // { task, newBadges, streakUp, hotNow }: karar anı yalnızca mühürleyince oynar, sayfa yenilenince değil

// ---------- Yükleme ----------
async function loadContent() {
  const base = new URL('../../content/', import.meta.url);
  const entries = await Promise.all(FILES.map(async (f) => {
    const res = await fetch(new URL(`${f}.json`, base));
    if (!res.ok) throw new Error(`${f}.json yüklenemedi (${res.status})`);
    return [f, await res.json()];
  }));
  const c = Object.fromEntries(entries);
  c.evidenceById = Object.fromEntries(c.evidence.map((e) => [e.id, e]));
  c.mcById = Object.fromEntries(c.misconceptions.map((m) => [m.id, m]));
  // Gerekçesi ya da referansı eksik görev gösterilmez
  c.tasks = c.tasks.filter((t) => {
    const ok = t.expert?.rationale && t.refs?.length && t.refs.every((r) => Number.isInteger(r.page));
    if (!ok) console.error(`Görev ${t.id} atlandı: expert.rationale veya sayfa numaralı referans eksik.`);
    return ok;
  });
  return c;
}

// ---------- Durum ----------
const newCode = () => 'P-' + Math.random().toString(36).slice(2, 7).toUpperCase();
const fresh = () => ({ code: newCode(), screen: 'intro', taskIndex: 0, startedAt: Date.now(), spent: 0, pre: null, post: null, quiz: null, tasks: {}, opened: [], marks: {}, taskStart: null });
function save() { spent(); try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch { /* depolama yoksa sorun değil */ } }
function restore() { try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch { return null; } }
function go(screen, patch = {}) { Object.assign(S, { screen }, patch); save(); render(); }
const rating = () => ratingRun(C.tasks, S.tasks);
// Süre: sayfa açıkken birikir, sonuç ekranında durur. Duvar saati, üst çubuk ve sonuç dosyası aynı değeri kullanır
let lastTick = Date.now();
function spent() {
  const now = Date.now();
  if (S && !S.finishedAt && S.screen !== 'intro') S.spent = addTime(S.spent, lastTick, now);
  lastTick = now;
  return S.spent;
}
const stopClock = () => ({ finishedAt: (spent(), Date.now()) });
const allBadges = () => badges({ tasks: C.tasks, results: S.tasks, opened: S.opened, evidenceIds: C.evidence.map((e) => e.id) });
const earnedIds = () => allBadges().filter((b) => b.earned).map((b) => b.id);

// ---------- Masa: kanıt nesneleri ve açılan kâğıtlar ----------
let desk = null; // { related, papers, drawer, kind }
const visible = (n) => n.offsetParent !== null;
const sourceOf = (id) => [...document.querySelectorAll(`[data-ev="${id}"]`)].find(visible);
const countText = () => (S.opened.length === C.evidence.length ? 'Bütün kanıtları inceledin. "Dosya kurdu" rozeti senin.' : `${C.evidence.length} kanıttan ${S.opened.length} tanesini inceledin.`);

function markOpened(id) {
  if (id === 'case' || S.opened.includes(id)) return;
  const before = earnedIds();
  S.opened.push(id); save();
  const fresh = earnedIds().filter((b) => !before.includes(b));
  drawBadges(fresh);
  if (fresh.length && sound) badgeSound(.3);
  const note = side.querySelector('.seen-count');
  if (note) note.textContent = countText();
  drawDrawers();
  app.dispatchEvent(new Event('evidence-opened'));
}
function deskObject(id) {
  const ev = C.evidenceById[id];
  const seen = S.opened.includes(id);
  return el('button', { type: 'button', class: `obj ${seen ? 'is-seen' : ''}`, 'data-ev': id, 'aria-expanded': 'false', onclick: () => togglePaper(id) },
    art(ev ? ev.kind : 'case'),
    el('span', { class: 'obj-text' }, el('strong', {}, ev ? ev.id : 'Vaka dosyası'), el('span', { class: 'obj-title', html: ev ? inlineMd(ev.title) : inlineMd(C.case.company.name) }), ev ? el('small', {}, KIND[ev.kind] ?? ev.kind) : null),
    ev ? el('span', { class: 'seen-stamp' }, 'İncelendi') : null);
}
const casePaper = (onClose) => el('article', { class: 'paper kind-case', 'data-paper': 'case', 'aria-label': 'Vaka dosyası' },
  el('header', { class: 'paper-head' }, art('case'), el('div', {}, el('h3', { tabindex: '-1' }, 'Vaka dosyası'), el('p', { class: 'ev-source' }, C.case.company.name)),
    el('button', { type: 'button', class: 'put', 'aria-label': 'Vaka dosyasını yerine koy', onclick: onClose }, 'Yerine koy')),
  el('div', { class: 'ev-body' }, caseFacts(), el('h4', {}, 'Level 2 dereceleri'), level2Table(), el('h4', {}, 'Bağlam'), prose(C.case.context), el('h4', {}, 'Neden değerlendirme yapılıyor?'), prose(C.case.trigger)),
  backToTask());

const setObjectState = (id, open) => document.querySelectorAll(`[data-ev="${id}"]`).forEach((n) => {
  n.setAttribute('aria-expanded', String(open)); n.classList.toggle('is-open', open);
  if (S.opened.includes(id)) n.classList.add('is-seen');
});
// Kanıtın dolaptaki çekmecesi: kâğıdı masada ya da içi gösterilirken açık durur
function drawDrawers() {
  for (const [kind, node] of Object.entries(wall.drawers)) {
    const files = C.evidence.filter((e) => drawerOf(e.kind) === kind), seen = files.filter((e) => S.opened.includes(e.id)).length;
    const shown = !!desk && !desk.drawer.hidden && desk.kind === kind;
    const out = !!desk && files.some((e) => desk.papers.querySelector(`[data-paper="${e.id}"]`));
    node.disabled = !desk || !files.length;
    node.setAttribute('aria-expanded', String(shown));
    node.setAttribute('aria-label', `${DRAWERS[kind]} çekmecesi, ${files.length} kanıttan ${seen} tanesi incelendi`);
    node.classList.toggle('is-open', shown || out);
    node.querySelector('.drawer-tag').textContent = `${seen}/${files.length}`;
  }
}
const iconOf = (id) => art(id === 'case' ? 'case' : C.evidenceById[id].kind);
// Kanıt dosyası çekmeceden, vaka dosyası masadaki yerinden gelir
const homeOf = (id) => (id === 'case' ? sourceOf('case') : wall.drawers[drawerOf(C.evidenceById[id].kind)]);
// Çekmece açılır, dosya çıkar ve masada okunabilir bir kâğıda dönüşür
function openPaper(id, { quiet = false } = {}) {
  let paper = desk.papers.querySelector(`[data-paper="${id}"]`);
  if (!paper) {
    const start = homeOf(id)?.getBoundingClientRect();
    const close = () => closePaper(id);
    paper = id === 'case' ? casePaper(close) : evidencePaper(C.evidenceById[id], { onClose: close, marks: S.marks[id] ?? [], onMarks: (m) => { S.marks[id] = m; save(); } });
    desk.papers.prepend(paper);
    side.classList.add('has-open');
    markOpened(id); setObjectState(id, true); drawDrawers();
    if (!quiet) {
      if (narrow.matches) paper.scrollIntoView({ block: 'start' }); else side.scrollTop = Math.max(desk.papers.offsetTop - side.offsetTop - 60, 0);
      if (sound && id !== 'case') drawerSound();
      const end = paper.querySelector('.paper-head .art').getBoundingClientRect();
      fly(iconOf(id), start, end, { duration: 320 });
      play(paper, [{ clipPath: 'inset(-6px -6px 100% -6px)' }, { clipPath: 'inset(-6px)' }], { duration: 320, delay: 160, easing: 'steps(8)' });
    }
  } else if (!quiet) paper.scrollIntoView({ block: narrow.matches ? 'start' : 'nearest' });
  if (!quiet) paper.querySelector('h3').focus({ preventScroll: true });
}
// Dosya çekmecesine geri girer, masadaki nesnenin üstünde "İncelendi" damgası kalır
function closePaper(id) {
  const paper = desk.papers.querySelector(`[data-paper="${id}"]`);
  if (!paper) return;
  const from = paper.querySelector('.paper-head .art').getBoundingClientRect();
  paper.remove();
  side.classList.toggle('has-open', !!desk.papers.children.length);
  setObjectState(id, false);
  const src = sourceOf(id);
  src?.focus({ preventScroll: !narrow.matches });
  const home = homeOf(id);
  fly(iconOf(id), from, home?.getBoundingClientRect(), { duration: 320 });
  // Çekmece, dosya içine girene kadar açık görünür
  drawDrawers();
  if (id !== 'case' && !home.classList.contains('is-open')) play(home, [{ transform: 'translateY(6px)' }, { transform: 'translateY(6px)', offset: .8 }, { transform: 'none' }], { duration: 400, easing: 'steps(6)' });
  if (sound && id !== 'case') drawerSound();
  play(src?.querySelector('.seen-stamp'), [{ transform: 'translateY(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, delay: 320, easing: 'steps(4)' });
}
function togglePaper(id) {
  if (desk.papers.querySelector(`[data-paper="${id}"]`)) closePaper(id); else openPaper(id);
}
// kind: dolaptaki çekmece; 'rest': mobilde bu görevin dışındaki bütün kanıtlar
function toggleDrawer(kind) {
  if (!desk) return;
  const open = desk.drawer.hidden || desk.kind !== kind;
  const files = C.evidence.filter((e) => (kind === 'rest' ? !desk.related.includes(e.id) : drawerOf(e.kind) === kind));
  desk.kind = kind;
  desk.drawer.hidden = !open;
  desk.drawer.replaceChildren(el('h2', {}, kind === 'rest' ? 'Dolaptaki diğer kanıtlar' : `${DRAWERS[kind]} çekmecesi`), el('div', { class: 'pile' }, files.map((e) => deskObject(e.id))));
  files.forEach((e) => { if (desk.papers.querySelector(`[data-paper="${e.id}"]`)) setObjectState(e.id, true); });
  side.querySelector('[data-rest]')?.setAttribute('aria-expanded', String(open && kind === 'rest'));
  drawDrawers();
  if (sound) drawerSound();
  if (!open) return;
  if (narrow.matches) desk.drawer.scrollIntoView({ block: 'nearest' }); else side.scrollTop = 0;
  [...desk.drawer.querySelectorAll('.obj')].forEach((o, i) => play(o, [{ transform: 'translateY(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, delay: i * 30, easing: 'steps(5)' }));
  desk.drawer.querySelector('.obj')?.focus({ preventScroll: true });
}
function showDesk({ related, sorting = false, traps = [] }) {
  const rest = C.evidence.filter((e) => !related.includes(e.id));
  const pile = el('div', { class: 'pile' }, related.map((id) => { const o = deskObject(id); if (sorting) o.classList.add('only-narrow'); return o; }), deskObject('case'));
  const papers = el('div', { class: 'papers' });
  const drawer = el('div', { class: 'pulled-drawer', role: 'group', 'aria-label': 'Dolaptan çıkan kanıtlar', hidden: true });
  desk = { related, papers, drawer, kind: null };
  side.className = sealed ? 'just-sealed' : '';
  side.replaceChildren(...[
    traps.length ? el('div', { class: 'only-wide' }, traps.map((m) => trapCard(m, 'fallen'))) : null,
    el('div', { class: 'desk-head' }, el('h2', {}, related.length ? 'Bu görevin kanıtları' : 'Masadaki dosya'), el('p', { class: 'seen-count', role: 'status' }, countText())),
    sorting ? el('p', { class: 'only-wide desk-note' }, 'Kanıtlar görev kâğıdının üstünde. "Oku" dediğin buraya açılır.') : null,
    pile, papers,
    el('button', { type: 'button', class: 'put only-narrow', 'data-rest': '', 'aria-expanded': 'false', onclick: () => toggleDrawer('rest') }, `Diğer kanıtlar (${rest.length})`),
    el('p', { class: 'only-wide desk-note' }, 'Öteki kanıtlar dosya dolabında, türüne göre çekmecelerde.'),
    drawer, el('p', { class: 'desk-note' }, 'Kaynaklar gizlidir ve kişilere atfedilmez (TAMAR §3.3.1).'), officeInline()].filter(Boolean));
  if (!narrow.matches) side.insertBefore(drawer, side.querySelector('.desk-head'));
  drawDrawers();
  side.hidden = false;
  side.scrollTop = 0;
}
function hideSide() { side.hidden = true; side.replaceChildren(); desk = null; drawDrawers(); }

// ---------- Duvar: kule, rozet panosu, dolap ----------
// Mobilde duvar ince bir şerittir; tahta ve pano sayfanın içinde durur
const towerNote = () => el('p', { class: 'muted small' }, 'Her pencere bir görevdir ve görev bitince yanar. Harf, uzman derecesini gösterir. Yanan pencere seviyeye ulaşıldığı anlamına gelmez.');
const officeInline = () => el('div', { class: 'only-narrow office-inline' }, el('h2', {}, 'Olgunluk kulesi'), el('div', { class: 'board' }, tower(C, S.tasks, { fresh: sealed?.task })), towerNote(),
  el('h2', {}, 'Rozet panosu'), el('div', { class: 'pano' }, badgeBoard(allBadges(), sealed?.newBadges)));
function drawBadges(fresh = []) {
  wall.pano.replaceChildren(badgeBoard(allBadges(), fresh));
  side.querySelector('.office-inline .pano')?.replaceChildren(badgeBoard(allBadges(), fresh));
}
function drawWall() {
  const done = C.tasks.filter((t) => S.tasks[t.id]).length;
  const step = { intro: 0, pre: 0, case: 0, task: S.taskIndex, feedback: S.taskIndex }[S.screen] ?? C.tasks.length - 1;
  wall.day(daylight(step, C.tasks.length));
  wall.board.replaceChildren(tower(C, S.tasks, { fresh: sealed?.task }));
  drawBadges(sealed?.newBadges);
  wall.archive.replaceChildren(el('span', { class: 'drawer-name' }, `Biten görevler: ${done}`));
  if (sealed?.streakUp) wall.cup.querySelectorAll('.puff').forEach((p, i) =>
    play(p, [{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, offset: .4 }, { opacity: 0, transform: 'translateY(-3px)' }], { duration: 700, delay: i * 50, easing: 'steps(6)' }));
}
function tick() {
  if (!S || !wall) return;
  const label = clockText(spent());
  wall.time(S.spent, label);
  const t = tally.querySelector('.time');
  if (t && t.textContent !== label) t.textContent = label;
}
// Bitmiş görev kâğıdı dolaba uçar, yenisi masaya kayar
function fileAway(next) {
  const old = app.querySelector('.sheet');
  const from = old?.getBoundingClientRect();
  const copy = motion.on && old ? old.cloneNode(true) : null;
  next();
  if (!copy) return;
  copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  const c = wall.archive.getBoundingClientRect();
  fly(copy, from, c.width ? c : { left: innerWidth - 60, top: 60, width: 60, height: 40 }, { duration: 420, fade: true, scale: true });
  play(wall.archive, [{ transform: 'translateY(6px)' }, { transform: 'translateY(6px)', offset: .75 }, { transform: 'none' }], { duration: 560, easing: 'steps(6)' });
  // Mobilde transform yok: kâğıdın içindeki sabit mühür çubuğunu ekrandan kaydırırdı
  play(app.querySelector('.sheet'), narrow.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(72px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 400, easing: 'steps(8)' });
}
const taskTitle = (i) => [`Görev ${i + 1}`, topicOf(C.tasks[i])].filter(Boolean).join(' · ');
function startTask(index) {
  fileAway(() => go('task', { taskIndex: index, taskStart: spent() }));
  if (motion.on) arrivalScene({ title: taskTitle(index), scenery: wall.scenery(), onDone: () => { S.taskStart = spent(); window.scrollTo(0, 0); focusTitle(); } });
}

const caseFacts = () => {
  const a = C.case.assessment;
  return el('dl', { class: 'facts' }, [['Sektör', C.case.company.sector], ['Büyüklük', C.case.company.size],
    ['Değerlendirme', `${a.type === 'formal' ? 'Formal (resmi derece üretir)' : 'Informal (derece üretmez)'}, hedef Level ${a.targetLevel}`],
    ['Sponsor', a.sponsor], ['Senin rolün', a.learnerRole]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', { html: inlineMd(v) }))));
};
const level2Table = () => {
  const r = C.case.assessment.level2Ratings;
  return r ? el('div', { class: 'scroll' }, el('table', { class: 'practice-table' }, el('tr', {}, el('th', {}, 'Süreç alanı'), Object.keys(r).map((k) => el('th', {}, k))),
    el('tr', {}, el('th', {}, 'Derece'), Object.values(r).map((v) => el('td', {}, el('span', { class: 'badge' }, v)))))) : null;
};

// ---------- Ekranlar ----------
function intro() {
  hideSide();
  const prev = restore();
  const resume = prev && prev.screen !== 'intro' && prev.screen !== 'result';
  return el('section', { class: 'dossier' },
    el('div', { class: 'label' },
      el('h1', { html: `${inlineMd(C.case.company.name)} Level 3'e hazır mı?` }),
      el('p', { class: 'lead' }, 'Kararı sen mühürleyeceksin. Masandaki kanıtları oku, TMMi Level 3 pratiklerini derecelendir, sonra mührünü uzmanınkiyle karşılaştır.'),
      el('p', {}, el('strong', {}, 'Rolün: '), el('span', { html: inlineMd(C.case.assessment.learnerRole) }), '. Yaklaşık 30–45 dakika sürer.'),
      el('div', { class: 'actions start' },
        el('button', { class: 'primary', onclick: () => { lastTick = Date.now(); go('pre', { quiz: null, startedAt: Date.now() }); } }, resume ? 'Yeni dosya aç' : 'Dosyayı aç'),
        resume ? el('button', { class: 'secondary', onclick: () => {
          S = { ...fresh(), ...prev };
          // Eski kayıtlarda süre alanı yoktur: görev süreleri toplanır
          if (prev.spent === undefined) { S.spent = Object.values(S.tasks).reduce((a, x) => a + (x.seconds || 0) * 1000, 0); S.taskStart = S.spent; }
          lastTick = Date.now(); render();
        } }, 'Kaldığın yerden devam et') : null),
      el('p', { class: 'muted small' }, `Katılımcı kodun ${S.code}. Adını hiçbir yere yazman gerekmez.`)),
    el('div', { class: 'cover-notes' }, stamp({ text: 'L3?', tone: 'cover', label: 'Karar bekliyor mührü' }),
      el('h2', {}, 'Nasıl ilerler?'),
      el('ol', { class: 'steps' }, el('li', {}, `${C.tests.pre.length} soruluk ön test. Puan gösterilmez, bilmediğini tahmin et.`), el('li', {}, 'Vaka dosyası.'),
        el('li', {}, `${C.tasks.length} görev. Her kararında ne kadar emin olduğunu da söylersin; hemen ardından uzman kararı ve nedeni gelir.`), el('li', {}, `Değerlendirici reytingin ${RATING.start} ile başlar. Doğru kararlar artırır, yanlışlar düşürür; çok emin olmak ikisini de büyütür.`), el('li', {}, 'Son test ve kapanış raporun.'))),
    el('div', { class: 'cover-sheet' }, el('h2', {}, 'Bitirdiğinde'), el('ul', { class: 'outcomes' }, C.outcomes.map((o) => el('li', { html: inlineMd(o.text) })))));
}

// Ön/son test: sorular tek tek gelir; puan, seri ve rozet yoktur
function quiz(kind) {
  hideSide();
  const qs = C.tests[kind];
  if (S.quiz?.kind !== kind) S.quiz = { kind, index: 0, answers: {} };
  const Q = S.quiz, i = Q.index, q = qs[i], last = i === qs.length - 1;
  const finish = () => {
    const result = { score: qs.filter((x) => Q.answers[x.id] === x.answer).length, total: qs.length, answers: { ...Q.answers } };
    if (kind === 'pre') go('case', { pre: result, quiz: null }); else go('result', { post: result, quiz: null, ...stopClock() });
  };
  const next = el('button', { class: 'primary', disabled: !Q.answers[q.id], onclick: () => (last ? finish() : go(kind, { quiz: { ...Q, index: i + 1 } })) },
    last ? (kind === 'pre' ? 'Ön testi bitir' : 'Son testi bitir') : 'Sonraki soru');
  return el('section', { class: 'sheet quiz' },
    el('p', { class: 'where' }, `${kind === 'pre' ? 'Ön test' : 'Son test'}, soru ${i + 1} / ${qs.length}`),
    el('div', { class: 'quiz-bar', 'aria-hidden': 'true' }, qs.map((x, n) => el('i', { class: n < i ? 'done' : n === i ? 'now' : '' }))),
    el('h1', { id: 'quiz-q', html: inlineMd(q.stem) }),
    el('div', { class: 'options', role: 'radiogroup', 'aria-labelledby': 'quiz-q' }, q.options.map((o, n) => el('label', { class: 'option' },
      el('input', { type: 'radio', name: `${kind}-${q.id}`, value: o, checked: Q.answers[q.id] === o, onchange: () => { Q.answers[q.id] = o; save(); next.disabled = false; } }),
      el('span', { class: 'key', 'aria-hidden': 'true' }, 'ABCDEFGH'[n]), mdEl(o, 'span')))),
    i === 0 ? el('p', { class: 'muted' }, kind === 'pre' ? 'Bilmiyorsan tahmin et. Bu test not için değil, ne öğrendiğini görebilmen için.' : 'Ön testteki konuların aynısı. Sonucunu bitince göreceksin.') : null,
    el('div', { class: 'actions' }, i ? el('button', { class: 'secondary', onclick: () => go(kind, { quiz: { ...Q, index: i - 1 } }) }, 'Önceki soru') : null, next));
}

function caseScreen() {
  hideSide();
  return el('section', { class: 'sheet case' },
    el('div', { class: 'page' },
      el('h1', { html: inlineMd(C.case.company.name) }), caseFacts(),
      el('h2', {}, 'Neden değerlendirme yapılıyor?'), prose(C.case.trigger)),
    el('div', { class: 'page' }, el('h2', {}, 'Bağlam'), prose(C.case.context)),
    el('div', { class: 'case-foot' }, el('p', { class: 'muted small' }, 'Beyaz tahtadaki kulede Level 2 dereceleri önceki değerlendirmeden geliyor. Level 3 iskelede: her pencere bir görev ve sen karar verdikçe yanacak.')),
    officeInline(),
    el('div', { class: 'actions' }, el('p', { class: 'muted small' }, 'Vaka dosyası görevler sırasında da masanda duracak.'),
      el('button', { class: 'primary', onclick: () => startTask(0) }, 'İlk göreve geç')));
}

const STAGE = { planning: 'planlama', evidence: 'kanıt inceleme', 'practice-rating': 'pratik derecelendirme',
  'goal-rating': 'hedef derecelendirme', 'pa-ml-rating': 'süreç alanı ve seviye kararı', improvement: 'iyileştirme önerisi' };
const where = (task, extra = '') => el('p', { class: 'where' }, `Görev ${S.taskIndex + 1} / ${C.tasks.length}, ${STAGE[task.stage] || task.stage}${extra}`);

function taskScreen() {
  const task = C.tasks[S.taskIndex];
  const related = task.evidence || [];
  showDesk({ related, sorting: task.interaction.type === 'sort' });
  if (!related.length) openPaper('case', { quiet: true });
  const graded = isGraded(task);
  const type = getType(task.interaction.type);
  let confidence = null;

  const hint = el('p', { class: 'seal-hint', id: 'seal-hint', role: 'status' });
  const btn = el('button', { class: 'primary seal-btn', disabled: true, 'aria-describedby': 'seal-hint' }, 'Kararı mühürle');
  const update = () => {
    const missing = comp.missing() || (graded && !confidence ? 'Ne kadar emin olduğunu seç' : '');
    const unread = related.filter((id) => !S.opened.includes(id));
    btn.disabled = !!missing;
    const text = missing || (unread.length ? `${unread.join(', ')} henüz açılmadı. Yine de mühürleyebilirsin.` : '');
    if (hint.textContent !== text) hint.textContent = text;
  };
  const comp = type.render(task, { ...C, read: togglePaper }, update);
  app.addEventListener('evidence-opened', function onOpened() { if (!btn.isConnected) app.removeEventListener('evidence-opened', onOpened); else update(); });

  btn.addEventListener('click', () => {
    const value = comp.value();
    const before = { badges: earnedIds(), streak: rating().streak };
    S.tasks[task.id] = { ...value, ...type.evaluate(task, value), ...(graded ? { confidence } : {}), seconds: Math.max(Math.round((spent() - (S.taskStart ?? S.spent)) / 1000), 0) };
    const newBadges = earnedIds().filter((b) => !before.badges.includes(b)), streak = rating().streak;
    sealed = { task: task.id, newBadges, streakUp: streak >= 2 && streak > before.streak, hotNow: streak >= HOT_STREAK && before.streak < HOT_STREAK };
    Object.assign(S, { screen: 'feedback' }); save(); // sahne sırasında sayfa yenilenirse geri bildirim açılır
    const show = () => { if (sound && newBadges.length) badgeSound(.3); render(); };
    if (motion.on) { expertScene({ ...expertView(task), scenery: wall.scenery(), onDone: show }); return; }
    if (sound) sealSound();
    show();
  });

  const bar = el('div', { class: 'sealbar' },
    graded ? el('fieldset', { class: 'confidence' }, el('legend', {}, 'Ne kadar eminsin?'),
      Object.entries(CONFIDENCE).map(([k, c]) => el('label', {}, el('input', { type: 'radio', name: 'confidence', value: k, onchange: () => { confidence = Number(k); update(); } }), el('span', {}, c.label, el('small', {}, ` ×${num2(c.multiplier)}`))))) : null,
    el('div', { class: 'seal-go' }, hint, btn));
  const node = el('section', { class: 'sheet task' },
    where(task),
    el('h1', { class: 'prompt' }, el('span', { html: inlineMd(task.prompt.split(/\n{2,}/)[0]) })),
    task.prompt.includes('\n\n') ? mdEl(task.prompt.split(/\n{2,}/).slice(1).join('\n\n')) : null,
    related.length ? el('div', { class: 'chips only-narrow' }, el('span', {}, 'Kanıtı aç:'), related.map((id) => el('button', { type: 'button', class: 'chip', onclick: () => openPaper(id) }, id))) : null,
    comp.node, bar);
  update();
  return node;
}

const num2 = (n) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
// Uzmanın söyleyecekleri: tepki, kendi kararı, gerekçe ve (varsa) tuzak. Gerekçe metni içerikten aynen gelir
function expertView(task) {
  const r = S.tasks[task.id], outcome = outcomeOf(task, r), free = outcome === null;
  const answer = free ? '' : describeExpert(task), short = answer.length <= 40 && !answer.includes('\n');
  const trap = triggeredIds(task, r.answer).map((id) => C.mcById[id]).find(Boolean);
  return {
    title: taskTitle(S.taskIndex), outcome, prefs,
    mine: { seal: { text: stampText(task, r.answer), icon: free ? 'closed' : null }, text: free ? 'Serbest gerekçe' : describeAnswer(task, r, C) },
    expert: { seal: { text: free ? '' : stampText(task, task.expert.answer), icon: free ? 'expert' : null }, text: free ? 'Örnek gerekçe' : answer },
    trap: trap?.statement,
    steps: [{ text: lineFor(outcome, S.taskIndex) }, free ? null : { text: short ? LINES.answer.replace('{cevap}', answer) : LINES.answerOnPaper, cue: 'seal' },
      { text: task.expert.rationale }, trap ? { text: `${LINES.trap} ${trap.whyWrong}`, cue: 'trap' } : null].filter(Boolean),
    sounds: { seal: (delay) => { if (sound) sealSound(delay); } },
  };
}

// Reyting değişimi ve nasıl hesaplandığı
function ratingLine(task) {
  const p = rating().perTask[task.id];
  if (!p) return el('p', { class: 'points' }, 'Bu görev reytingi etkilemez.');
  const sure = `${CONFIDENCE[S.tasks[task.id].confidence]?.label ?? CONFIDENCE[1].label} ${num2(p.confidence)}`;
  const how = { right: `Doğru karar ${RATING.right} × seri ${num2(p.multiplier)} × ${sure}.`, wrong: `Uzmandan farklı karar ${-RATING.wrong} × hata serisi ${num2(p.multiplier)} × ${sure}.`, neutral: 'Kanıtların en az yarısı doğru yerde: serilerin değişmedi.' }[p.outcome];
  const limit = p.change === p.raw ? '' : ` Reyting ${RATING.min} ile ${RATING.max} arasında kalır.`;
  return el('p', { class: `points ${p.change < 0 ? 'down' : 'up'}` }, el('strong', {}, p.change ? `${signed(p.change)} reyting` : 'Reyting aynı'), el('span', {}, `${how} ${p.change ? `Reytingin ${num(p.before)} iken ${num(p.value)} oldu.` : `Reytingin ${num(p.value)}.`}${limit}`));
}

const trapCard = (m, state) => el('article', { class: `trap ${state}` },
  el('p', { class: 'trap-state' }, { fallen: 'Tuzağa düştün', avoided: 'Tuzaktan kaçtın', pending: 'Görevi bitmedi' }[state]),
  el('h3', { html: inlineMd(`“${m.statement}”`) }),
  el('p', {}, el('strong', {}, 'Neden yanlış? '), el('span', { html: inlineMd(m.whyWrong) })),
  el('p', {}, el('strong', {}, 'Doğrusu: '), el('span', { html: inlineMd(m.correct) })),
  refList(m.refs));

function feedbackScreen() {
  const task = C.tasks[S.taskIndex];
  const r = S.tasks[task.id];
  const animate = !!sealed;
  const traps = triggeredIds(task, r.answer).map((id) => C.mcById[id]).filter(Boolean);
  const won = allBadges().filter((b) => sealed?.newBadges.includes(b.id));
  showDesk({ related: task.evidence || [], traps });
  const verdict = r.correct === true ? 'Uzmanla aynı karar' : r.correct === false ? (r.ratio > 0 ? 'Kısmen aynı karar' : 'Uzman farklı karar verdi') : 'Gerekçeni uzmanınkiyle karşılaştır';
  const specific = task.feedback && typeof r.answer === 'string' ? task.feedback[r.answer] : null;
  const last = S.taskIndex === C.tasks.length - 1;
  const free = task.interaction.type === 'rationale';
  const mine = stamp({ text: stampText(task, r.answer), icon: free ? 'closed' : null, tone: 'mine', label: 'Senin mührün' });
  // Animasyon kapalıyken sahne yerine altyazılı açıklama bu ekranın üstünde durur
  explain = animate && !motion.on ? explainPanel({ ...expertView(task), onClose: () => { explain = null; focusTitle(); } }) : null;
  const node = el('section', { class: `sheet feedback ${animate ? 'animate' : ''} ${r.correct === true ? 'is-same' : r.correct === false ? 'is-different' : ''}` },
    explain?.node, where(task, ', sonuç'),
    el('h1', {}, verdict), ratingLine(task),
    won.length ? el('p', { class: 'new-badge' }, el('strong', {}, `Yeni rozet: ${won.map((b) => b.name).join(', ')}.`), ' Panoya iğnelendi.') : null,
    el('div', { class: 'copies' },
      el('div', { class: 'copy pink' }, el('div', { class: 'press' }, mine, r.correct === true ? el('span', { class: 'tick', 'aria-hidden': 'true', html: tickSvg() }) : null),
        el('h2', {}, 'Senin cevabın'), mdEl(describeAnswer(task, r, C) || 'Serbest gerekçe'),
        r.detail ? el('p', { class: 'muted' }, r.detail) : null,
        r.rationale ? el('div', {}, el('h3', {}, 'Gerekçen'), el('p', {}, r.rationale)) : null),
      el('div', { class: 'copy yellow' }, stamp({ text: free ? '' : stampText(task, task.expert.answer), icon: free ? 'expert' : null, tone: 'expert', label: 'Uzmanın mührü' }),
        el('h2', {}, 'Uzman cevabı'), free ? null : mdEl(describeExpert(task)),
        el('h3', {}, 'Neden?'), prose(task.expert.rationale))),
    specific ? el('div', { class: 'note' }, mdEl(specific)) : null,
    el('div', { class: 'sources' }, el('h2', {}, 'Dayanak'), refList(task.refs)),
    traps.length ? el('div', { class: 'only-narrow' }, traps.map((m) => trapCard(m, 'fallen'))) : null,
    el('div', { class: 'actions' }, el('button', { class: 'primary', onclick: () => (last ? fileAway(() => go('post', { quiz: null })) : startTask(S.taskIndex + 1)) },
      last ? 'Son teste geç' : 'Sonraki görev')));
  return node;
}

function resultScreen() {
  hideSide();
  const rt = rating(), title = titleOf(rt.value).name, bs = allBadges(), traps = trapStates(C.tasks, S.tasks);
  const graded = Object.values(S.tasks).filter((x) => x.correct !== null);
  const minutes = Math.round(spent() / 6000) / 10; // dakika, ondalıklı
  const data = {
    participant: S.code, startedAt: new Date(S.startedAt).toISOString(), minutes, seconds: Math.round(S.spent / 1000),
    pre: S.pre, post: S.post,
    tasks: Object.fromEntries(Object.entries(S.tasks).map(([id, x]) => [id, { answer: x.answer, correct: x.correct, seconds: x.seconds, rationale: x.rationale, confidence: x.confidence, ratingChange: rt.perTask[id]?.change }])),
    game: { rating: { start: RATING.start, final: rt.value, shown: shownRating(rt.value), title, history: rt.history }, bestStreak: rt.bestStreak, badges: bs.filter((b) => b.earned).map((b) => b.id), evidenceOpened: [...S.opened] },
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = el('a', { href: url, download: `sergenella-${S.code}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const row = (name, t) => el('div', { class: 'growth-row' }, el('span', {}, name),
    el('span', { class: 'growth-cells', 'aria-hidden': 'true' }, Array.from({ length: t?.total ?? 0 }, (_, i) => el('i', { class: i < t.score ? 'on' : '' }))), el('strong', {}, `${t?.score ?? 0} / ${t?.total ?? 0}`));
  const won = bs.filter((b) => b.earned).length;
  return el('section', { class: 'sheet result' },
    el('div', { class: 'result-head' },
      ratingCard(rt, { big: true }),
      el('div', {}, el('h1', {}, 'Dosya kapandı'),
        el('p', { class: 'lead' }, 'Unvanın: ', el('strong', {}, title), `. Reytingin ${RATING.start} ile başladı, ${shownRating(rt.value)} ile bitti.`),
        el('p', {}, `${graded.length} kararın ${graded.filter((x) => x.correct).length} tanesinde uzmanla aynı sonuca vardın. En uzun serin ${rt.bestStreak} görev, süren ${timeWords(S.spent)}.`),
        el('h2', {}, 'Ön testten son teste'), el('div', { class: 'growth' }, row('Ön test', S.pre), row('Son test', S.post)),
        el('p', { class: 'muted small' }, 'Test sonuçları reytinge katılmaz.')),
      el('div', { class: 'result-tower' }, el('div', { class: 'board' }, tower(C, S.tasks)))),
    el('h2', {}, `Rozetler: ${won} / ${bs.length}`),
    el('ul', { class: 'badges' }, bs.map((b) => el('li', { class: b.earned ? 'won' : 'locked' }, badgeArt(b),
      el('span', {}, el('strong', {}, b.name), el('span', {}, b.how))))),
    el('h2', {}, 'Tuzak koleksiyonu'),
    el('div', { class: 'traps' }, C.misconceptions.filter((m) => traps[m.id]).map((m) => trapCard(m, traps[m.id]))),
    el('h2', {}, 'Son test cevapları'),
    C.tests.post.map((q, i) => { const ok = S.post.answers[q.id] === q.answer;
      return el('details', { class: 'answer' }, el('summary', {}, el('span', { class: `mark ${ok ? 'ok' : 'no'}` }, ok ? 'Doğru' : 'Yanlış'), el('span', { html: `${i + 1}. ${inlineMd(q.stem)}` })),
        ok ? null : el('p', {}, `Senin cevabın: ${S.post.answers[q.id]}`), el('p', {}, el('strong', {}, `Doğru cevap: ${q.answer}`)), mdEl(q.explanation, 'div', 'muted')); }),
    el('div', { class: 'note' }, el('p', {}, `Pilot çalışmasına katıldıysan sonuç dosyasını indirip takıma ilet. Dosyada adın yer almaz, yalnızca katılımcı kodun (${S.code}) bulunur.`)),
    el('div', { class: 'actions' },
      el('button', { class: 'secondary', onclick: () => { try { localStorage.removeItem(STORE_KEY); } catch { /* yok say */ } S = fresh(); render(); } }, 'Baştan başla'),
      el('button', { class: 'primary', onclick: download }, 'Sonuç dosyasını indir')));
}

// ---------- Üst çubuk ----------
function drawHeader() {
  const on = !['intro', 'pre'].includes(S.screen);
  path.hidden = !on;
  path.replaceChildren(el('ol', {}, C.tasks.map((t, i) => {
    const r = S.tasks[t.id];
    const now = ['task', 'feedback'].includes(S.screen) && i === S.taskIndex;
    const state = !r ? '' : r.correct === true ? 'same' : r.correct === false ? 'diff' : 'done';
    const words = { '': now ? 'şu anki görev' : 'bekliyor', same: 'uzmanla aynı', diff: 'uzmandan farklı', done: 'tamamlandı' }[state];
    return el('li', { class: `${state} ${now ? 'now' : ''}`, 'aria-current': now ? 'step' : null, 'aria-label': `Görev ${i + 1}, ${words}` }, state === 'same' ? '✓' : state === 'diff' ? '≠' : String(i + 1));
  })));
  // Testlerde reyting gösterilmez
  const game = ['case', 'task', 'feedback', 'result'].includes(S.screen);
  const rt = rating(), change = S.screen === 'feedback' ? rt.perTask[C.tasks[S.taskIndex].id]?.change : undefined;
  tally.hidden = !game;
  tally.replaceChildren(...(game ? [
    rt.streak >= 2 && S.screen !== 'result' ? el('span', { class: 'streak' }, `Seri ${rt.streak}`) : null,
    el('span', { class: 'time', title: 'Geçen süre' }, clockText(spent())),
    el('span', { class: 'card-slot' }, !change ? null : el('span', { class: `delta ${change < 0 ? 'down' : 'up'}`, 'aria-hidden': 'true' }, signed(change)), ratingCard(rt, { flash: sealed?.hotNow })),
  ].filter(Boolean) : []));
}
// Değişim, mührün üstünden kalkıp karttaki yerine uçar
function flyDelta() {
  const delta = tally.querySelector('.delta'), from = app.querySelector('.press')?.getBoundingClientRect();
  if (!delta || !from) return;
  const to = delta.getBoundingClientRect();
  const dx = Math.round(from.left + from.width / 2 - to.left - to.width / 2), dy = Math.round(Math.min(from.top, innerHeight - 120) - to.top);
  play(delta, [{ transform: `translate(${dx}px, ${dy}px)`, opacity: 0 }, { transform: `translate(${dx}px, ${dy - 24}px)`, opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], { duration: 560, delay: 240, easing: 'steps(16)' });
}
const keep = (key, v) => { try { localStorage.setItem(key, v ? '1' : '0'); } catch { /* depolama yoksa yalnızca bu oturumda geçerli */ } };
const recall = (key, fallback) => { try { const v = localStorage.getItem(key); return v === null ? fallback : v === '1'; } catch { return fallback; } };
function setSound(v) {
  sound = v;
  soundBtn.setAttribute('aria-pressed', String(v)); soundBtn.textContent = `Efektler: ${v ? 'açık' : 'kapalı'}`;
}
// Cihazın azaltılmış hareket ayarı her zaman önceliklidir
let wantsMotion = true;
function setMotion(v) {
  wantsMotion = v;
  motion.on = v && !reduced.matches;
  document.body.dataset.motion = motion.on ? 'on' : 'off';
  motionBtn.setAttribute('aria-pressed', String(motion.on));
  motionBtn.disabled = reduced.matches;
  motionBtn.textContent = `Animasyonlar: ${motion.on ? 'açık' : reduced.matches ? 'kapalı (cihaz ayarı)' : 'kapalı'}`;
  if (!motion.on) skipScene();
  if (!motion.on) document.getAnimations().forEach((a) => { try { a.finish(); } catch { a.cancel(); } });
}
// Altyazı hızı: tercih saklanır
const prefs = {
  speed: (() => { try { const v = Number(localStorage.getItem(SPEED_KEY)); return SPEEDS.includes(v) ? v : 1; } catch { return 1; } })(),
  setSpeed(v) { prefs.speed = v; try { localStorage.setItem(SPEED_KEY, String(v)); } catch { /* yalnızca bu oturumda geçerli */ } },
};
addEventListener('pagehide', () => { if (S && S.screen !== 'intro') save(); });
soundBtn.addEventListener('click', () => { setSound(!sound); keep(SOUND_KEY, sound); });
motionBtn.addEventListener('click', () => { setMotion(!wantsMotion); keep(MOTION_KEY, wantsMotion); });
reduced.addEventListener('change', () => setMotion(wantsMotion));

// ---------- Çizim ----------
const SCREENS = { intro, pre: () => quiz('pre'), case: caseScreen, task: taskScreen, feedback: feedbackScreen, post: () => quiz('post'), result: resultScreen };
function focusTitle() { const h = app.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
function render() {
  explain?.stop(); explain = null;
  document.body.dataset.screen = S.screen;
  drawHeader(); drawWall();
  app.replaceChildren(SCREENS[S.screen]());
  const animate = !!sealed;
  sealed = null;
  tick();
  $('layout').classList.toggle('with-side', !side.hidden);
  window.scrollTo(0, 0);
  if (animate) flyDelta();
  if (explain) explain.start(); else focusTitle();
}

try {
  C = await loadContent();
  S = fresh();
  wall = buildWall($('wall'), { onDrawer: toggleDrawer });
  // Mobilde dolap süstür; kanıtlar görevin altındaki listeden açılır
  const syncCabinet = () => { wall.cabinet.inert = narrow.matches; };
  narrow.addEventListener('change', syncCabinet); syncCabinet();
  setSound(recall(SOUND_KEY, false)); setMotion(recall(MOTION_KEY, true));
  render();
  setInterval(tick, 1000);
} catch (e) {
  console.error(e);
  app.append(el('div', { class: 'error' }, el('strong', {}, 'İçerik yüklenemedi. '), e.message,
    el('p', {}, 'Siteyi depo kökünden bir sunucuyla aç: npm run dev, ardından http://localhost:8080/site/')));
}
