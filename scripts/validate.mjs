// İçerik doğrulayıcı: node scripts/validate.mjs [--strict]
// --strict: uyarılar da hata sayılır.
// JSON şemasını, minimum şartları (MR2–MR8), çapraz referansları ve sürüm tuzağını kontrol eder.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, '..', 'content');
const load = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const strict = process.argv.includes('--strict');
const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);

const outcomes = load('outcomes.json');
const evidence = load('evidence.json');
const tasks = load('tasks.json');
const mcs = load('misconceptions.json');
const tests = load('tests.json');
const mapping = load('mapping.json');
const caseFile = load('case.json');

// Şema denetimi: content.schema.json'dan $ref, enum, pattern, required ve minItems uygulanır.
const schema = load('schema/content.schema.json');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const checkSchema = (s, v, path) => {
  if (s.$ref) return checkSchema(schema.$defs[s.$ref.replace('#/$defs/', '')], v, path);
  if (s.enum && !s.enum.includes(v)) err(`Şema: ${path} = ${JSON.stringify(v)} geçersiz; izin verilenler: ${s.enum.join(', ')}.`);
  if (s.pattern && !(typeof v === 'string' && new RegExp(s.pattern).test(v))) err(`Şema: ${path} = ${JSON.stringify(v)} biçime uymuyor: ${s.pattern}`);
  if (s.properties || s.required) {
    if (!isObj(v)) return err(`Şema: ${path} bir nesne olmalı.`);
    for (const k of s.required ?? []) if (!Object.hasOwn(v, k)) err(`Şema: ${path} içinde zorunlu "${k}" alanı yok.`);
    for (const [k, sub] of Object.entries(s.properties ?? {})) if (Object.hasOwn(v, k)) checkSchema(sub, v[k], `${path}.${k}`);
  }
  if (s.items || s.minItems) {
    if (!Array.isArray(v)) return err(`Şema: ${path} bir liste olmalı.`);
    if (v.length < (s.minItems ?? 0)) err(`Şema: ${path} en az ${s.minItems} öğe içermeli (şu an ${v.length}).`);
    if (s.items) v.forEach((x, i) => checkSchema(s.items, x, `${path}[${x?.id ?? i}]`));
  }
};
const files = { 'outcomes.json': outcomes, 'case.json': caseFile, 'evidence.json': evidence, 'tasks.json': tasks,
  'misconceptions.json': mcs, 'tests.json': tests, 'mapping.json': mapping };
for (const [f, s] of Object.entries(schema.files)) checkSchema(s, files[f], f);
// Yapı bozuksa aşağıdaki kontroller çökebilir; o durumda önce şema hatalarını göster.
const schemaErrors = errors.length;
process.on('uncaughtException', (e) => {
  errors.forEach((m) => console.log('❌ ' + m));
  console.log(schemaErrors ? '\nİçerik yapısı bozuk, kalan kontroller yapılamadı. Önce şema hatalarını düzeltin.' : `\nBeklenmeyen hata: ${e.stack}`);
  process.exit(1);
});

const ids = (a) => new Set(a.map((x) => x.id));
const LO = ids(outcomes), EV = ids(evidence), TK = ids(tasks), MC = ids(mcs);

// Sürüm tuzağı ve doldurulmamış yer tutucu taraması
const all = JSON.stringify({ outcomes, evidence, tasks, mcs, tests, mapping, caseFile });
if (/\b(SG|SP|GG|GP)\s?\d/.test(all)) err('Eski TMMi adlandırması (SG/SP/GG/GP) bulundu — v2.0 G1/P1.1 kullanın.');
if (/Test Lifecycle and Integration/i.test(all)) err('"Test Lifecycle and Integration" → v2.0 adı "Test Process and Integration".');
if (/rota[sş]a/i.test(JSON.stringify(caseFile))) err('Vaka Rotaşa olamaz (MR5).');
const todos = (all.match(/TODO/g) || []).length;
if (todos) warn(`${todos} adet TODO yer tutucusu dolmamış.`);

