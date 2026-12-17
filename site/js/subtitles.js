// Altyazı: metni iki satırlık parçalara bölme ve okuma süresi

const SENTENCE = /(?<=[.!?][”"’)]?)\s+(?=[A-ZÇĞİÖŞÜ0-9“"§]|i\d)/;
// Parantezli kaynaklar bölünmez
const tokens = (s) => s.match(/(?:\([^)]*\)|\S)+/g) ?? [];

// Metni sığan parçalara böler: önce cümle, sığmazsa virgül/noktalı virgül, o da yoksa sözcük sınırı.
// fits(parça): iki satıra sığıyor mu? Parçalar birleşince özgün metni aynen verir.
export function splitSubtitles(text, fits) {
  const out = [];
  for (const sentence of String(text).replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().split(SENTENCE)) {
    let rest = tokens(sentence);
    while (rest.length) {
      let n = rest.length;
      while (n > 1 && !fits(rest.slice(0, n).join(' '))) n--;
      if (n < rest.length) {
        let cut = n;
        while (cut > n / 2 && !/[;,:]$/.test(rest[cut - 1])) cut--;
        if (cut > n / 2) n = cut;
        else if (rest.length - n < 3 && n > 4) n -= 2; // son parçada tek sözcük kalmasın
      }
      out.push(rest.slice(0, n).join(' '));
      rest = rest.slice(n);
    }
  }
  return out;
}

export const SPEEDS = [1, 1.25, 1.5];
// Parçanın ekranda kalma süresi: rahat bir okuma hızı
export const readingTime = (text, speed = 1) => (1400 + text.length * 60) / speed;
