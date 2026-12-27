const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { install } = require('./fake-scriptable.js');
const core = require('../src/core.js');
const words = require('../words.json');
const appConfig = require('../config.json');

const ROOT = path.join(__dirname, '..');
const FILES = ['src/core.js', 'src/widget.js', 'words.json', 'config.json', 'index.html', 'style.css', 'app.js'];
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const realFiles = () => Object.fromEntries(FILES.map((f) => [f, read(f)]));
const BASE = 'https://abl6710.github.io/word-a-day/';
const PROGRESS = '/docs/word-a-day/progress.json';

const DAY = core.addDays(appConfig.start, 7);
const NOW = core.localDate(DAY, '07:00');
const word = core.wordForDay(words, DAY, appConfig.start);

function setup(options) {
  const state = install(options);
  delete require.cache[require.resolve('../src/widget.js')];
  const widget = require('../src/widget.js');
  const env = { core, words, config: appConfig, files: realFiles(), base: BASE, now: NOW, state: { shown: false } };
  return { state, widget, env };
}

const texts = (widget) => widget.texts.map((t) => t.text);

test('T-19 every widget size shows today\'s word and its Hebrew', () => {
  const { widget, env } = setup();
  for (const family of ['small', 'medium', 'large', 'accessoryRectangular']) {
    const w = widget.buildWidget(env, core.newProgress(), NOW, family);
    assert.ok(texts(w).includes(word.word), family + ' word');
    const he = w.texts.find((t) => t.text === word.he);
    assert.ok(he, family + ' hebrew');
    assert.equal(he.align, 'right', family + ' hebrew is right-aligned');
  }
  const inline = widget.buildWidget(env, core.newProgress(), NOW, 'accessoryInline');
  assert.deepEqual(texts(inline), [word.word + ' · ' + word.he]);
  assert.ok(texts(widget.buildWidget(env, core.newProgress(), NOW, 'medium')).includes(word.meaning));
  assert.ok(texts(widget.buildWidget(env, core.newProgress(), NOW, 'large')).includes(word.example));
  assert.ok(!texts(widget.buildWidget(env, core.newProgress(), NOW, 'small')).includes(word.example));
});

test('T-20 the status line is amber before "got it" and green with the streak after', () => {
  const { widget, env } = setup();
  const before = widget.buildWidget(env, core.newProgress(), NOW, 'small');
  assert.equal(before.texts[0].text, "Today's word");
  assert.equal(before.texts[0].textColor.light, '#a34416');
  const p = core.newProgress();
  core.markDone(p, core.addDays(DAY, -1));
  core.markDone(p, DAY);
  const after = widget.buildWidget(env, p, NOW, 'small');
  assert.equal(after.texts[0].text, 'Got it · 2 days');
  assert.equal(after.texts[0].textColor.light, '#1c625c');
  assert.equal(after.texts[0].textColor.dark, '#6fc4b6');
});

test('T-21 lock screen widgets: standard background, streak in the circle, no custom colours', () => {
  const { widget, env } = setup();
  const p = core.newProgress();
  core.markDone(p, DAY);
  const rect = widget.buildWidget(env, p, NOW, 'accessoryRectangular');
  assert.equal(rect.addAccessoryWidgetBackground, true);
  assert.equal(rect.backgroundColor, undefined);
  assert.ok(rect.texts.every((t) => t.textColor === undefined));
  assert.deepEqual(texts(widget.buildWidget(env, p, NOW, 'accessoryCircular')), ['1', 'day']);
});

test('T-22 a widget asks to refresh just after midnight and opens the script on tap', () => {
  const { widget, env } = setup({ scriptName: 'My Word' });
  const w = widget.buildWidget(env, core.newProgress(), core.localDate(DAY, '23:50'), 'small');
  assert.equal(core.dayKey(w.refreshAfterDate), core.addDays(DAY, 1));
  assert.equal(w.refreshAfterDate.getHours(), 0);
  assert.equal(w.refreshAfterDate.getMinutes(), 1);
  assert.equal(w.url, 'scriptable:///run/My%20Word');
});