// Öteki yer tutucular (sayılar ve tek harfli şıklar)
const zeroSampling = Object.entries(caseFile.assessment?.sampling ?? {}).filter(([, v]) => v === 0).map(([k]) => k);
if (zeroSampling.length) warn(`case.json: örneklem değeri 0: ${zeroSampling.join(', ')}.`);
for (const t of tasks) {
  if (t.interaction?.type === 'calc' && t.expert?.answer === 0) warn(`${t.id}: calc görevinin uzman cevabı 0.`);
  if (t.interaction?.type === 'rank') {
    if (t.interaction.budget === 0) warn(`${t.id}: rank görevinin bütçesi (budget) 0.`);
    const free = (t.interaction.options ?? []).filter((o) => o.cost === 0).map((o) => o.id);
    if (free.length) warn(`${t.id}: maliyeti (cost) 0 olan seçenekler: ${free.join(', ')}.`);
  }
}
for (const k of ['pre', 'post']) {
  const q = tests[k] ?? [];
  const letters = q.filter((x) => x.options?.some((o) => /^[A-D]$/i.test(String(o).trim()))).map((x) => x.id);
  if (letters.length) warn(`tests.${k}: şıkları tek harf olan sorular: ${letters.join(', ')}.`);
  if (q.length > 1 && new Set(q.map((x) => x.answer)).size === 1) warn(`tests.${k}: bütün soruların cevabı aynı (${q[0].answer}).`);
}

// MR3
if (outcomes.length < 3 || outcomes.length > 5) err(`MR3: 3–5 öğrenme çıktısı olmalı (şu an ${outcomes.length}).`);
const higher = outcomes.filter((o) => ['apply', 'analyze', 'evaluate'].includes(o.bloom)).length;
if (higher < 2) err(`MR3: en az 2 çıktı apply/analyze/evaluate olmalı (şu an ${higher}).`);

// MR5, MR6
if (evidence.length < 6) err(`MR5: en az 6 kanıt (şu an ${evidence.length}).`);
if (tasks.length < 6) err(`MR6: en az 6 görev (şu an ${tasks.length}).`);

// Referans kontrolü
const checkRef = (r, where) => {
  if (!r || !Number.isInteger(r.page)) err(`MR4: ${where} sayfa numarası eksik.`);
  if (r?.source === 'TMMi-v2.0' && !r.processArea) err(`MR4: ${where} süreç alanı eksik.`);
};

// Görevler
const goalsByUnit = { K4: new Set(), K5: new Set(), K6: new Set() };
const owners = {};
let minutes = 0;
for (const t of tasks) {
  if (!t.refs?.length) err(`MR4: ${t.id} referans yok.`);
  t.refs?.forEach((r, i) => checkRef(r, `${t.id}.refs[${i}]`));
  if (!t.expert?.rationale || t.expert.rationale.length < 20) err(`MR7: ${t.id} 'neden' açıklaması eksik/kısa.`);
  if (t.expert?.answer === undefined || t.expert?.answer === null) err(`${t.id}: uzman cevabı yok.`);
  t.outcomes?.forEach((o) => LO.has(o) || err(`${t.id}: bilinmeyen çıktı ${o}.`));
  t.evidence?.forEach((e) => EV.has(e) || err(`${t.id}: bilinmeyen kanıt ${e}.`));
  t.misconceptions?.forEach((m) => MC.has(m.id) || err(`${t.id}: bilinmeyen yanılgı ${m.id}.`));
  t.refs?.forEach((r) => goalsByUnit[t.unit]?.add(r.goal ? `${r.processArea} ${r.goal}` : `${r.source} ${r.section}`));
  owners[t.owner] = (owners[t.owner] || 0) + 1;
  minutes += t.minutes || 0;
}
for (const [u, g] of Object.entries(goalsByUnit))
  if (g.size < 2) err(`MR4: ${u} biriminde görevle işlenen en az 2 hedef olmalı (şu an ${g.size}).`);
for (const m of ['uye1', 'uye2', 'uye3'])
  if ((owners[m] || 0) < 2) err(`Katkı: ${m} en az 2 görevin sahibi olmalı (şu an ${owners[m] || 0}).`);
const total = minutes + 10; // + ön/son test ve giriş için yaklaşık pay
if (total < 30 || total > 45) warn(`MR2: tahmini toplam süre ~${total} dk (hedef 30–45).`);

// MR7 yanılgılar
if (mcs.length < 3) err(`MR7: en az 3 yanılgı (şu an ${mcs.length}).`);
for (const m of mcs) {
  m.refs?.forEach((r, i) => checkRef(r, `${m.id}.refs[${i}]`));
  m.tasks?.forEach((t) => TK.has(t) || err(`${m.id}: bilinmeyen görev ${t}.`));
  if (!tasks.some((t) => t.misconceptions?.some((x) => x.id === m.id))) warn(`${m.id} hiçbir görevde tetiklenmiyor.`);
}

