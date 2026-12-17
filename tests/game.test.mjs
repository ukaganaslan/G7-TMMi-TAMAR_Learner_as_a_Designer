// Oyun mantığı birim testleri: reyting, seri, hata serisi, eminlik, sınırlar, rozet, tuzak, kule
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RATING, rateStep, ratingRun, outcomeOf, streakMultiplier, missMultiplier, shownRating, titleOf, badges, trapStates, triggeredIds, towerFloors, revealedLevel, daylight, isGraded, addTime, clockText, timeWords, topicOf, IDLE_GAP } from '../site/js/game.js';

const task = (id, extra = {}) => ({ id, refs: [], misconceptions: [], interaction: { type: 'rate' }, expert: { answer: 'P' }, ...extra });
const ok = (confidence = 1) => ({ correct: true, confidence, answer: 'P' });
const bad = (confidence = 1, answer = 'N') => ({ correct: false, confidence, answer });
const badge = (list, id) => list.find((b) => b.id === id).earned;

const sortTask = (id) => task(id, { interaction: { type: 'sort' } });
const part = (ratio, confidence = 1) => ({ correct: ratio === 1, ratio, confidence, answer: {} });
const run = (...results) => ratingRun(results.map((_, i) => task(`t${i}`)), Object.fromEntries(results.map((r, i) => [`t${i}`, r])));
const changes = (r) => r.history.map((h) => h.change);

test('Reyting: 60 ile başlar, cevap yokken değişmez', () => {
  assert.deepEqual(ratingRun([task('a')], {}), { value: 60, streak: 0, misses: 0, bestStreak: 0, perTask: {}, history: [] });
});

test('Reyting: seri çarpanı 1, 1,2, 1,4, 1,6, 1,8, 2 diye büyür ve 2\'de durur', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 40].map(streakMultiplier), [1, 1.2, 1.4, 1.6, 1.8, 2, 2, 2]);
  const r = run(ok(), ok(), ok(), ok(), ok(), ok(), ok());
  assert.deepEqual(changes(r), [2, 2.4, 2.8, 3.2, 3.6, 4, 4]);
  assert.equal(r.value, 82);
  assert.equal(r.bestStreak, 7);
});

// 10 görevde k doğrunun bütün dizilişleri (hepsi aynı eminlikle)
function spread(k, confidence) {
  const values = [];
  for (let mask = 0; mask < 1024; mask++) {
    const bits = Array.from({ length: 10 }, (_, i) => (mask >> i) & 1);
    if (bits.reduce((a, b) => a + b, 0) === k) values.push(run(...bits.map((x) => (x ? ok(confidence) : bad(confidence)))).value);
  }
  return { min: Math.min(...values), max: Math.max(...values), mean: values.reduce((a, b) => a + b, 0) / values.length };
}
const within = (x, lo, hi, what) => assert.ok(x >= lo && x <= hi, `${what}: ${x.toFixed(1)}, beklenen ${lo}-${hi}`);

test('Reyting hedefi: 10/10 ve hep çok emin 95-99 verir, 99\'a 8. doğrudan önce varılmaz', () => {
  const r = run(...Array(10).fill(ok(3)));
  within(r.value, 95, 99, '10/10');
  assert.equal(r.history.findIndex((h) => h.value === RATING.max), 7);
  assert.ok(run(...Array(10).fill(ok(1))).value < 95, 'hep tahminle 95 geçilmez');
});

test('Reyting hedefi: 7/10 ortalaması 70-80, 5/10 ortalaması 55-65 (her eminlikte)', () => {
  for (const c of [1, 2, 3]) {
    const seven = spread(7, c), five = spread(5, c);
    within(seven.mean, 70, 80, `7/10 ortalama, eminlik ${c}`);
    within(seven.min, 68, 80, `7/10 en düşük, eminlik ${c}`); within(seven.max, 70, 83, `7/10 en yüksek, eminlik ${c}`);
    within(five.mean, 55, 65, `5/10 ortalama, eminlik ${c}`);
    within(five.min, 51, 65, `5/10 en düşük, eminlik ${c}`); within(five.max, 55, 65, `5/10 en yüksek, eminlik ${c}`);
  }
});

test('Reyting: hata serisi çarpanı 1, 1,5, 2 diye büyür ve 2\'de durur', () => {
  assert.deepEqual([1, 2, 3, 4, 40].map(missMultiplier), [1, 1.5, 2, 2, 2]);
  const r = run(bad(), bad(), bad(), bad());
  assert.deepEqual(changes(r), [-2, -3, -4, -4]);
  assert.equal(r.value, 47);
});