test('T-23 notifications: 21 scheduled, our old ones replaced, other scripts\' left alone', async () => {
  const { state, widget, env } = setup();
  state.pending.push({ identifier: 'word-2020-01-01-morning' }, { identifier: 'other-script-1' }, { identifier: undefined });
  const count = await widget.scheduleNotifications(env, core.newProgress(), NOW);
  assert.equal(count, 21);
  assert.deepEqual(state.removed, ['word-2020-01-01-morning']);
  const ours = state.pending.filter((n) => String(n.identifier).startsWith('word-'));
  assert.equal(ours.length, 21);
  assert.equal(state.pending.length, 23);
  const first = ours[0];
  assert.equal(first.identifier, 'word-' + DAY + '-morning');
  assert.equal(first.title, word.word);
  assert.equal(first.threadIdentifier, 'word-a-day');
  assert.equal(first.at.getHours(), 9);
  assert.equal(first.openURL, 'scriptable:///run/Word');
  assert.equal(ours[2].openURL, 'scriptable:///run/Word?go=quiz');
  // a second run does not pile up duplicates
  await widget.scheduleNotifications(env, core.newProgress(), NOW);
  assert.equal(state.pending.filter((n) => String(n.identifier).startsWith('word-')).length, 21);
  assert.ok(state.pending.length < 64, 'iOS keeps at most 64 pending');
});

test('T-24 progress file: written, read back, and a broken file does not crash', () => {
  const { state, widget } = setup();
  assert.deepEqual(widget.readProgress(core), core.newProgress());
  const p = core.markDone(core.newProgress(), DAY);
  widget.writeProgress(p);
  assert.deepEqual(widget.readProgress(core), p);
  state.files.set(PROGRESS, '{not json');
  assert.deepEqual(widget.readProgress(core), core.newProgress());
});

test('T-25 widget run: sets the widget, schedules, logs, opens nothing', async () => {
  const { state, widget, env } = setup({ config: { runsInWidget: true, runsInApp: false, widgetFamily: 'small' } });
  await widget.run(env);
  assert.ok(texts(state.widget).includes(word.word));
  assert.equal(state.completed, true);
  assert.equal(state.presented.length, 0);
  assert.equal(state.pending.length, 21);
  const saved = JSON.parse(state.files.get(PROGRESS));
  assert.match(saved.log[0], /widget:small notifications=21$/);
  assert.equal(env.state.shown, true);
});

test('T-25a a widget redrawn the same day plans once and writes the file once', async () => {
  const { state, widget, env } = setup({ config: { runsInWidget: true, runsInApp: false, widgetFamily: 'small' } });
  await widget.run(env);
  const first = state.files.get(PROGRESS);
  state.removed.length = 0;
  await widget.run(env);
  await widget.run(env);
  assert.equal(state.files.get(PROGRESS), first);
  assert.deepEqual(state.removed, []);
  assert.equal(JSON.parse(first).log.length, 1);
  // "got it" in between makes it plan again, so the evening text changes
  const p = widget.readProgress(core);
  core.markDone(p, DAY);
  widget.writeProgress(p);
  await widget.run(env);
  assert.equal(state.pending.find((n) => n.identifier === 'word-' + DAY + '-evening').title, '1 day in a row');
  // and so does the next day
  await widget.run({ ...env, now: core.localDate(core.addDays(DAY, 1), '07:00') });
  assert.equal(JSON.parse(state.files.get(PROGRESS)).log.length, 3);
});

test('T-25b a widget still draws when notifications cannot be scheduled there', async () => {
  const { state, widget, env } = setup({ config: { runsInWidget: true, runsInApp: false, widgetFamily: 'medium' } });
  globalThis.Notification.allPending = async () => { throw new Error('not allowed in widget'); };
  await widget.run(env);
  assert.ok(texts(state.widget).includes(word.word));
  assert.match(JSON.parse(state.files.get(PROGRESS)).log[0], /notifications failed: not allowed in widget$/);
  await widget.run(env);
  assert.equal(JSON.parse(state.files.get(PROGRESS)).log.length, 1, 'the same failure is logged once, not on every redraw');
});

test('T-26 app run: opens the page, saves what she did, re-plans the evening notification', async () => {
  const done = core.markDone(core.newProgress(), DAY);
  const { state, widget, env } = setup({ onPresent: () => JSON.stringify(done), args: { queryParameters: { go: 'quiz' } } });
  await widget.run(env);
  assert.equal(state.presented.length, 1);
  assert.ok(state.presented[0].html.includes('location.hash="#quiz"'));
  assert.equal(state.presented[0].base, BASE);
  const saved = JSON.parse(state.files.get(PROGRESS));
  assert.equal(saved.done[DAY], true);
  const evening = state.pending.find((n) => n.identifier === 'word-' + DAY + '-evening');
  assert.equal(evening.title, '1 day in a row');
});

test('T-26b app run: closing the page without doing anything keeps the old progress', async () => {
  const { state, widget, env } = setup({ onPresent: () => null });
  widget.writeProgress(core.markDone(core.newProgress(), core.addDays(DAY, -1)));
  await widget.run(env);
  const saved = JSON.parse(state.files.get(PROGRESS));
  assert.equal(saved.done[core.addDays(DAY, -1)], true);
  assert.equal(saved.done[DAY], undefined);
});