// MR8 testler
for (const k of ['pre', 'post']) {
  const q = tests[k] || [];
  if (q.length < 8) err(`MR8: ${k} testinde en az 8 soru (şu an ${q.length}).`);
  q.forEach((x) => { if (!LO.has(x.outcome)) err(`MR8: ${k}.${x.id} bilinmeyen çıktı.`); if (!x.answer) err(`MR8: ${k}.${x.id} cevap anahtarı yok.`); });
}

// Hizalama: her çıktının görevi ve test sorusu olmalı
for (const o of outcomes) {
  if (!tasks.some((t) => t.outcomes.includes(o.id))) err(`Hizalama: ${o.id} için görev yok.`);
  if (!tests.post.some((q) => q.outcome === o.id)) err(`Hizalama: ${o.id} için son test sorusu yok.`);
}
mapping.forEach((m, i) => { checkRef(m.ref, `mapping[${i}]`); m.tasks.forEach((t) => TK.has(t) || err(`mapping[${i}]: bilinmeyen görev ${t}.`)); });

// Cevap tutarlılığı: cevaplar ekranda gerçekten seçilebilen değerler olmalı
for (const k of ['pre', 'post'])
  for (const q of tests[k] ?? [])
    if (q.answer && !q.options?.includes(q.answer)) err(`tests.${k}.${q.id}: cevap (${JSON.stringify(q.answer)}) şıklarda birebir yok.`);
for (const t of tasks) {
  const ans = t.expert?.answer, type = t.interaction?.type;
  if (ans === undefined || ans === null) continue; // yukarıda hata verildi
  if (type === 'choice' || type === 'rank') {
    const opts = ids(t.interaction.options ?? []);
    for (const id of [ans].flat()) if (!opts.has(id)) err(`${t.id}: uzman cevabındaki ${JSON.stringify(id)} seçeneklerde (options) yok.`);
  }
  if (type === 'sort') {
    const targets = ids(t.interaction.targets ?? []);
    for (const [ev, target] of Object.entries(ans)) {
      if (!t.evidence?.includes(ev)) err(`${t.id}: uzman cevabındaki ${ev} görevin kanıt listesinde (evidence) yok.`);
      if (!targets.has(target)) err(`${t.id}: ${ev} için ${JSON.stringify(target)} hedefi kutularda (targets) yok.`);
    }
  }
}

// Mapping eksikleri (uyarı): yalnızca TMMi satırları; TAMAR'da pratik ve kanıt aranmaz
const tmmiRows = mapping.filter((m) => m.ref?.source === 'TMMi-v2.0');
const rowName = (m) => [m.ref.processArea, m.ref.goal].filter(Boolean).join(' ');
const listRows = (rows) => rows.map(rowName).join('; ');
const noPractice = tmmiRows.filter((m) => !m.ref.practice);
if (noPractice.length) warn(`mapping.json: pratik (practice) boş: ${listRows(noPractice)}.`);
const noEvidence = tmmiRows.filter((m) => !m.evidence?.length);
if (noEvidence.length) warn(`mapping.json: kanıt listesi (evidence) boş: ${listRows(noEvidence)}.`);
const goalKey = (r) => `${r.source}|${r.processArea}|${r.goal}`;
const taskGoals = new Set(tasks.flatMap((t) => (t.refs ?? []).map(goalKey)));
// inDepth: false satırlar bilinçli olarak görevsizdir (arka plan kanıtı), atlanır
const unusedGoals = tmmiRows.filter((m) => m.inDepth !== false && m.ref.goal && !taskGoals.has(goalKey(m.ref)));
if (unusedGoals.length) warn(`mapping.json: hiçbir görevin refs alanında geçmeyen hedef: ${listRows(unusedGoals)}.`);

// Rapor
if (strict) errors.push(...warnings.splice(0));
console.log(`Görev: ${tasks.length} · Kanıt: ${evidence.length} · Yanılgı: ${mcs.length} · Ön/son test: ${tests.pre.length}/${tests.post.length}`);
console.log(`Görev sahipleri: ${JSON.stringify(owners)} · Tahmini süre: ~${total} dk`);
warnings.forEach((w) => console.log('⚠️  ' + w));
errors.forEach((e) => console.log('❌ ' + e));
console.log(errors.length ? `\n${errors.length} hata.` : '\n✅ Yapısal kontroller geçti.');
process.exit(errors.length ? 1 : 0);