test('Reyting: doğru hata serisini, yanlış doğru serisini sıfırlar', () => {
  const r = run(ok(), ok(), bad(), ok(), bad(), bad(), ok());
  assert.deepEqual(changes(r), [2, 2.4, -2, 2, -2, -3, 2]);
  assert.deepEqual(r.history.map((h) => h.streak), [1, 2, 0, 1, 0, 0, 1]);
  assert.deepEqual(r.history.map((h) => h.misses), [0, 0, 1, 0, 1, 2, 0]);
  assert.equal(r.bestStreak, 2);
});

test('Reyting: eminlik çarpanı hem artışta hem düşüşte geçerlidir', () => {
  assert.deepEqual([1, 2, 3].map((c) => changes(run(ok(c)))[0]), [2, 2.5, 3]);
  assert.deepEqual([1, 2, 3].map((c) => changes(run(bad(c)))[0]), [-2, -2.5, -3]);
  assert.equal(changes(run(ok(1), ok(3)))[1], 3.6);
  assert.equal(changes(run(bad(1), bad(3)))[1], -2 * 1.5 * 1.5);
  assert.equal(changes(run(ok(undefined)))[0], 2);
});

test('Reyting: 30\'un altına inmez, 99\'u geçmez; geçmişe uygulanan değişim yazılır', () => {
  const top = rateStep({ value: 98, streak: 5, misses: 0 }, 'right', 3);
  assert.deepEqual([top.value, top.change, top.raw], [RATING.max, 1, 6]);
  const low = rateStep({ value: 31, streak: 0, misses: 2 }, 'wrong', 3);
  assert.deepEqual([low.value, low.change, low.raw], [RATING.min, -1, -6]);
  assert.equal(run(...Array(12).fill(ok(3))).value, 99);
  assert.equal(run(...Array(12).fill(bad(3))).value, 30);
});

test('Reyting: sürükle-bırakta kısmi doğruluk', () => {
  const t = sortTask('s');
  assert.deepEqual([1, 0.75, 0.5, 0.49, 0.25, 0].map((x) => outcomeOf(t, part(x))), ['right', 'neutral', 'neutral', 'wrong', 'wrong', 'wrong']);
  assert.equal(outcomeOf(task('r', { interaction: { type: 'rank' } }), part(0.75)), 'wrong');
});

test('Reyting: nötr karar +1 verir, eminlikten etkilenmez, serileri değiştirmez', () => {
  const ts = [task('a'), task('b'), sortTask('s'), task('c')];
  const up = ratingRun(ts, { a: ok(), b: ok(), s: part(0.75, 3), c: ok() });
  assert.deepEqual(changes(up), [2, 2.4, 1, 2.8]);
  const down = ratingRun(ts, { a: bad(), b: bad(), s: part(0.5), c: bad() });
  assert.deepEqual(changes(down), [-2, -3, 1, -4]);
});

test('Rationale görevi reytingi ve serileri etkilemez', () => {
  const ts = [task('a'), task('r', { interaction: { type: 'rationale' } }), task('b')];
  const s = ratingRun(ts, { a: ok(), r: { correct: null, answer: null }, b: ok() });
  assert.equal(isGraded(ts[1]), false);
  assert.equal('r' in s.perTask, false);
  assert.equal(s.streak, 2);
  assert.equal(s.value, 64.4);
});

test('Unvan: sınırlar karttaki tam sayıya göredir', () => {
  const names = (...xs) => xs.map((x) => titleOf(x).name);
  assert.deepEqual(names(30, 59, 60, 74, 75, 89, 90, 99), ['Stajyer', 'Stajyer', 'Değerlendirici', 'Değerlendirici', 'Kıdemli değerlendirici', 'Kıdemli değerlendirici', 'Baş değerlendirici', 'Baş değerlendirici']);
  assert.equal(shownRating(74.5), 75);
  assert.equal(titleOf(74.5).name, 'Kıdemli değerlendirici');
});

test('Tuzak: tetiklenen yanılgı ve kart durumları', () => {
  const ts = [task('a', { misconceptions: [{ id: 'MC1', whenAnswer: 'F' }] }), task('b', { misconceptions: [{ id: 'MC2', whenAnswer: ['y', 'x'] }] })];
  assert.deepEqual(triggeredIds(ts[0], 'F'), ['MC1']);
  assert.deepEqual(triggeredIds(ts[1], ['x', 'y']), ['MC2']);
  assert.deepEqual(trapStates(ts, { a: bad(1, 'F') }), { MC1: 'fallen', MC2: 'pending' });
  assert.deepEqual(trapStates(ts, { a: ok(), b: ok() }), { MC1: 'avoided', MC2: 'avoided' });
});

