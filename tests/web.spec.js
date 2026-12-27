const { test, expect } = require('@playwright/test');
const core = require('../src/core.js');
const words = require('../words.json');
const config = require('../config.json');

// Day 8 of the list (start + 7 days), at noon in Israel.
const DAY = core.addDays(config.start, 7);
const at = (key, time = '12:00') => new Date(key + 'T' + time + ':00+02:00');
const wordOn = (key) => core.wordForDay(words, key, config.start);

async function open(page, key = DAY, hash = '') {
  await page.clock.setFixedTime(at(key));
  // a blank page first, so a change of only the #part still loads the app again
  await page.goto('about:blank');
  await page.goto('./' + hash);
  await expect(page.getByTestId('word').or(page.getByTestId('question')).or(page.getByTestId('week'))).toBeVisible();
}

const shot = (page, testInfo, name) =>
  page.screenshot({ path: 'test-results/screens/' + testInfo.project.name + '-' + name + '.png', fullPage: true });

test('T-27 today shows the word of that date with Hebrew, meaning and example', async ({ page }, testInfo) => {
  const w = wordOn(DAY);
  await open(page);
  await expect(page.getByTestId('word')).toHaveText(w.word);
  await expect(page.getByTestId('status')).toHaveText("Today's word");
  const he = page.locator('.he');
  await expect(he).toHaveText(w.he);
  await expect(he).toHaveAttribute('dir', 'rtl');
  await expect(he).toHaveCSS('text-align', 'right');
  await expect(page.locator('.meaning')).toHaveText(w.meaning);
  await expect(page.locator('.example')).toHaveText(w.example);
  await expect(page.locator('.example strong')).toHaveText(w.match);
  await expect(page.getByTestId('speak')).toBeVisible();
  await shot(page, testInfo, 'today');
});

test('T-28 the word changes with the date: next day, before the start, after the list ends', async ({ page }) => {
  await open(page, core.addDays(DAY, 1));
  await expect(page.getByTestId('word')).toHaveText(wordOn(core.addDays(DAY, 1)).word);
  await open(page, core.addDays(config.start, -10));
  await expect(page.getByTestId('word')).toHaveText(words[0].word);
  await open(page, core.addDays(config.start, words.length));
  await expect(page.getByTestId('word')).toHaveText(words[0].word);
});

test('T-29 "Got it" marks the day, starts the streak and survives a reload', async ({ page }, testInfo) => {
  await open(page);
  await page.getByTestId('got-it').click();
  await expect(page.getByTestId('status')).toHaveText('Got it · 1 day in a row');
  await expect(page.getByTestId('got-it')).toBeDisabled();
  await expect(page.getByTestId('got-it')).toHaveText('Done for today');
  await shot(page, testInfo, 'today-done');
  await page.reload();
  await expect(page.getByTestId('status')).toHaveText('Got it · 1 day in a row');
  // next day: not done yet, but the streak is still shown
  await open(page, core.addDays(DAY, 1));
  await expect(page.getByTestId('status')).toHaveText("Today's word · 1 day in a row");
  await page.getByTestId('got-it').click();
  await expect(page.getByTestId('status')).toHaveText('Got it · 2 days in a row');
});

test('T-30 "I spotted it" counts up and is kept', async ({ page }) => {
  await open(page);
  await page.getByTestId('spot').click();
  await page.getByTestId('spot').click();
  await expect(page.getByTestId('spot')).toHaveText('I spotted it again (2)');
  await page.reload();
  await expect(page.getByTestId('spot')).toHaveText('I spotted it again (2)');
});

// Answers the question on screen. Older words keep their options hidden until asked for.
async function answer(page, q, pick = q.answer) {
  if (q.kind === 'recall') {
    await expect(page.getByTestId('option')).toHaveCount(0);
    await expect(page.getByTestId('hint')).toHaveText('Say it to yourself first. It starts with "' + q.hint + '".');
    await page.getByTestId('reveal').click();
  }
  await expect(page.getByTestId('option')).toHaveText(q.options);
  await page.getByTestId('option').nth(pick).click();
}