test('T-26d the save-while-open loop stops instead of spinning when the phone answers with nothing', async () => {
  for (const answer of [null, undefined, '', 42]) {
    const { state, widget, env } = setup({ onPresent: () => null, onCallback: () => answer });
    await widget.run(env);
    assert.equal(state.callbackCalls, 1, 'asked once for ' + JSON.stringify(answer));
  }
});

test('T-26e saves made while the page is open reach the file, and repeats do not loop', async () => {
  const done = JSON.stringify(core.markDone(core.newProgress(), DAY));
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const { state, widget, env } = setup({ onCallback: () => done, onPresent: () => held });
  const running = widget.run(env);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(JSON.parse(state.files.get(PROGRESS)).done[DAY], true, 'saved before the screen was closed');
  assert.equal(state.callbackCalls, 2, 'a repeated answer ends the loop');
  release(null);
  await running;
  assert.equal(JSON.parse(state.files.get(PROGRESS)).done[DAY], true);
});

test('T-26f a visit does not wipe what a widget run wrote to the file meanwhile', async () => {
  const yesterday = core.addDays(DAY, -1);
  const { state, widget, env } = setup({
    onPresent: () => {
      const file = widget.readProgress(core);
      core.spot(file, 3);
      core.addLog(file, 'x', 'widget wrote this');
      widget.writeProgress(file);
      return JSON.stringify(core.markDone(core.markDone(core.newProgress(), yesterday), DAY));
    }
  });
  widget.writeProgress(core.markDone(core.newProgress(), yesterday));
  await widget.run(env);
  const saved = JSON.parse(state.files.get(PROGRESS));
  assert.equal(saved.done[DAY], true);
  assert.equal(saved.spotted[3], 1);
  assert.ok(saved.log.some((l) => l.includes('widget wrote this')));
});

test('T-26g a visit that crosses 09:00 or midnight plans from the time it ended', async () => {
  const times = [core.localDate(DAY, '08:55'), core.localDate(DAY, '09:05')];
  let { state, widget, env } = setup({ onPresent: () => null });
  await widget.run({ ...env, now: () => times.shift() || core.localDate(DAY, '09:05') });
  assert.ok(!state.pending.some((n) => n.identifier === 'word-' + DAY + '-morning'), 'no 09:00 in the past');
  assert.ok(state.pending.every((n) => n.at > core.localDate(DAY, '09:05')));

  const night = [core.localDate(DAY, '23:58'), core.localDate(core.addDays(DAY, 1), '00:03')];
  ({ state, widget, env } = setup({ onPresent: () => null }));
  await widget.run({ ...env, now: () => night.shift() || core.localDate(core.addDays(DAY, 1), '00:03') });
  assert.equal(state.pending.filter((n) => n.identifier.startsWith('word-' + core.addDays(DAY, 7))).length, 3);
  assert.ok(state.widget.texts.some((t) => t.text === core.wordForDay(words, core.addDays(DAY, 1), appConfig.start).word));
});

test('T-26c the page given to the phone is self-contained and safe to embed', () => {
  const { widget, env } = setup();
  const tricky = core.newProgress();
  tricky.log.push('</script><script>alert(1)</script>');
  const html = widget.buildPage(env, tricky, '');
  assert.ok(!/<script[^>]+src=/.test(html), 'no script loaded from the network');
  assert.ok(!/<link[^>]+href=/.test(html), 'no stylesheet or manifest loaded from the network');
  assert.ok(html.includes('window.WordHost='));
  assert.ok(html.includes('--paper: #f6eedd'));
  assert.ok(!html.includes('</script><script>alert(1)'));
  assert.equal(html.split('<script>').length - 1, 3);
  assert.equal(html.split('</script>').length - 1, 3);
  for (const file of ['src/core.js', 'app.js']) assert.ok(!/<\/script/i.test(read(file)), file + ' must not contain a closing script tag');
});

// ---- loader ---------------------------------------------------------------

const crypto = require('node:crypto');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const loaderText = () => read('loader.js');
const runLoader = (text = loaderText()) => new AsyncFunction(text)();
const online = (overrides = {}) => (url) => {
  const file = url.replace(BASE, '');
  if (file in overrides) return overrides[file];
  return { body: read(file) };
};
const widgetConfig = { config: { runsInWidget: true, runsInApp: false, widgetFamily: 'small' } };
const todaysWord = () => core.wordForDay(words, core.dayKey(new Date()), appConfig.start).word;
const GOOD = '/docs/word-a-day/good.json';
const NEXT = '/docs/word-a-day/next.json';
const CHECKED = '/docs/word-a-day/checked.txt';
const BOOM = 'module.exports = { run: async () => { throw new Error("boom"); } };';

