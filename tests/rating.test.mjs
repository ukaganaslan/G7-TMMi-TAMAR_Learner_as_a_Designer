// TAMAR Ek 1, Ek 2 ve Ek 4'teki örneklerle birim testleri
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rateProcessArea, rateMaturityLevel, achievedLevel, sampleSize, goalNeedsRationale } from '../site/js/rating.js';

test('Ek 2 §2.1 süreç alanı örnekleri', () => {
  assert.equal(rateProcessArea({ G1: 'L', G2: 'L', G3: 'F', G4: 'F', G5: 'F' }), 'L');
  assert.equal(rateProcessArea({ G1: 'L', G2: 'L', G3: 'F', G4: 'P', G5: 'L' }), 'P');
  assert.equal(rateProcessArea({ G1: 'L', G2: 'F', G3: 'F', G4: 'P', G5: 'NR' }), 'NR');
});

test('Ek 2 §2.2.3: NA hesaba katılmaz', () => {
  assert.equal(rateMaturityLevel({ a: 'F', b: 'F', c: 'L', d: 'F', e: 'NA', f: 'F' }), 'L');
});

test('Ek 2 §2.2.4: L2=L, L3 tümü F → Level 3', () => {
  const l2 = { a: 'F', b: 'L', c: 'L', d: 'F', e: 'F', f: 'F' };
  const l3 = { a: 'F', b: 'F', c: 'F', d: 'F', e: 'F' };
  assert.equal(achievedLevel({ 2: l2, 3: l3 }), 3);
});

test('Ek 2 §2.2.5: L2=P → Level 1', () => {
  const l2 = { a: 'F', b: 'L', c: 'L', d: 'P', e: 'F', f: 'F' };
  const l3 = { a: 'F', b: 'L', c: 'F', d: 'F', e: 'F' };
  assert.equal(achievedLevel({ 2: l2, 3: l3 }), 1);
});

test('Ek 1 örneklem tablosu ve Ek 4', () => {
  assert.equal(sampleSize({ domains: 3, methods: 2, sizes: 1, projects: 31 }), 7);
  assert.equal(sampleSize({ domains: 1, methods: 1, sizes: 1, projects: 120 }), 5);
  assert.equal(sampleSize({ domains: 1, methods: 1, sizes: 2, projects: 20 }), 5);
  assert.equal(sampleSize({ domains: 2, methods: 2, sizes: 3, projects: 75 }), 9);
  assert.equal(sampleSize({ domains: 1, methods: 2, sizes: 3, projects: 25 }), 7);
});

test('Hedef en düşük pratikten yüksekse gerekçe gerekir', () => {
  assert.equal(goalNeedsRationale('L', { a: 'F', b: 'P' }), true);
  assert.equal(goalNeedsRationale('P', { a: 'F', b: 'P' }), false);
});
