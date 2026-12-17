// Piksel sanat motoru ve bütün çizimler. Harici görsel yok: her şey <rect> bloklarına çevrilir.
// Tek ızgara: 1 çizim pikseli = var(--px). Hiçbir çizim ızgara dışı ölçekle büyütülmez.

// Sınırlı palet
export const PAL = {
  k: '#251A4D', // mürekkep: dış çizgi
  W: '#FFFFFF', e: '#ECE8FA', g: '#CBC5E0', G: '#8D82B8', // beyazdan griye
  p: '#7562AE', P: '#4A2DB0', D: '#35207F', // mor
  y: '#FFE889', Y: '#E3B23C', // sarı
  r: '#FBD3DE', R: '#D9527A', x: '#A63A1E', // pembe, kırmızı
  t: '#9FD8CF', T: '#2F8F83', E: '#0B6259', // yeşil
  b: '#DCE8FA', B: '#3F73C8', // mavi
  n: '#E7CDBA', N: '#B98566', o: '#8C5A3C', O: '#5E3A26', // ahşap
  s: '#E0A57E', S: '#B97F5B', q: '#A8704A', Q: '#83532F', // ten
};
const style = (c) => (PAL[c] ? `fill="${PAL[c]}"` : c.startsWith('--') ? `style="fill:var(${c})"` : `fill="${c}"`);

// 5×7 harfler: yalnızca mühür baskısı için (yazı metinleri normal yazı tipindedir)
const GLYPHS = {
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00110 01000 10000 11111',
  3: '11110 00001 00001 01110 00001 00001 11110', 4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000', G: '01110 10001 10000 10111 10001 10001 01110', H: '10001 10001 10001 11111 10001 10001 10001',
  L: '10000 10000 10000 10000 10000 10000 11111', N: '10001 11001 11001 10101 10011 10011 10001', P: '11110 10001 10001 11110 10000 10000 10000', R: '11110 10001 10001 11110 10100 10010 10001',
  '/': '00001 00010 00010 00100 01000 01000 10000', '?': '01110 10001 00001 00110 00100 00000 00100', ',': '00000 00000 00000 00000 00110 00110 01100', '-': '00000 00000 00000 11111 00000 00000 00000', '.': '00000 00000 00000 00000 00000 01100 01100',
};

export class Px {
  constructor(w, h) { this.w = w; this.h = h; this.d = Array(w * h).fill(null); }
  at(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.d[y * this.w + x]; }
  set(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
  rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c); return this; }
  dots(c, ...points) { points.forEach(([x, y]) => this.set(x, y, c)); return this; }
  // Merkez piksel kenarına göredir: 16 genişlikte tam orta 8'dir. inner verilirse halka çizer
  disc(cx, cy, r, c, inner = -1) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const q = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
      if (q <= r * r && (inner < 0 || q > inner * inner)) this.set(x, y, c);
    }
    return this;
  }
  line(x0, y0, x1, y1, c, thick = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), thick, thick, c);
    return this;
  }
  map(rows, x = 0, y = 0, recolor) { rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') this.set(x + i, y + j, recolor ?? c); })); return this; }
  text(text, x, y, scale, c) {
    [...text].forEach((ch, n) => (GLYPHS[ch] ?? GLYPHS['?']).split(' ').forEach((row, j) => [...row].forEach((bit, i) => {
      if (bit === '1') this.rect(x + (n * 6 + i) * scale, y + j * scale, scale, scale, c);
    })));
    return this;
  }
  // Dolu alanın çevresine bir piksellik dış çizgi
  outline(c = 'k') {
    const edge = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!this.at(x, y) && (this.at(x - 1, y) || this.at(x + 1, y) || this.at(x, y - 1) || this.at(x, y + 1))) edge.push([x, y]);
    return this.dots(c, ...edge);
  }
  // Aynı renkli komşu pikseller tek dikdörtgende birleşir
  rects() {
    const used = new Uint8Array(this.w * this.h), by = new Map();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.at(x, y);
      if (!c || used[y * this.w + x]) continue;
      const free = (i, j) => this.at(i, j) === c && !used[j * this.w + i];
      let w = 1, h = 1;
      while (free(x + w, y)) w++;
      const rowFree = (j) => { for (let i = x; i < x + w; i++) if (!free(i, j)) return false; return true; };
      while (rowFree(y + h)) h++;
      for (let j = y; j < y + h; j++) used.fill(1, j * this.w + x, j * this.w + x + w);
      if (!by.has(c)) by.set(c, []);
      by.get(c).push(`<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`);
    }
    return [...by].map(([c, list]) => `<g ${style(c)}>${list.join('')}</g>`).join('');
  }
  svg() { return frame(this.w, this.h, this.rects()); }
}
export const frame = (w, h, inner) => `<svg class="px" viewBox="0 0 ${w} ${h}" style="--w:${w};--h:${h}" shape-rendering="crispEdges" focusable="false" aria-hidden="true">${inner}</svg>`;
const px = (w, h) => new Px(w, h);