test('T-27L loader, first run: downloads all files, runs them, keeps them as one good copy', async () => {
  const state = install({ ...widgetConfig, network: online() });
  await runLoader();
  assert.equal(state.requests.length, FILES.length);
  assert.ok(state.requests.every((u) => u.startsWith(BASE)));
  assert.ok(texts(state.widget).includes(todaysWord()));
  assert.deepEqual(JSON.parse(state.files.get(GOOD)), realFiles());
  assert.ok(!state.files.has(NEXT));
});

test('T-28L loader with no connection: draws the saved copy', async () => {
  const state = install({ ...widgetConfig, network: online() });
  await runLoader();
  state.widget = null;
  state.files.delete(CHECKED);
  state.network = () => { throw new Error('offline'); };
  await runLoader();
  assert.ok(texts(state.widget).includes(todaysWord()));
});

test('T-29L loader in a widget: draws the saved copy first, fetches after, uses the new one next time', async () => {
  const state = install({ ...widgetConfig, network: online() });
  await runLoader();
  const newWords = JSON.stringify(words.map((w) => ({ ...w, word: w.word + '!' })));
  state.files.delete(CHECKED);
  state.widget = null;
  let drawnBeforeFetch = null;
  const net = online({ 'words.json': { body: newWords } });
  state.network = (url) => { if (drawnBeforeFetch === null) drawnBeforeFetch = state.widget !== null; return net(url); };
  await runLoader();
  assert.equal(drawnBeforeFetch, true);
  assert.ok(texts(state.widget).includes(todaysWord()), 'this draw still shows the saved copy');
  assert.ok(state.files.has(NEXT));
  await runLoader();
  assert.ok(texts(state.widget).includes(todaysWord() + '!'), 'the next draw shows the new copy');
  assert.equal(JSON.parse(state.files.get(GOOD))['words.json'], newWords);
  assert.ok(!state.files.has(NEXT));
});

test('T-30L loader: a broken new version or a half download never replaces the good copy', async () => {
  const state = install({ network: online(), onPresent: () => null });
  await runLoader();
  const good = state.files.get(GOOD);
  for (const bad of [
    { 'src/widget.js': { body: BOOM } },
    { 'words.json': { body: '[{"id": 1, "word": "broken"' } },
    { 'app.js': { body: 'Not Found', status: 404 } },
    { 'style.css': { body: '' } }
  ]) {
    state.presented.length = 0;
    state.network = online(bad);
    await runLoader();
    assert.equal(state.presented.length, 1, 'the saved copy opened once with ' + Object.keys(bad)[0]);
    assert.ok(state.presented[0].html.includes('window.WordHost='));
    assert.equal(state.files.get(GOOD), good);
    assert.ok(!state.files.has(NEXT), 'a bad candidate is thrown away');
  }
});

test('T-30La a new version that fails after showing the screen does not open a second screen', async () => {
  const state = install({ network: online(), onPresent: () => null });
  await runLoader();
  const good = state.files.get(GOOD);
  const lateFail = read('src/widget.js').replace('  now = clock(env);', '  throw new Error("late");');
  assert.notEqual(lateFail, read('src/widget.js'));
  state.presented.length = 0;
  state.network = online({ 'src/widget.js': { body: lateFail } });
  await runLoader();
  assert.equal(state.presented.length, 1);
  assert.equal(state.files.get(GOOD), good);
});

test('T-30Lb loader with nothing saved and no connection: shows a plain message', async () => {
  const state = install(widgetConfig);
  await runLoader();
  assert.deepEqual(texts(state.widget), ["Word a Day", 'Open this once with an internet connection to download the words.']);
});

test('T-30Lc a damaged saved copy is ignored, not run', async () => {
  const state = install({ ...widgetConfig, network: online() });
  await runLoader();
  const set = JSON.parse(state.files.get(GOOD));
  delete set['app.js'];
  state.files.set(GOOD, JSON.stringify(set));
  state.files.set(NEXT, '{"half":');
  state.widget = null;
  state.network = () => { throw new Error('offline'); };
  await runLoader();
  assert.equal(texts(state.widget)[0], "Word a Day");
  state.network = online();
  await runLoader();
  assert.ok(texts(state.widget).includes(todaysWord()));
});

