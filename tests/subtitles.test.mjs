// Altyazı birim testleri
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { splitSubtitles, readingTime } from '../site/js/subtitles.js';
import { LINES, lineFor } from '../site/js/lines.js';

const content = (f) => JSON.parse(readFileSync(new URL(`../content/${f}.json`, import.meta.url), 'utf8'));
const texts = [...content('tasks').map((t) => t.expert.rationale), ...content('misconceptions').map((m) => m.whyWrong)];
const fits = (n) => (s) => s.length <= n;

test('Altyazı: parçalar sığar, hiçbiri boş değildir ve birleşince özgün metni verir', () => {
  for (const text of texts) for (const n of [60, 120]) {
    const parts = splitSubtitles(text, fits(n));
    assert.equal(parts.join(' '), text.replace(/\s+/g, ' ').trim());
    assert.ok(parts.every((p) => p && (p.length <= n || !p.includes(' '))), parts.find((p) => p.length > n));
  }
});

test('Altyazı: parantezli kaynak iki parçaya bölünmez', () => {
  for (const text of texts) for (const p of splitSubtitles(text, fits(60))) assert.equal(p.split('(').length, p.split(')').length, p);
});

test('Tepki cümlesi görev sırasına bağlıdır; her durumun en az bir cümlesi vardır', () => {
  assert.equal(lineFor('right', 0), LINES.right[0]);
  assert.equal(lineFor('right', LINES.right.length), LINES.right[0]);
  for (const k of ['right', 'wrong', 'neutral', null]) assert.ok(lineFor(k, 3).length > 0);
});

test('Okuma süresi uzunlukla artar, hızla kısalır', () => {
  assert.ok(readingTime('a'.repeat(120)) > readingTime('a'.repeat(40)));
  assert.equal(readingTime('abc', 1.5), readingTime('abc') / 1.5);
});