// ---------- 16×16 kanıt nesneleri ----------
const ICON = {
  document: (c) => c.rect(2, 1, 12, 14, 'P').rect(2, 1, 3, 14, 'D').rect(7, 4, 5, 4, 'W').rect(8, 5, 3, 1, 'k').dots('y', [3, 4], [3, 8], [3, 12]).rect(5, 13, 9, 2, 'p'),
  interview: (c) => c.rect(1, 3, 8, 12, 'W').rect(1, 3, 8, 2, 'R').rect(2, 7, 6, 1, 'G').rect(2, 9, 6, 1, 'G').rect(2, 11, 4, 1, 'G').dots('k', [2, 2], [4, 2], [6, 2]).rect(10, 5, 5, 10, 'D').rect(11, 6, 3, 2, 't').rect(11, 10, 3, 3, 'r').set(12, 11, 'x'),
  email: (c) => c.rect(1, 3, 14, 11, 'B').line(1, 3, 7, 9, 'b').line(14, 3, 8, 9, 'b').line(1, 4, 6, 9, 'b').line(14, 4, 9, 9, 'b').rect(2, 3, 12, 1, 'b').rect(7, 8, 2, 3, 'x'),
  chat: (c) => c.rect(3, 1, 10, 14, 'D').rect(4, 3, 8, 9, 'W').rect(5, 4, 5, 2, 'T').rect(7, 7, 4, 2, 'Y').rect(5, 10, 4, 1, 'T').rect(7, 13, 2, 1, 'g'),
  metric: (c) => c.rect(2, 1, 12, 14, 'W').rect(4, 9, 2, 4, 'P').rect(7, 6, 2, 7, 'R').rect(10, 3, 2, 10, 'Y').rect(3, 13, 10, 1, 'G'),
  record: (c) => c.rect(3, 2, 10, 7, 'W').rect(4, 4, 8, 1, 'x').rect(4, 6, 8, 1, 'g').rect(9, 1, 3, 1, 'Y').rect(1, 8, 14, 7, 'p').rect(1, 8, 14, 1, 'G').rect(5, 10, 6, 3, 'y'),
  survey: (c) => c.rect(3, 2, 10, 13, 'N').rect(4, 4, 8, 10, 'W').rect(6, 1, 4, 3, 'G').rect(5, 6, 2, 2, 'T').rect(5, 10, 2, 2, 'T').rect(8, 7, 3, 1, 'G').rect(8, 11, 3, 1, 'G'),
  case: (c) => c.rect(1, 2, 6, 3, 'R').rect(1, 4, 14, 11, 'R').rect(3, 5, 10, 4, 'W').rect(1, 8, 14, 7, 'r').rect(5, 10, 6, 3, 'W').rect(6, 11, 4, 1, 'k'),
};
const memo = new Map();
const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
export const iconSvg = (kind) => once(`icon-${kind}`, () => (ICON[kind] ?? ICON.document)(px(16, 16)).outline().svg());