test('Rozetler: kazanma koşulları', () => {
  const ts = ['a', 'b', 'c', 'd', 'e'].map((id) => task(id, { misconceptions: id === 'a' ? [{ id: 'MC1', whenAnswer: 'F' }] : [] }));
  const evidenceIds = ['EV01', 'EV02'];
  const good = badges({ tasks: ts, results: { a: ok(3), b: ok(3), c: ok(3), d: ok(1), e: bad(1) }, opened: ['EV02', 'EV01'], evidenceIds });
  assert.ok(good.every((b) => b.earned));
  const poor = badges({ tasks: ts, results: { a: bad(3, 'F'), b: ok(3), c: ok(3), d: bad(1) }, opened: ['EV01'], evidenceIds });
  assert.ok(poor.every((b) => !b.earned));
  const none = badges({ tasks: ts, results: {}, opened: [], evidenceIds });
  assert.ok(none.every((b) => !b.earned));
  assert.equal(badge(badges({ tasks: ts, results: {}, opened: evidenceIds, evidenceIds }), 'reader'), true);
});

test('Kule: tamamlanmamış görevin uzman cevabı sızmaz', () => {
  const ref = (processArea) => [{ processArea }];
  const ts = [task('a', { refs: ref('3.2 X') }), task('b', { refs: ref('3.2 X'), expert: { answer: 'L' } }), task('c', { refs: ref('3.10 Y') })];
  const floors = towerFloors(ts, { a: ok() });
  assert.deepEqual(floors.map((f) => f.area), ['3.10 Y', '3.2 X']);
  assert.deepEqual(floors[1].windows, [{ task: 'a', done: true, answer: 'P' }, { task: 'b', done: false }]);
  assert.equal(floors[1].complete, false);
  assert.equal(towerFloors(ts, { a: ok(), b: ok() })[1].complete, true);
});

test('Kule: seviye, seviye kararı görevi bitmeden bilinmez (gerçek içerik)', () => {
  const tasks = JSON.parse(readFileSync(new URL('../content/tasks.json', import.meta.url), 'utf8'));
  const decision = tasks.find((t) => t.stage === 'pa-ml-rating');
  const others = Object.fromEntries(tasks.filter((t) => t !== decision).map((t) => [t.id, ok()]));
  assert.equal(revealedLevel(tasks, others), null);
  assert.equal(typeof revealedLevel(tasks, { [decision.id]: bad() }), 'number');
  assert.equal(JSON.stringify(towerFloors(tasks, {})).includes('answer'), false);
});

test('Rozet: "Kendini bilen" çalışma bitmeden verilmez, sonradan geri alınmaz', () => {
  const ts = ['a', 'b', 'c', 'd'].map((id) => task(id));
  const run = (results) => badge(badges({ tasks: ts, results, opened: [], evidenceIds: ['EV01'] }), 'calibrated');
  assert.equal(run({ a: ok(3), b: ok(3), c: ok(3) }), false);
  assert.equal(run({ a: ok(3), b: ok(3), c: ok(3), d: bad(1) }), true);
  assert.equal(run({ a: ok(3), b: ok(3), c: ok(3), d: bad(3) }), false);
});

test('Gün ışığı: sabah başlar, ortada öğlen olur, yalnızca son görevde akşamdır', () => {
  const phases = Array.from({ length: 10 }, (_, i) => daylight(i, 10).phase);
  assert.equal(phases[0], 'morning');
  assert.equal(phases[5], 'noon');
  assert.deepEqual(phases.map((p) => p === 'evening'), Array.from({ length: 10 }, (_, i) => i === 9));
  assert.equal(daylight(99, 10).t, 1);
});

test('Süre: açık kalınan zaman birikir, uzun boşluk ve geri giden saat sayılmaz', () => {
  let t = 0;
  for (let i = 1; i <= 2400; i++) t = addTime(t, (i - 1) * 1000, i * 1000); // 40 dakika, saniyede bir
  assert.equal(t, 40 * 60000);
  assert.equal(addTime(t, 0, 60000), t + 60000); // arka plandaki sekme dakikada bir sayar
  assert.equal(addTime(t, 0, IDLE_GAP), t);
  assert.equal(addTime(t, 5000, 1000), t);
});

test('Süre: ilk dakikada da saniyeyle gösterilir', () => {
  assert.deepEqual([0, 42000, 725000, 3725000].map(clockText), ['0:00', '0:42', '12:05', '1:02:05']);
  assert.deepEqual([0, 42000, 60000, 2472000].map(timeWords), ['0 saniye', '42 saniye', '1 dakika', '41 dakika 12 saniye']);
});

test('Dosya konusu: gerçek görevlerde referanstan çıkar', () => {
  const tasks = JSON.parse(readFileSync(new URL('../content/tasks.json', import.meta.url), 'utf8'));
  const topics = Object.fromEntries(tasks.map((t) => [t.id, topicOf(t)]));
  assert.equal(topics.T04, 'TTP P2.3');
  assert.equal(topics.T03, 'TTP ve TPI');
  assert.equal(topics.T05, 'TPI G3');
  assert.equal(topics.T08, 'Seviye kararı');
  assert.ok(Object.values(topics).every(Boolean));
});
