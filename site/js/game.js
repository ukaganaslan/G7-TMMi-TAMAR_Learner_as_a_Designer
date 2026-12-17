// Oyun mantığı: değerlendirici reytingi, seri, eminlik, rozet, tuzak kartı ve kule durumu.
// Saf fonksiyonlar; arayüz ve depolama bilmez. Ön/son test buraya hiç girmez.
// Reyting yalnızca gösterilir: görev sırasını ya da içeriğini hiçbir yerde etkilemez.

export const RATING = { start: 60, min: 30, max: 99, right: 2, wrong: -2, neutral: 1 };
// Küçük adımlar: 99'a ancak uzun ve emin bir seriyle varılır (hedef aralıklar testlerde)
export const STREAK_MULTIPLIERS = [1, 1.2, 1.4, 1.6, 1.8, 2]; // art arda 1, 2, 3, 4, 5, 6+ doğru
export const MISS_MULTIPLIERS = [1, 1.5, 2]; // art arda 1, 2, 3+ yanlış

// Eminlik hem artışta hem düşüşte geçerlidir: çok emin olup yanılmak daha çok düşürür
export const CONFIDENCE = {
  1: { label: 'Tahmin', multiplier: 1 },
  2: { label: 'Eminim', multiplier: 1.25 },
  3: { label: 'Çok eminim', multiplier: 1.5 },
};
const TITLES = [[90, 'Baş değerlendirici', 'lead'], [75, 'Kıdemli değerlendirici', 'senior'], [60, 'Değerlendirici', 'assessor'], [-Infinity, 'Stajyer', 'trainee']];

// Serbest gerekçe görevleri reytinge girmez
export const isGraded = (task) => task.interaction.type !== 'rationale';

const tidy = (n) => Math.round(n * 1000) / 1000; // 2 × 1,2 × 1,25 tam 3 etsin
const nth = (list, n) => list[Math.min(Math.max(n, 1), list.length) - 1];
export const streakMultiplier = (n) => nth(STREAK_MULTIPLIERS, n);
export const missMultiplier = (n) => nth(MISS_MULTIPLIERS, n);

// Kararın reyting karşılığı: 'right', 'wrong', 'neutral' ya da (puansız görevde) null.
// Kısmi doğruluk yalnızca sürükle-bırakta sayılır: yarıdan azı yanlış, arası nötr.
export function outcomeOf(task, result) {
  if (!isGraded(task)) return null;
  if (result.correct === true) return 'right';
  return task.interaction.type === 'sort' && (result.ratio ?? 0) >= 0.5 ? 'neutral' : 'wrong';
}

// Tek kararın etkisi. state: { value, streak, misses } → aynı alanlar + hesap dökümü
export function rateStep(state, outcome, confidence) {
  const sure = (CONFIDENCE[confidence] ?? CONFIDENCE[1]).multiplier;
  let { streak, misses } = state, raw = RATING.neutral, multiplier = 1;
  if (outcome === 'right') { streak += 1; misses = 0; multiplier = streakMultiplier(streak); raw = RATING.right * multiplier * sure; }
  if (outcome === 'wrong') { misses += 1; streak = 0; multiplier = missMultiplier(misses); raw = RATING.wrong * multiplier * sure; }
  raw = tidy(raw);
  const value = tidy(Math.min(Math.max(state.value + raw, RATING.min), RATING.max));
  return { outcome, before: state.value, raw, change: tidy(value - state.value), value, streak, misses, multiplier, confidence: sure };
}

// Tüm çalışmanın reytingi; görevler içerik sırasıyla işlenir
export function ratingRun(tasks, results) {
  const perTask = {}, history = [];
  let state = { value: RATING.start, streak: 0, misses: 0 }, bestStreak = 0;
  for (const t of tasks) {
    const r = results[t.id];
    const outcome = r ? outcomeOf(t, r) : null;
    if (!outcome) continue; // bitmemiş ya da puansız görev serileri ne uzatır ne bozar
    state = rateStep(state, outcome, r.confidence);
    bestStreak = Math.max(bestStreak, state.streak);
    perTask[t.id] = state;
    history.push({ task: t.id, outcome, change: state.change, value: state.value, streak: state.streak, misses: state.misses });
  }
  return { value: state.value, streak: state.streak, misses: state.misses, bestStreak, perTask, history };
}

// Kartta tam sayı görünür; unvan da görünen sayıya bakar, ikisi hiç çelişmez
export const shownRating = (value) => Math.round(value);
export function titleOf(value) {
  const [, name, tier] = TITLES.find(([min]) => shownRating(value) >= min);
  return { name, tier };
}

// Verilen cevabın tetiklediği yanılgıların kimlikleri
const norm = (x) => JSON.stringify([...(Array.isArray(x) ? x : [x])].sort());
export const triggeredIds = (task, answer) =>
  (task.misconceptions ?? []).filter((m) => norm(m.whenAnswer) === norm(answer)).map((m) => m.id);

// Tuzak kartları: 'fallen' (düştü), 'avoided' (düşmedi), 'pending' (görevi henüz bitmedi)
export function trapStates(tasks, results) {
  const out = {};
  for (const t of tasks) for (const { id } of t.misconceptions ?? []) {
    const r = results[t.id];
    const now = !r ? 'pending' : triggeredIds(t, r.answer).includes(id) ? 'fallen' : 'avoided';
    const rank = { fallen: 2, pending: 1, avoided: 0 };
    if (!(id in out) || rank[now] > rank[out[id]]) out[id] = now;
  }
  return out;
}

