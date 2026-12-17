// Baştan sona akış: ön test → vaka → bütün görevler → son test → sonuç dosyası.
// Cevaplar content/ klasöründen okunur; içerik değişince test de yeni içeriği oynar.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const load = (name) => JSON.parse(readFileSync(new URL(`../../content/${name}.json`, import.meta.url), 'utf8'));
const tasks = load('tasks'), tests = load('tests'), misconceptions = load('misconceptions');

const PRE_RIGHT = 3; // ön testte bilerek birkaç yanlış yapılır
// Tek cevaplı ilk tuzaklı görevde tuzağa düşülür; öteki görevlerde uzman cevabı verilir
const trapTask = tasks.find((t) => ['rate', 'choice'].includes(t.interaction.type) && typeof t.misconceptions?.[0]?.whenAnswer === 'string');

async function quiz(page, questions, right) {
  for (const [i, q] of questions.entries()) {
    await expect(page.locator('.where')).toContainText(`soru ${i + 1} / ${questions.length}`);
    const answer = i < right ? q.answer : q.options.find((o) => o !== q.answer);
    await page.locator('.option').nth(q.options.indexOf(answer)).click();
    await page.locator('.actions .primary').click();
  }
}

async function answerTask(page, task, answer) {
  const { type, targets } = task.interaction;
  if (type === 'calc') await page.locator('input[type=number]').fill(String(answer));
  else if (type === 'rate' || type === 'goal-rate') await page.locator(`.rating.r-${answer}`).click();
  else if (type === 'choice' || type === 'rank') for (const id of [answer].flat()) await page.locator('.option', { has: page.locator(`input[value="${id}"]`) }).click();
  else if (type === 'sort') {
    for (const [evidence, target] of Object.entries(answer)) {
      await page.locator('.token', { hasText: evidence }).click();
      await page.getByRole('button', { name: `Seçili kanıtı ${targets.find((t) => t.id === target).label} klasörüne koy` }).click();
    }
  } else if (type !== 'rationale') throw new Error(`Bu görev türü testte tanımlı değil: ${type}`);
  const rationale = page.locator('.task textarea');
  if (await rationale.count()) await rationale.fill('Uçtan uca testin yazdığı deneme gerekçesi.');
  const sure = page.locator('.confidence label').first();
  if (await sure.count()) await sure.click();
}

test('vaka baştan sona oynanır ve sonuç dosyası indirilir', async ({ page }) => {
  const problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(`konsol: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`sayfa hatası: ${e.message}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()}: ${r.url()}`));

  await test.step('Siteyi aç, animasyonları kapat', async () => {
    await page.goto('/site/');
    await page.locator('#motion').click();
    await expect(page.locator('#motion')).toHaveText('Animasyonlar: kapalı');
    await page.getByRole('button', { name: 'Dosyayı aç' }).click();
  });

  await test.step('Ön test', () => quiz(page, tests.pre, PRE_RIGHT));

  for (const [i, task] of tasks.entries()) {
    await test.step(`Görev ${i + 1} (${task.id})`, async () => {
      await page.locator(i ? '.feedback .actions .primary' : '.case .actions .primary').click();
      await expect(page.locator('.where')).toContainText(`Görev ${i + 1} / ${tasks.length}`);
      await expect(page.locator('.seal-btn')).toBeDisabled();
      const trapped = task === trapTask;
      await answerTask(page, task, trapped ? task.misconceptions[0].whenAnswer : task.expert.answer);
      await page.locator('.seal-btn').click();
      await expect(page.locator('.feedback h1')).toHaveText(trapped ? 'Uzman farklı karar verdi' : task.interaction.type === 'rationale' ? /karşılaştır/ : 'Uzmanla aynı karar');
      await expect(page.locator('.explain .subtitle')).not.toBeEmpty();
      await expect(page.locator('.scene')).toHaveCount(0);
      await expect(page.locator('.refs li').first()).toContainText(/s\.\d+/);
      if (trapped) await expect(page.locator('.trap:visible h3')).toContainText(misconceptions.find((m) => m.id === task.misconceptions[0].id).statement);
    });
  }

  await test.step('Son test', async () => {
    await page.locator('.feedback .actions .primary').click();
    await quiz(page, tests.post, tests.post.length);
  });

  await test.step('Sonuç ekranı ve sonuç dosyası', async () => {
    await expect(page.locator('h1')).toHaveText('Dosya kapandı');
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Sonuç dosyasını indir' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^sergenella-P-[A-Z0-9]+\.json$/);
    const result = JSON.parse(readFileSync(await download.path(), 'utf8'));
    expect(result.pre).toMatchObject({ score: PRE_RIGHT, total: tests.pre.length });
    expect(result.post).toMatchObject({ score: tests.post.length, total: tests.post.length });
    expect(Object.keys(result.tasks)).toEqual(tasks.map((t) => t.id));
    for (const t of tasks) if (t.interaction.type !== 'rationale') expect(result.tasks[t.id].correct, t.id).toBe(t !== trapTask);
    expect(result.game.rating.final).toBeGreaterThan(result.game.rating.start);
    await expect(page.locator('.card.big strong')).toHaveText(String(result.game.rating.shown));
  });

  expect(problems).toEqual([]);
});