// ---------- Mühür ----------
const BADGE = {
  closed: ['.......##', '......###', '.....###.', '##..###..', '#####....', '.###.....', '..#......'],
  reader: ['####.####', '####.####', '####.####', '####.####', '####.####', '.###.###.', '....#....'],
  streak: ['....###', '...###.', '..###..', '.######', '...###.', '..###..', '.##....', '#......'],
  traps: ['#########', '#########', '###...###', '###...###', '.#######.', '..#####..', '...###...', '....#....'],
  calibrated: ['....#....', '#########', '.#..#..#.', '.#..#..#.', '###.#.###', '....#....', '....#....', '..#####..'],
  expert: ['..#####..', '.#.....#.', '#..###..#', '#..###..#', '.#.....#.', '..#####..'],
};
const centered = (c, rows, color) => c.map(rows, Math.round((c.w - rows[0].length) / 2), Math.round((c.h - rows.length) / 2), color);
// 16×16 rozet: kazanılan dolu, kazanılmayan yalnızca kesik çerçeve
export const badgeSvg = (id, earned) => once(`badge-${id}-${earned}`, () => {
  const c = px(16, 16);
  if (!earned) { c.disc(8, 8, 8, 'O', 7); c.d.forEach((v, i) => { const a = Math.atan2(Math.floor(i / 16) - 7.5, (i % 16) - 7.5) / (Math.PI / 4); if (v && Math.abs(a - Math.round(a)) < .2) c.d[i] = null; }); return c.svg(); }
  return centered(c.disc(8, 8, 8, 'D').disc(8, 8, 7, 'P'), BADGE[id] ?? BADGE.closed, 'y').svg();
});
// 44×44 mühür baskısı. Eksik pikseller sabittir: aynı mühür hep aynı izi bırakır
const worn = (x, y) => (x * 73 + y * 151 + x * y * 7) % 23 === 0;
export function sealSvg({ text = '', icon }) {
  const c = px(44, 44).disc(22, 22, 22, '--tone', 19);
  // Üç karakterli mühürde iç halka yazıya yer açar
  if (text.length !== 3) {
    c.disc(22, 22, 17, '--tone', 16);
    for (let a = 0; a < 24; a++) c.set(Math.floor(22 + Math.cos((a * Math.PI) / 12) * 18), Math.floor(22 + Math.sin((a * Math.PI) / 12) * 18), '--tone');
  }
  if (icon) { const b = BADGE[icon] ?? BADGE.closed, w = b[0].length; b.forEach((row, j) => [...row].forEach((v, i) => v === '#' && c.rect(22 - w + i * 2, 22 - b.length + j * 2, 2, 2, '--tone'))); }
  else if (text) { const s = text.length === 1 ? 3 : text.length <= 3 ? 2 : 1; c.text(text, 22 - Math.round(((text.length * 6 - 1) * s) / 2), 22 - Math.floor((7 * s) / 2), s, '--tone'); }
  c.d.forEach((v, i) => { if (v && worn(i % 44, Math.floor(i / 44))) c.d[i] = null; });
  return c.svg();
}
// Sahnedeki kâğıda sığan 26×26 küçük mühür
export function smallSealSvg({ text = '', icon }) {
  const c = px(26, 26).disc(13, 13, 13, '--tone', 11);
  if (icon || !text) centered(c, BADGE[icon] ?? BADGE.closed, '--tone');
  else { const s = text.length === 1 ? 2 : 1; c.text(text, 13 - Math.round(((text.length * 6 - 1) * s) / 2), 13 - Math.floor((7 * s) / 2), s, '--tone'); }
  c.d.forEach((v, i) => { const x = i % 26, y = Math.floor(i / 26); if (v && (x - 12.5) ** 2 + (y - 12.5) ** 2 > 110 && worn(x, y)) c.d[i] = null; });
  return c.svg();
}
export const smallToolSvg = () => once('smalltool', () => px(26, 30).disc(13, 7, 6, 'o').disc(11, 5, 2, 'N').rect(10, 11, 6, 8, 'o').rect(11, 11, 1, 8, 'N').rect(8, 18, 10, 2, 'O').rect(3, 20, 20, 5, 'O').rect(3, 20, 20, 1, 'o').rect(2, 25, 22, 4, 'D').rect(2, 25, 22, 1, 'P').outline().svg());
// Derece düğmesinin 27×27 halkası: doluluk N'den F'ye artar
export const ratingSvg = (r) => once(`rate-${r}`, () => {
  const c = px(27, 27).disc(13.5, 13.5, 13.5, '--ring').disc(13.5, 13.5, 11.8, '--face');
  const level = { P: 8, L: 16, F: 27 }[r] ?? 0;
  for (let y = 27 - level - (level && level < 27 ? 2 : 0); y < 27; y++) for (let x = 0; x < 27; x++) if (c.at(x, y) === '--face') c.set(x, y, '--fill');
  if (r === 'NA' || r === 'NR') c.d.forEach((v, i) => { if (v === '--ring' && ((i % 27) + Math.floor(i / 27)) % 6 > 3) c.d[i] = null; });
  return c.svg();
});
export const tickSvg = () => once('tick', () => centered(px(13, 11), BADGE.closed, 'E').svg());
export const penSvg = () => once('pen', () => px(12, 12).line(8, 0, 2, 6, 'Y', 3).line(9, 1, 7, 3, 'k', 2).rect(1, 8, 2, 2, 'k').rect(0, 11, 9, 1, 'y').svg());

