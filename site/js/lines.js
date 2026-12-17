// Uzmanın söylediği kısa cümleler; metinler buradan düzenlenebilir.
// Listede birden çok cümle varsa görev sırasına göre dönüşümlü kullanılır; herkes aynı görevde aynı cümleyi duyar.
export const LINES = {
  right: ['Güzel tespit.', 'Ben de aynı yerde mühürledim.'],
  wrong: ['Bir daha bakalım.', 'Burada kanıt başka bir şey söylüyor.'],
  neutral: ['Büyük kısmı doğru, bir yerde ayrıştık.'],
  free: ['Gerekçeni benimkiyle karşılaştıralım.'], // puansız (serbest gerekçe) görev
  // Mührünü basarken. {cevap} yerine kısa uzman cevabı gelir
  answer: 'Benim kararım: {cevap}.',
  answerOnPaper: 'Benim cevabım kâğıtta, seninkinin yanında.', // uzun cevaplar (yerleştirme, sıralama)
  trap: 'Burada bir tuzak var:',
};
export const lineFor = (outcome, index) => { const list = LINES[outcome ?? 'free']; return list[index % list.length]; };