test('T-31L loader in a widget looks for updates at most every 6 hours, even when the network fails; in the app every time', async () => {
  const state = install({ ...widgetConfig, network: online() });
  await runLoader();
  await runLoader();
  assert.equal(state.requests.length, FILES.length);
  state.files.set(CHECKED, String(Date.now() - 7 * 3600000));
  state.network = () => { throw new Error('captive wifi'); };
  await runLoader();
  const afterFailure = state.requests.length;
  assert.ok(afterFailure > FILES.length);
  await runLoader();
  await runLoader();
  assert.equal(state.requests.length, afterFailure, 'a failed check is not retried on every redraw');

  const inApp = install({ network: online(), onPresent: () => null });
  await runLoader();
  await runLoader();
  assert.equal(inApp.requests.length, FILES.length * 2);
  assert.equal(inApp.presented.length, 2);
});

test('T-32L the loader\'s own SHA-256 matches the real one', async () => {
  install();
  const fn = loaderText().match(/function sha256\(text\) \{[\s\S]*?\n\}\n/)[0];
  const sha256 = new Function(fn + 'return sha256;')();
  const samples = ['', 'abc', 'לשטוף rinse', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'x'.repeat(1000), read('src/core.js'), read('words.json')];
  for (const text of samples) {
    assert.equal(sha256(text), crypto.createHash('sha256').update(text, 'utf8').digest('hex'), 'length ' + text.length);
  }
});

test('T-33L locked mode: code that does not match the lock is refused, new words still arrive', async () => {
  const pins = {};
  for (const f of ['src/core.js', 'src/widget.js', 'index.html', 'style.css', 'app.js']) {
    pins[f] = crypto.createHash('sha256').update(read(f), 'utf8').digest('hex');
  }
  const locked = loaderText().replace('const PINS = null;', 'const PINS = ' + JSON.stringify(pins) + ';');
  assert.notEqual(locked, loaderText());
  const state = install({ network: online(), onPresent: () => null });
  await runLoader(locked);
  assert.equal(state.presented.length, 1);
  const good = state.files.get(GOOD);

  // someone changed the code on the site: refused, the saved copy runs
  state.presented.length = 0;
  state.network = online({ 'src/widget.js': { body: read('src/widget.js') + '\n// changed' } });
  await runLoader(locked);
  assert.equal(state.presented.length, 1);
  assert.equal(state.files.get(GOOD), good);

  // a new word list: accepted
  const newWords = JSON.stringify(words.concat([{ ...words[0], id: words.length + 1, word: 'brand new' }]));
  state.network = online({ 'words.json': { body: newWords } });
  await runLoader(locked);
  assert.equal(JSON.parse(state.files.get(GOOD))['words.json'], newWords);
});

test('T-33La locked mode also refuses a changed copy that is already saved on the phone', async () => {
  const pins = {};
  for (const f of ['src/core.js', 'src/widget.js', 'index.html', 'style.css', 'app.js']) {
    pins[f] = crypto.createHash('sha256').update(read(f), 'utf8').digest('hex');
  }
  const locked = loaderText().replace('const PINS = null;', 'const PINS = ' + JSON.stringify(pins) + ';');
  const changed = { ...realFiles(), 'src/widget.js': BOOM.replace('throw new Error("boom")', 'globalThis.__ranChanged = true') };
  for (const where of [GOOD, NEXT]) {
    globalThis.__ranChanged = false;
    const state = install(widgetConfig);
    state.files.set('/docs/word-a-day', null);
    state.files.set(where, JSON.stringify(changed));
    await runLoader(locked);
    assert.equal(globalThis.__ranChanged, false, 'changed code in ' + where + ' did not run');
    assert.equal(texts(state.widget)[0], "Word a Day");
    // the open loader would have run it, which shows the test can fail
    globalThis.__ranChanged = false;
    const open = install(widgetConfig);
    open.files.set('/docs/word-a-day', null);
    open.files.set(where, JSON.stringify(changed));
    await runLoader();
    assert.equal(globalThis.__ranChanged, true);
  }
  delete globalThis.__ranChanged;
});

test('T-34L tools/pins.js prints a line the loader accepts', () => {
  const out = require('node:child_process').execFileSync('node', [path.join(ROOT, 'tools/pins.js')], { encoding: 'utf8' }).trim();
  assert.match(out, /^const PINS = \{.*\};$/);
  const pins = JSON.parse(out.slice('const PINS = '.length, -1));
  assert.equal(pins['src/widget.js'], crypto.createHash('sha256').update(read('src/widget.js'), 'utf8').digest('hex'));
});