// ---------- Arşiv görevlisi: özgün karakter, yeşil siperlik, hardal gömlek, yelek ----------
const BODY = [
  '....OOOOOO......', '...OOOOOOOO.....', '...OOOOOOOOO....', '...TTTTTTTTTT...', '...OOOssssTTTT..', '...OOskkskks....', '...OSskWskWss...', '...OOskkskks....',
  '....Osssssss....', '.....ssSSss.....', '......sss.......', '....YYWWWYY.....', '...YYTTWTTYY....', '...YYTTTTTYY....', '...YYTTyTTYYY...', '...YYTTTTTYYYYss',
  '....YTTyTTT.YYss', '.....TTTTTT.....', '.....TTyTTT.....', '.....DDDDDD.....'];
const LEGS = [
  ['.....DDDDDD.....', '....DDD.DDD.....', '....DD...DDD....', '...DDD....DD....', '...DD.....DD....', '..OOO.....OOO...'],
  ['.....DDDDDD.....', '.....DDDDD......', '.....DDDD.......', '......DDD.......', '......DDD.......', '......OOOO......']];
export const courierSvg = () => once('courier', () => {
  const leg = (i) => px(24, 28).map(BODY, 1, 1).map(LEGS[i], 1, 21).outline().rects();
  const folder = px(24, 28).rect(14, 12, 9, 2, 'R').rect(14, 13, 9, 7, 'r').rect(16, 15, 5, 3, 'W').outline().rects();
  return frame(24, 28, `<g class="step-a">${leg(0)}</g><g class="step-b">${leg(1)}</g><g class="carry">${folder}</g>`);
});

// ---------- Değerlendirici portresi (reyting kartı) ----------
export const faceSvg = () => once('face', () => px(16, 16).rect(5, 1, 7, 3, 'D').rect(4, 3, 9, 4, 'D').rect(5, 4, 7, 6, 's').rect(4, 4, 2, 4, 'D').dots('k', [7, 6], [10, 6]).rect(7, 8, 3, 1, 'S').rect(7, 10, 3, 1, 'S')
  .rect(2, 11, 13, 5, 'P').rect(7, 11, 3, 2, 'W').rect(8, 12, 1, 4, 'Y').outline().svg());
