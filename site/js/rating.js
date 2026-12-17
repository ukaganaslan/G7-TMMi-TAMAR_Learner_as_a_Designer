// TAMAR R1.3 derecelendirme kuralları (§3.4.2–3.4.3, Ek 1–2)
const ORDER = { N: 0, P: 1, L: 2, F: 3 };
const lowest = (list) => list.reduce((a, b) => (ORDER[b] < ORDER[a] ? b : a));

// Süreç alanı = hedeflerin en düşüğü; herhangi bir hedef NR ise NR (§3.4.3.4)
export function rateProcessArea(goalRatings) {
  const r = Object.values(goalRatings);
  if (r.includes('NR')) return 'NR';
  return lowest(r);
}

// Olgunluk seviyesi = süreç alanlarının en düşüğü; NA hariç, NR varsa NR (§3.4.3.5)
export function rateMaturityLevel(paRatings) {
  const r = Object.values(paRatings);
  if (r.includes('NR')) return 'NR';
  const applicable = r.filter((x) => x !== 'NA');
  if (applicable.length === 0) return 'NR';
  return lowest(applicable);
}

// Seviye, kapsamdaki tüm süreç alanları L veya F ise ulaşılmış sayılır (§3.4.3.5)
export const isAchieved = (rating) => rating === 'L' || rating === 'F';

// Üst seviye alt seviyeden yüksek olamaz (Ek 2 Örnek 4–5)
export function capByLowerLevel(lower, upper) {
  if (lower === 'NR' || upper === 'NR') return 'NR';
  return ORDER[upper] > ORDER[lower] ? lower : upper;
}

// Ulaşılan olgunluk seviyesi: {2: {...PA dereceleri}, 3: {...}}
export function achievedLevel(levels) {
  let achieved = 1;
  let prev = null;
  for (const lvl of Object.keys(levels).map(Number).sort()) {
    let r = rateMaturityLevel(levels[lvl]);
    if (prev !== null) r = capByLowerLevel(prev, r);
    if (!isAchieved(r)) break;
    achieved = lvl;
    prev = r;
  }
  return achieved;
}

// Hedef, en düşük pratikten yüksek verilirse gerekçe zorunlu (§3.4.2.3–3.4.2.5)
export function goalNeedsRationale(goalRating, practiceRatings) {
  const r = Object.values(practiceRatings).filter((x) => x in ORDER);
  if (!r.length || !(goalRating in ORDER)) return false;
  return ORDER[goalRating] > ORDER[lowest(r)];
}

// Ek 1 örneklem formülü; olağan yuvarlama (5.5 → 6)
export function sampleSize({ domains, methods, sizes, projects }) {
  const raw = domains + methods + sizes + Math.log10(projects);
  return Math.max(2, Math.floor(raw + 0.5));
}