test('T-31 quiz with all answers right: full score, day marked done', async ({ page }, testInfo) => {
  const quiz = core.quizFor(words, DAY, config.start);
  expect(quiz.map((q) => q.kind)).toEqual(['meaning', 'meaning', 'reverse', 'recall', 'fill']);
  await open(page, DAY, '#quiz');
  for (let i = 0; i < quiz.length; i++) {
    const q = quiz[i];
    if (q.kind === 'fill') {
      await expect(page.getByTestId('question')).toHaveText('Which word is missing?');
      await expect(page.getByTestId('prompt')).toHaveText(q.prompt);
      await shot(page, testInfo, 'quiz-fill');
    } else if (q.kind === 'meaning') {
      await expect(page.getByTestId('question')).toHaveText('What does "' + q.word + '" mean?');
      await expect(page.getByTestId('option').first()).toHaveCSS('direction', 'rtl');
    } else {
      await expect(page.getByTestId('question')).toHaveText('How do you say it in English?');
      await expect(page.locator('main .he')).toHaveText(q.prompt);
      await shot(page, testInfo, 'quiz-' + q.kind);
    }
    if (i === 0) await shot(page, testInfo, 'quiz');
    await answer(page, q);
    if (q.kind !== 'meaning') await expect(page.getByTestId('option').first()).toHaveCSS('direction', 'ltr');
    await expect(page.getByTestId('feedback')).toHaveText('Right.');
    await page.getByTestId('next').click();
  }
  await expect(page.getByTestId('score')).toHaveText('5 of 5');
  await shot(page, testInfo, 'quiz-done');
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.getByTestId('status')).toHaveText('Got it · 1 day in a row');
  await expect(page.getByTestId('to-quiz')).toHaveText('Quiz done: 5 of 5');
});

test('T-32 quiz with a wrong answer: both are marked, options lock, score is lower', async ({ page }) => {
  const quiz = core.quizFor(words, DAY, config.start);
  await open(page, DAY, '#quiz');
  const wrong = (quiz[0].answer + 1) % 4;
  await page.getByTestId('option').nth(wrong).click();
  await expect(page.getByTestId('feedback')).toHaveText('Not this time. The right one is marked.');
  await expect(page.getByTestId('option').nth(wrong)).toHaveClass('wrong');
  await expect(page.getByTestId('option').nth(quiz[0].answer)).toHaveClass('right');
  await expect(page.getByTestId('option').first()).toBeDisabled();
  await page.getByTestId('next').click();
  for (let i = 1; i < quiz.length; i++) {
    await answer(page, quiz[i]);
    await page.getByTestId('next').click();
  }
  await expect(page.getByTestId('score')).toHaveText('4 of 5');
});

test('T-32b a word answered wrong is asked again the next day, the other way round', async ({ page }) => {
  const quiz = core.quizFor(words, DAY, config.start);
  await open(page, DAY, '#quiz');
  await page.getByTestId('option').nth((quiz[0].answer + 1) % 4).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('word-progress-v1')));
  expect(saved.recall[quiz[0].wordId]).toEqual({ missed: DAY });

  const next = core.addDays(DAY, 1);
  const again = core.quizFor(words, next, config.start, saved);
  const extra = again.filter((q) => q.wordId === quiz[0].wordId);
  // it is also yesterday's word, so the quiz already asks it once and does not double it
  expect(extra).toHaveLength(1);
  const later = core.addDays(DAY, 2);
  const third = core.quizFor(words, later, config.start, saved);
  expect(third.filter((q) => q.wordId === quiz[0].wordId).map((q) => q.kind)).toEqual(['reverse']);
  await page.clock.setFixedTime(at(later));
  await page.goto('about:blank');
  await page.goto('./#quiz');
  await expect(page.getByText('Question 1 of ' + third.length)).toBeVisible();
});

test('T-32c "Use it in a message" opens WhatsApp with the word ready and no phone number', async ({ page }) => {
  const w = wordOn(DAY);
  await open(page);
  const link = page.getByTestId('use-it');
  await expect(link).toHaveText('Use it in a message');
  await expect(link).toHaveAttribute('href', 'https://wa.me/?text=' + encodeURIComponent(w.word + ': '));
  await expect(link).toHaveAttribute('target', '_blank');
  const box = await link.boundingBox();
  const quizBox = await page.getByTestId('to-quiz').boundingBox();
  expect(Math.round(box.height)).toBeGreaterThanOrEqual(48);
  expect(Math.round(box.width)).toBe(Math.round(quizBox.width));
});