const learner = (c) => c.rect(10, 2, 16, 5, 'D').rect(8, 4, 20, 8, 'D').rect(10, 8, 16, 13, 's').rect(8, 8, 3, 8, 'D').rect(25, 8, 3, 8, 'D').rect(10, 7, 10, 2, 'D').rect(9, 13, 1, 4, 's').rect(26, 13, 1, 4, 's')
  .rect(13, 11, 4, 1, 'D').rect(20, 11, 4, 1, 'D').rect(14, 13, 2, 3, 'k').rect(21, 13, 2, 3, 'k').dots('W', [14, 13], [21, 13]).rect(18, 15, 1, 3, 'S').rect(16, 19, 5, 1, 'x').rect(10, 20, 16, 1, 'S')
  .rect(15, 21, 6, 3, 'S').rect(4, 24, 28, 8, 'P').rect(6, 22, 24, 3, 'P').rect(13, 22, 10, 3, 'W').rect(15, 25, 6, 3, 'W').rect(17, 24, 2, 8, 'Y').rect(16, 24, 4, 2, 'Y').rect(8, 27, 4, 3, 'y');
export const bigFaceSvg = () => once('bigface', () => learner(px(36, 32)).outline().svg());

// ---------- Uzman sahnesi ----------
// Öğrencinin karakteri: kartla aynı yüz, dosyayı uzatan kol ayrı katman
export const learnerSvg = () => once('learner', () => {
  const c = learner(px(36, 50));
  c.rect(2, 26, 32, 24, 'P').rect(13, 28, 10, 22, 'W').rect(16, 24, 4, 2, 'Y').rect(17, 26, 2, 16, 'Y').rect(11, 28, 3, 14, 'D').rect(22, 28, 3, 14, 'D').rect(7, 29, 4, 3, 'y').rect(2, 34, 1, 16, 'D');
  return c.outline().svg();
});
export const armSvg = () => once('arm', () => px(34, 16).rect(1, 5, 18, 7, 'P').rect(1, 10, 18, 2, 'D').rect(19, 5, 3, 7, 'W').rect(22, 5, 7, 6, 's').rect(27, 4, 3, 2, 's').rect(24, 10, 5, 1, 'S').outline().svg());

// Uzman: kır saçlı, yeşil ceketli, özgün bir karakter. Mimikler ayrı yüz kareleridir.
const FACES = {
  calm: (c) => eyes(c, 0).rect(16, 13, 5, 1, 'O').rect(26, 13, 5, 1, 'O').rect(21, 23, 5, 1, 'O'),
  // Düşünme: gözler aşağıda, kâğıtta; el çenede
  think: (c) => c.rect(16, 16, 5, 2, 'Q').rect(26, 16, 5, 2, 'Q').rect(17, 18, 3, 1, 'k').rect(27, 18, 3, 1, 'k').rect(16, 13, 5, 1, 'O').rect(26, 14, 5, 1, 'O').rect(21, 23, 4, 1, 'O'),
  // Gülümseme: kısık gözler, açık gülüş
  smile: (c) => [16, 26].reduce((d, x) => d.rect(x + 1, 15, 3, 1, 'k').dots('k', [x, 16], [x + 4, 16]), c).rect(16, 12, 5, 1, 'O').rect(26, 12, 5, 1, 'O').dots('O', [18, 21], [28, 21]).rect(18, 22, 11, 1, 'O').rect(19, 23, 9, 1, 'W').rect(20, 24, 7, 1, 'x').rect(14, 19, 3, 2, 'S').rect(30, 19, 3, 2, 'S'),
  // Kaş kaldırma: bir kaş yukarıda, dudak kenarı hafif kıvrık
  brow: (c) => eyes(c, 0).rect(15, 13, 6, 2, 'O').rect(25, 10, 5, 2, 'O').dots('O', [24, 12], [30, 12]).rect(20, 23, 6, 1, 'O').dots('O', [26, 22], [27, 22]),
  // Hmm: gözler yana kayar, ağız çarpık
  hmm: (c) => eyes(c, 1).rect(16, 12, 5, 1, 'O').rect(26, 13, 5, 1, 'O').rect(19, 24, 4, 1, 'O').rect(23, 23, 4, 1, 'O').rect(27, 22, 2, 1, 'O'),
  // Anlatma: açık ağız
  talk: (c) => eyes(c, 0).rect(16, 12, 5, 1, 'O').rect(26, 12, 5, 1, 'O').rect(20, 22, 7, 3, 'O').rect(21, 22, 5, 1, 'W'),
};
function eyes(c, shift) { for (const x of [16, 26]) c.rect(x, 15, 5, 4, 'W').rect(x + 1 + shift * 2, 15, 3, 4, 'k').set(x + 2 + shift * 2, 16, 'W'); return c; }
const expertHead = (face) => (FACES[face] ?? FACES.calm)(px(48, 34).rect(13, 2, 21, 8, 'g').rect(10, 5, 27, 14, 'g').rect(16, 1, 13, 2, 'g').rect(9, 10, 3, 10, 'G').rect(35, 10, 3, 10, 'G').rect(18, 3, 8, 1, 'W').rect(28, 5, 5, 1, 'W').rect(12, 6, 4, 1, 'W')
  .rect(13, 9, 21, 17, 'q').rect(15, 26, 17, 2, 'q').rect(18, 28, 11, 1, 'Q').rect(12, 15, 1, 5, 'q').rect(34, 15, 1, 5, 'q').rect(13, 8, 9, 3, 'g').rect(13, 11, 3, 1, 'g').rect(31, 8, 3, 4, 'g').rect(22, 18, 3, 3, 'Q')).outline();