// Kazanılan rozet bir daha kaybedilmez: sonradan bozulabilecek koşullar ancak bütün görevler bitince bakılır
export function badges({ tasks, results, opened, evidenceIds }) {
  const graded = tasks.filter(isGraded);
  const done = graded.filter((t) => results[t.id]);
  const right = done.filter((t) => results[t.id].correct === true);
  const sure = done.filter((t) => results[t.id].confidence === 3);
  const traps = Object.values(trapStates(tasks, results));
  const finished = tasks.length > 0 && tasks.every((t) => results[t.id]);
  return [
    { id: 'closed', name: 'Dosya kapandı', how: 'Bütün görevleri tamamla', earned: finished },
    { id: 'reader', name: 'Dosya kurdu', how: 'Bütün kanıtları aç', earned: evidenceIds.length > 0 && evidenceIds.every((id) => opened.includes(id)) },
    { id: 'streak', name: 'Seri mühür', how: 'Art arda 3 görevde uzmanla aynı kararı ver', earned: ratingRun(tasks, results).bestStreak >= 3 },
    { id: 'traps', name: 'Tuzak avcısı', how: 'Hiçbir tuzağa düşme', earned: traps.length > 0 && traps.every((s) => s === 'avoided') },
    { id: 'calibrated', name: 'Kendini bilen', how: 'En az 3 kez "Çok eminim" de ve hepsinde haklı çık', earned: finished && sure.length >= 3 && sure.every((t) => results[t.id].correct === true) },
    { id: 'expert', name: 'Uzman gözü', how: 'Görevlerin en az %80\'inde uzmanla aynı kararı ver', earned: finished && right.length / graded.length >= 0.8 },
  ];
}

// Kule: her süreç alanı bir kat, o alana referans veren her görev bir pencere.
// Uzman cevabı yalnızca tamamlanan görevlerde döner; tamamlanmamış görevde alan hiç bulunmaz.
export function towerFloors(tasks, results) {
  const floors = new Map();
  for (const t of tasks) {
    const areas = new Set(t.refs.filter((r) => r.processArea).map((r) => r.processArea));
    for (const a of areas) {
      if (!floors.has(a)) floors.set(a, []);
      floors.get(a).push(results[t.id] ? { task: t.id, done: true, answer: t.expert.answer } : { task: t.id, done: false });
    }
  }
  return [...floors].sort(([a], [b]) => b.localeCompare(a, 'tr', { numeric: true }))
    .map(([area, windows]) => ({ area, windows, complete: windows.every((w) => w.done) }));
}

// Ulaşılan seviye: yalnızca seviye kararı görevi bitince bilinir, öncesinde null
export function revealedLevel(tasks, results) {
  const t = tasks.find((x) => x.stage === 'pa-ml-rating');
  if (!t || !results[t.id]) return null;
  const label = t.interaction.options?.find((o) => o.id === t.expert.answer)?.label ?? '';
  const n = label.match(/\d/);
  return n ? Number(n[0]) : null;
}

// Penceredeki ışık: zamana değil, kaçıncı görevde olunduğuna bağlıdır
export function daylight(step, total) {
  const t = total > 1 ? Math.min(Math.max(step / (total - 1), 0), 1) : 1;
  return { t, phase: t >= 1 ? 'evening' : t < 1 / 3 ? 'morning' : 'noon' };
}

// Çalışma süresi: sayfa açıkken geçen zaman birikir. Uzun boşluk (uyuyan bilgisayar, kapalı sekme) sayılmaz.
export const IDLE_GAP = 5 * 60000;
export const addTime = (spent, last, now) => (now > last && now - last < IDLE_GAP ? spent + (now - last) : spent);
const two = (n) => String(n).padStart(2, '0');
// Saat ve üst çubuk: "0:42", "12:05", "1:02:05"
export function clockText(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
// Cümle içinde: "41 dakika 12 saniye"
export function timeWords(ms) {
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60);
  return [m ? `${m} dakika` : '', s % 60 || !m ? `${s % 60} saniye` : ''].filter(Boolean).join(' ');
}

// Dosyanın üstündeki konu: referanslardan çıkar. Tek süreç alanı yoksa görevin aşaması yazılır
const AREA = { 3.1: 'TO', 3.2: 'TTP', 3.3: 'TPI', 3.4: 'NFT', 3.5: 'Peer Reviews' };
const STAGE_TOPIC = { planning: 'Planlama', evidence: 'Kanıt inceleme', 'practice-rating': 'Pratik derecesi', 'goal-rating': 'Hedef derecesi', 'pa-ml-rating': 'Seviye kararı', improvement: 'İyileştirme' };
export function topicOf(task) {
  const refs = task.refs.filter((r) => r.processArea);
  const only = (key) => { const set = [...new Set(refs.map((r) => r[key]).filter(Boolean))]; return set.length === 1 ? set[0] : ''; };
  const areas = [...new Set(refs.map((r) => AREA[r.processArea.split(' ')[0]] ?? r.processArea))];
  if (!areas.length) return STAGE_TOPIC[task.stage] ?? '';
  return areas.length > 1 ? areas.join(' ve ') : [areas[0], only('practice') || only('goal')].filter(Boolean).join(' ');
}