test('T-33 words screen: this week has 7 words newest first, older ones under Earlier', async ({ page }, testInfo) => {
  await open(page, DAY, '#words');
  const week = page.getByTestId('week').locator('li');
  await expect(week).toHaveCount(7);
  await expect(week.first().locator('.w')).toHaveText(wordOn(DAY).word);
  await expect(page.getByTestId('earlier').locator('li')).toHaveCount(1);
  await expect(page.getByTestId('earlier').locator('.w')).toHaveText(words[0].word);
  await week.first().locator('summary').click();
  await expect(week.first()).toContainText(wordOn(DAY).meaning);
  await shot(page, testInfo, 'words');
  // on the first day there is one word and no Earlier section
  await open(page, config.start, '#words');
  await expect(page.getByTestId('week').locator('li')).toHaveCount(1);
  await expect(page.getByTestId('earlier')).toHaveCount(0);
});

test('T-34 dark mode uses the dark colours', async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(30, 22, 17)');
  await expect(page.getByTestId('word')).toHaveCSS('color', 'rgb(244, 234, 216)');
  await shot(page, testInfo, 'today-dark');
});

test('T-35 nothing runs off the side of the screen, on any screen', async ({ page }) => {
  for (const hash of ['#today', '#quiz', '#words']) {
    await open(page, core.addDays(config.start, 52), hash);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, hash).toBeLessThanOrEqual(0);
  }
});

test('T-35b tapping "Got it" does not move the buttons below it, and the keyboard stays on the screen', async ({ page }) => {
  await open(page);
  const before = await page.getByTestId('spot').boundingBox();
  await page.getByTestId('got-it').click();
  await expect(page.getByTestId('status')).toContainText('Got it');
  const after = await page.getByTestId('spot').boundingBox();
  expect(after.y).toBe(before.y);
  expect(await page.evaluate(() => document.getElementById('screen').contains(document.activeElement))).toBe(true);
});

test('T-35c the page loads with no errors in the console', async ({ page }) => {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await open(page);
  await page.goto('./#quiz');
  await page.goto('./#words');
  expect(errors).toEqual([]);
});

test('T-36 a clear message shows when the words cannot be loaded', async ({ page }) => {
  await page.route('**/words.json', (route) => route.abort());
  await page.goto('./');
  await expect(page.getByTestId('error')).toContainText('could not be loaded');
});

test('T-37 after one visit the app opens with no connection', async ({ page, context }) => {
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.getByTestId('word')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('word')).toHaveText(wordOn(DAY).word);
});

test('T-38 every word in the list renders as today without breaking the layout', async ({ page }) => {
  await open(page);
  const problems = await page.evaluate(async () => {
    const list = await (await fetch('words.json')).json();
    const bad = [];
    const h1 = document.querySelector('[data-testid="word"]');
    for (const w of list) {
      h1.textContent = w.word;
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) bad.push(w.word);
    }
    return bad;
  });
  expect(problems).toEqual([]);
});

test('T-39 the page built for the phone works with no network and hands progress back', async ({ page }) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const widget = require('../src/widget.js');
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const files = Object.fromEntries(['index.html', 'style.css', 'app.js', 'src/core.js'].map((f) => [f, read(f)]));
  const html = widget.buildPage({ core, words, config, files }, core.newProgress(), '');
  await page.route('**/*', (route) => route.abort());
  await page.clock.setFixedTime(at(DAY));
  await page.setContent(html);
  await expect(page.getByTestId('word')).toHaveText(wordOn(DAY).word);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 238, 221)');
  expect(await page.evaluate(() => window.__wordProgress)).toBeNull();
  await page.getByTestId('got-it').click();
  await expect(page.getByTestId('status')).toHaveText('Got it · 1 day in a row');
  const saved = JSON.parse(await page.evaluate(() => window.__wordProgress));
  expect(saved.done[DAY]).toBe(true);
  // and it opens straight on the quiz when asked to
  await page.setContent(widget.buildPage({ core, words, config, files }, saved, 'quiz'));
  await expect(page.getByTestId('question')).toBeVisible();
});

test('T-40 install page: each Copy button holds the exact script and confirms the copy', async ({ page, context, browserName }) => {
  const fs = require('node:fs');
  const path = require('node:path');
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./install.html');
  for (const [file, id] of [['loader.js', 'copy-loader'], ['proof.js', 'copy-proof']]) {
    const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    await expect(page.locator('textarea[data-for="' + file + '"]')).toHaveValue(text);
    await page.getByTestId(id).click();
    await expect(page.getByTestId(id)).toHaveText(/Copied|Select all/);
    if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/screens/' + test.info().project.name + '-install.png', fullPage: true });
});