export const expertSvg = (face) => once(`expert-${face}`, () => {
  const body = px(48, 50).rect(19, 27, 9, 6, 'Q').rect(8, 32, 31, 18, 'E').rect(11, 30, 25, 3, 'E').rect(18, 31, 11, 19, 'W').rect(15, 31, 4, 13, 'T').rect(28, 31, 4, 13, 'T').rect(20, 31, 7, 4, 'Y').rect(22, 35, 3, 4, 'Y').rect(10, 36, 4, 4, 'y').rect(11, 37, 2, 2, 'x').rect(8, 40, 1, 10, 'k').rect(38, 40, 1, 10, 'k').outline();
  // El çenede yalnızca düşünürken
  const hand = face === 'think' ? px(48, 50).rect(23, 26, 8, 3, 'q').rect(24, 29, 8, 2, 'q').rect(31, 20, 2, 9, 'q').rect(24, 28, 6, 1, 'Q').rect(26, 31, 7, 2, 'W').rect(26, 33, 8, 17, 'E').rect(26, 33, 2, 17, 'T').outline().rects() : '';
  return frame(48, 50, `<g>${body.rects()}</g><g class="head">${expertHead(face).rects()}</g><g>${hand}</g>`);
});
// Yalnızca yüz: animasyonsuz açıklama panelinde
export const expertFaceSvg = (face) => once(`expert-face-${face}`, () => expertHead(face).svg());

// Masaya bırakılan büyük dosya: kapalı ve açık kareleri
export const fileSvg = (open) => once(`file-${open}`, () => (open
  ? px(96, 52).rect(1, 6, 94, 45, 'R').rect(1, 1, 34, 6, 'R').rect(5, 8, 42, 40, 'W').rect(49, 8, 42, 40, 'W').rect(47, 8, 2, 40, 'g').rect(9, 13, 26, 2, 'G').rect(9, 19, 33, 1, 'g').rect(9, 23, 33, 1, 'g').rect(9, 27, 28, 1, 'g').rect(54, 13, 18, 2, 'G').rect(54, 19, 32, 1, 'g').rect(54, 23, 30, 1, 'g')
  : px(96, 52).rect(1, 6, 94, 45, 'R').rect(1, 1, 34, 6, 'R').rect(1, 10, 94, 41, 'r').rect(1, 10, 94, 1, 'W').rect(11, 17, 74, 22, 'W').rect(1, 48, 94, 3, 'R')).outline().svg());

// ---------- Duvar sahnesi ----------
export const windowSvg = () => {
  const back = px(48, 40).rect(0, 0, 48, 36, 'k').rect(1, 1, 46, 34, 'W').rect(3, 3, 42, 10, '--sky1').rect(3, 13, 42, 9, '--sky2').rect(3, 22, 42, 11, '--sky3');
  for (let x = 3; x < 45; x += 2) back.set(x, 13, '--sky1').set(x + 1, 12, '--sky2').set(x, 22, '--sky2').set(x + 1, 21, '--sky3');
  const sun = px(9, 9).disc(4.5, 4.5, 4.5, '--sun').rects();
  const town = px(48, 40);
  [[3, 24, 7], [10, 19, 6], [16, 25, 5], [21, 21, 4], [29, 17, 7], [36, 23, 5], [41, 20, 4]].forEach(([x, y, w]) => town.rect(x, y, w, 33 - y, '--far'));
  [[3, 29, 9], [12, 26, 6], [18, 30, 8], [26, 27, 6], [32, 29, 7], [39, 26, 6]].forEach(([x, y, w]) => town.rect(x, y, w, 33 - y, '--near'));
  town.dots('--lights', [12, 21], [13, 23], [31, 19], [33, 19], [31, 22], [33, 24], [42, 22], [5, 31], [8, 31], [14, 28], [16, 30], [28, 29], [41, 28], [43, 30]);
  const bars = px(48, 40).rect(23, 2, 2, 32, 'W').rect(3, 17, 42, 1, 'W').rect(0, 36, 48, 3, 'G').rect(0, 36, 48, 1, 'g').rect(0, 39, 48, 1, 'k')
    .rect(6, 32, 6, 4, 'R').rect(5, 31, 8, 1, 'x').rect(8, 25, 2, 6, 'E').rect(5, 26, 3, 2, 'T').rect(10, 24, 3, 2, 'T').rect(6, 23, 3, 2, 'T').rect(10, 28, 3, 1, 'T');
  return frame(48, 40, `${back.rects()}<svg x="3" y="3" width="42" height="30"><g class="sun">${sun}</g></svg>${town.rects()}${bars.rects()}`);
};
export const clockFaceSvg = () => {
  const c = px(28, 28).disc(14, 14, 14, 'k').disc(14, 14, 13, 'P').disc(14, 14, 11, 'W');
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, big = i % 3 === 0; c.set(Math.floor(14 + Math.sin(a) * 9.6), Math.floor(14 - Math.cos(a) * 9.6), big ? 'k' : 'G'); }
  return c.svg();
};
// Eller her çizimde ızgaraya oturur; açı derece cinsindendir
export function clockHandsSvg(hour, minute, second) {
  const c = px(28, 28);
  const hand = (deg, length, color, thick) => { const a = (deg * Math.PI) / 180; c.line(13, 13, Math.round(13 + Math.sin(a) * length), Math.round(13 - Math.cos(a) * length), color, thick); };
  if (second !== null) hand(second, 9, 'x', 1);
  hand(minute, 8, 'k', 2); hand(hour, 5, 'k', 2);
  return c.rect(13, 13, 2, 2, 'x').svg();
}
// 34×54 kapı; açık hali aynı çerçevenin üstüne biner
export const doorSvg = () => {
  const closed = px(34, 54).rect(0, 0, 34, 54, 'k').rect(1, 1, 32, 53, 'o').rect(4, 4, 26, 50, 'O').rect(5, 5, 24, 49, 'N').rect(8, 8, 18, 14, 'k').rect(9, 9, 16, 12, 't').line(11, 19, 19, 11, 'W').line(15, 19, 22, 12, 'W')
    .rect(8, 26, 18, 10, 'o').rect(9, 27, 16, 8, 'N').rect(8, 39, 18, 12, 'o').rect(9, 40, 16, 10, 'N').rect(25, 31, 3, 3, 'y').set(25, 33, 'Y');
  const open = px(34, 54).rect(4, 4, 26, 50, 'k').rect(11, 5, 19, 49, 'D').rect(11, 46, 19, 8, 'P').rect(5, 5, 6, 49, 'N').rect(6, 8, 4, 14, 't').rect(10, 5, 1, 49, 'O').rect(8, 31, 2, 3, 'y');
  return frame(34, 54, `${closed.rects()}<g class="door-open">${open.rects()}</g>`);
};
export const cupSvg = () => {
  const steam = [['.#.', '#..', '.#.', '..#', '.#.', '#..'], ['..#', '.#.', '#..', '.#.', '..#', '.#.']];
  const puff = (i, x) => `<g class="puff">${px(20, 20).map(steam[i % 2], x, 0, 'W').rects()}</g>`;
  return frame(20, 20, puff(0, 3) + puff(1, 7) + puff(0, 11) + px(20, 20).rect(2, 8, 13, 11, 'R').rect(3, 8, 11, 2, 'O').rect(2, 8, 1, 11, 'r').rect(15, 11, 3, 1, 'R').rect(17, 11, 1, 5, 'R').rect(15, 15, 3, 1, 'R').rect(6, 12, 5, 4, 'W').outline().rects());
};
// Boşluk dolduran eşyalar: pencerenin altında petek, panonun altında arşiv kutuları
export const radiatorSvg = () => { const c = px(40, 20); for (let x = 2; x < 37; x += 5) c.rect(x, 1, 4, 15, 'W').rect(x + 3, 1, 1, 15, 'g').rect(x, 14, 4, 2, 'g'); return c.rect(1, 4, 38, 2, 'g').rect(1, 11, 38, 2, 'g').rect(4, 17, 2, 2, 'G').rect(34, 17, 2, 2, 'G').outline().svg(); };
export const boxesSvg = () => px(56, 20).rect(1, 8, 17, 11, 'N').rect(1, 6, 17, 3, 'o').rect(6, 11, 7, 4, 'W').rect(20, 8, 17, 11, 'n').rect(20, 6, 17, 3, 'N').rect(25, 11, 7, 4, 'W').rect(39, 10, 15, 9, 'N').rect(39, 8, 15, 3, 'o').rect(43, 13, 7, 3, 'W')
  .rect(23, 1, 12, 2, 'P').rect(24, 3, 12, 2, 'T').rect(22, 5, 12, 1, 'Y').outline().svg();

// Zemin karoları: CSS arka planı olarak döşenir
const tile = (c) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${c.w}" height="${c.h}" viewBox="0 0 ${c.w} ${c.h}" shape-rendering="crispEdges">${c.rects()}</svg>`)}")`;
export const tiles = () => ({
  '--tile-wall': tile(px(16, 16).dots('rgba(74,45,176,.16)', [4, 3], [3, 4], [5, 4], [4, 5], [12, 11], [11, 12], [13, 12], [12, 13])),
  // Uzun ahşap plakalar: ek yerleri seyrek, damarlar soluk
  '--tile-desk': tile(px(112, 32).rect(0, 0, 112, 1, '#D9B89F').rect(0, 16, 112, 1, '#D9B89F').rect(37, 1, 1, 15, '#D9B89F').rect(91, 17, 1, 15, '#D9B89F').rect(4, 5, 22, 1, '#E2C6B2').rect(52, 9, 31, 1, '#E2C6B2').rect(88, 4, 14, 1, '#E2C6B2').rect(12, 12, 9, 1, '#E2C6B2')
    .rect(8, 22, 27, 1, '#E2C6B2').rect(47, 27, 24, 1, '#E2C6B2').rect(62, 20, 12, 1, '#E2C6B2').rect(97, 25, 10, 1, '#E2C6B2')),
  '--tile-cork': tile(px(16, 16).dots('#C2906A', [2, 3], [9, 1], [13, 6], [5, 9], [11, 12], [1, 14], [7, 5]).dots('#EBCDB5', [4, 1], [12, 3], [7, 8], [14, 10], [3, 12], [9, 14])),
});
