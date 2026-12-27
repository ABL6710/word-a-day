const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core.js');

const START = '2027-01-03';
const config = { start: START, times: { morning: '09:00', noon: '14:00', evening: '20:30' }, notifyDays: 7 };

// 20 small made-up words. Real content is checked in words.test.js.
const words = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  word: 'word' + (i + 1),
  he: 'מילה' + (i + 1),
  meaning: 'meaning ' + (i + 1),
  example: 'Here is word' + (i + 1) + ' in a line.',
  match: 'word' + (i + 1)
}));

const doneOn = (...keys) => {
  const p = core.newProgress();
  keys.forEach((k) => core.markDone(p, k));
  return p;
};

test('T-1 the suite runs on Israel time', () => {
  assert.equal(process.env.TZ, 'Asia/Jerusalem');
});

test('T-2 day key follows the local clock around midnight', () => {
  assert.equal(core.dayKey(new Date(2027, 0, 3, 23, 59, 59)), '2027-01-03');
  assert.equal(core.dayKey(new Date(2027, 0, 4, 0, 0, 0)), '2027-01-04');
  // 21:59 UTC is 23:59 in Israel in winter, 22:00 UTC is already the next day.
  assert.equal(core.dayKey(new Date('2027-01-03T21:59:00Z')), '2027-01-03');
  assert.equal(core.dayKey(new Date('2027-01-03T22:00:00Z')), '2027-01-04');
});

test('T-3 day number and addDays cross year end, leap day and clock changes', () => {
  assert.equal(core.dayNumber('2027-01-03', START), 0);
  assert.equal(core.dayNumber('2028-01-01', '2027-12-31'), 1);
  assert.equal(core.addDays('2027-12-31', 1), '2028-01-01');
  assert.equal(core.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(core.addDays('2028-02-29', 1), '2028-03-01');
  // Israel moves the clock in late March and late October; a day must still be a day.
  assert.equal(core.dayNumber('2027-03-27', '2027-03-25'), 2);
  assert.equal(core.dayNumber('2027-11-01', '2027-10-30'), 2);
  assert.equal(core.addDays('2027-03-25', 2), '2027-03-27');
});

test('T-4 word of the day: one per day, first word before the start, wraps at the end', () => {
  assert.equal(core.wordForDay(words, START, START).id, 1);
  assert.equal(core.wordForDay(words, '2027-01-04', START).id, 2);
  assert.equal(core.wordForDay(words, '2026-12-25', START).id, 1);
  assert.equal(core.wordForDay(words, core.addDays(START, 19), START).id, 20);
  assert.equal(core.wordForDay(words, core.addDays(START, 20), START).id, 1);
  const ids = new Set();
  for (let i = 0; i < 20; i++) ids.add(core.wordForDay(words, core.addDays(START, i), START).id);
  assert.equal(ids.size, 20);
});

test('T-5 streak counts days in a row, and today not done yet does not break it', () => {
  assert.equal(core.streak(core.newProgress(), '2027-01-10'), 0);
  assert.equal(core.streak(doneOn('2027-01-10'), '2027-01-10'), 1);
  assert.equal(core.streak(doneOn('2027-01-08', '2027-01-09', '2027-01-10'), '2027-01-10'), 3);
  assert.equal(core.streak(doneOn('2027-01-08', '2027-01-09'), '2027-01-10'), 2);
});

test('T-6 streak forgives one missed day a week, not two in a row, not two in a week', () => {
  // missed the 8th only
  assert.equal(core.streak(doneOn('2027-01-06', '2027-01-07', '2027-01-09', '2027-01-10'), '2027-01-10'), 4);
  // missed the 8th and 9th: streak restarts at the 10th
  assert.equal(core.streak(doneOn('2027-01-06', '2027-01-07', '2027-01-10'), '2027-01-10'), 1);
  // missed the 8th and the 6th: only the later miss is forgiven
  assert.equal(core.streak(doneOn('2027-01-05', '2027-01-07', '2027-01-09', '2027-01-10'), '2027-01-10'), 3);
  // misses 7 days apart are both forgiven
  assert.equal(
    core.streak(
      doneOn('2027-01-01', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-10'),
      '2027-01-10'
    ),
    8
  );
  // yesterday done, today not yet: still 1
  assert.equal(core.streak(doneOn('2027-01-10'), '2027-01-11'), 1);
  // yesterday missed, today not yet: the miss is forgiven already, so the number does not
  // drop to 0 and jump back after "got it"
  assert.equal(core.streak(doneOn('2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09'), '2027-01-11'), 4);
  assert.equal(core.streak(doneOn('2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-11'), '2027-01-11'), 5);
  // two full days with nothing: 0
  assert.equal(core.streak(doneOn('2027-01-10'), '2027-01-13'), 0);
});

const meaningIds = (quiz) => quiz.filter((q) => q.kind === 'meaning').map((q) => q.wordId);

test('T-7 quiz asks the meaning of today plus 1, 3 and 7 days back, with no word twice', () => {
  const key = core.addDays(START, 10);
  assert.deepEqual(meaningIds(core.quizFor(words, key, START)), [11, 10, 8, 4]);
  // on day 0 there is only today; on day 2 today and yesterday
  assert.deepEqual(meaningIds(core.quizFor(words, START, START)), [1]);
  assert.deepEqual(meaningIds(core.quizFor(words, core.addDays(START, 2), START)), [3, 2]);
});

test('T-7b quiz ends with one fill-in question for today, so the first day has two questions', () => {
  const first = core.quizFor(words, START, START);
  assert.equal(first.length, 2);
  for (let d = 0; d < 40; d++) {
    const key = core.addDays(START, d);
    const quiz = core.quizFor(words, key, START);
    const today = core.wordForDay(words, key, START);
    const fill = quiz[quiz.length - 1];
    assert.equal(quiz.filter((q) => q.kind === 'fill').length, 1);
    assert.equal(fill.kind, 'fill');
    assert.equal(fill.wordId, today.id);
    assert.equal(fill.prompt, core.blank(today));
    assert.ok(!fill.prompt.includes(today.match));
    assert.equal(fill.options.length, 4);
    assert.equal(new Set(fill.options.map((o) => o.toLowerCase())).size, 4);
    assert.equal(fill.options[fill.answer], today.match);
  }
});

test('T-8 quiz options: four different answers, the right one where "answer" points, same every run', () => {
  for (let d = 0; d < 40; d++) {
    const key = core.addDays(START, d);
    const quiz = core.quizFor(words, key, START);
    for (const q of quiz.filter((x) => x.kind === 'meaning')) {
      const right = words.find((w) => w.id === q.wordId).he;
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4);
      assert.equal(q.options[q.answer], right);
    }
    assert.deepEqual(core.quizFor(words, key, START), quiz);
  }
});

test('T-8b quiz never offers the same Hebrew twice when two words share a translation', () => {
  const twins = words.map((w) => ({ ...w }));
  twins[5].he = twins[0].he;
  twins[6].he = twins[1].he;
  for (let d = 0; d < 20; d++) {
    for (const q of core.quizFor(twins, core.addDays(START, d), START)) {
      assert.equal(new Set(q.options).size, q.options.length);
    }
  }
});

test('T-9 blank hides the word in its example', () => {
  assert.equal(core.blank(words[0]), 'Here is _____ in a line.');
  assert.equal(core.blank({ example: 'No match here.', match: 'zzz' }), 'No match here.');
});

test('T-10 notification plan: 7 days, three a day, right times, nothing in the past', () => {
  const now = new Date(2027, 0, 10, 7, 0);
  const plan = core.notificationPlan(words, config, core.newProgress(), now);
  assert.equal(plan.length, 21);
  assert.equal(new Set(plan.map((n) => n.id)).size, 21);
  assert.equal(plan[0].id, 'word-2027-01-10-morning');
  assert.equal(plan[0].at.getHours(), 9);
  assert.equal(plan[1].at.getHours(), 14);
  assert.equal(plan[2].at.getHours(), 20);
  assert.equal(plan[2].at.getMinutes(), 30);
  assert.equal(plan[20].dayKey, '2027-01-16');
  assert.ok(plan.every((n) => n.at > now));
  // at 15:00 the morning and noon ones for today are gone
  const later = core.notificationPlan(words, config, core.newProgress(), new Date(2027, 0, 10, 15, 0));
  assert.equal(later.length, 19);
  assert.equal(later[0].id, 'word-2027-01-10-evening');
});

test('T-11 notification texts: word, hidden-word sentence, quiz or cheer', () => {
  const now = new Date(2027, 0, 10, 7, 0);
  const word = core.wordForDay(words, '2027-01-10', START);
  const plan = core.notificationPlan(words, config, core.newProgress(), now);
  assert.equal(plan[0].title, word.word);
  assert.ok(plan[0].body.includes(word.he));
  assert.ok(plan[1].body.includes('_____'));
  assert.ok(!plan[1].body.includes(word.match));
  assert.ok(plan[2].title.startsWith('Quick quiz'));
  // after "got it" the evening one for today becomes a cheer with the streak
  const done = doneOn('2027-01-09', '2027-01-10');
  const after = core.notificationPlan(words, config, done, now);
  assert.equal(after[2].title, '2 days in a row');
  // tomorrow's evening one is still a quiz reminder
  assert.ok(after[5].title.startsWith('Quick quiz'));
});

test('T-11b each planned day carries that day\'s own word', () => {
  const plan = core.notificationPlan(words, config, core.newProgress(), new Date(2027, 0, 10, 7, 0));
  for (const n of plan.filter((x) => x.slot === 'morning')) {
    assert.equal(n.title, core.wordForDay(words, n.dayKey, START).word);
  }
});

test('T-12 quiet week: no notifications up to and including the quiet date', () => {
  const p = core.newProgress();
  p.quietUntil = '2027-01-12';
  const plan = core.notificationPlan(words, config, p, new Date(2027, 0, 10, 7, 0));
  assert.equal(plan.length, 12);
  assert.equal(plan[0].dayKey, '2027-01-13');
});

test('T-12b today view, history and recap', () => {
  const p = doneOn('2027-01-09', '2027-01-10');
  core.recordQuiz(p, '2027-01-10', 3, 4);
  core.spot(p, 8);
  core.spot(p, 8);
  const view = core.today(words, config, p, new Date(2027, 0, 10, 12, 0));
  assert.equal(view.word.id, 8);
  assert.equal(view.done, true);
  assert.equal(view.streak, 2);
  assert.deepEqual(view.quiz, { score: 3, total: 4 });
  assert.equal(view.spotted, 2);

  assert.deepEqual(core.history(words, '2027-01-05', START).map((h) => h.word.id), [3, 2, 1]);
  assert.equal(core.history(words, '2026-12-01', START).length, 1);
  assert.equal(core.history(words, core.addDays(START, 100), START).length, 20);
  assert.deepEqual(core.recap(words, '2027-01-12', START).map((h) => h.word.id), [10, 9, 8, 7, 6, 5, 4]);
});

test('T-12c progress file: missing parts are filled in, log is capped', () => {
  assert.deepEqual(core.normalizeProgress(null), core.newProgress());
  assert.deepEqual(core.normalizeProgress('broken'), core.newProgress());
  const old = core.normalizeProgress({ done: { '2027-01-10': true } });
  assert.equal(old.done['2027-01-10'], true);
  assert.deepEqual(old.spotted, {});
  assert.deepEqual(old.log, []);
  const p = core.newProgress();
  for (let i = 0; i < 80; i++) core.addLog(p, 't' + i, 'run');
  assert.equal(p.log.length, 50);
  assert.equal(p.log[49], 't79 run');
});

test('T-12d a second quiz try the same day never lowers the recorded score', () => {
  const p = core.newProgress();
  core.recordQuiz(p, '2027-01-10', 4, 4);
  core.recordQuiz(p, '2027-01-10', 2, 4);
  assert.deepEqual(p.quiz['2027-01-10'], { score: 4, total: 4 });
  core.recordQuiz(p, '2027-01-11', 1, 4);
  core.recordQuiz(p, '2027-01-11', 3, 4);
  assert.deepEqual(p.quiz['2027-01-11'], { score: 3, total: 4 });
});

test('T-12e merging two copies of the progress loses nothing from either', () => {
  const file = doneOn('2027-01-08', '2027-01-09');
  core.recordQuiz(file, '2027-01-09', 4, 4);
  core.spot(file, 3);
  core.spot(file, 3);
  core.addLog(file, 't1', 'widget');
  file.planKey = 'k1';
  const session = doneOn('2027-01-08', '2027-01-10');
  core.recordQuiz(session, '2027-01-09', 2, 4);
  core.recordQuiz(session, '2027-01-10', 3, 4);
  core.spot(session, 3);
  core.spot(session, 5);
  session.quietUntil = '2027-01-20';
  const merged = core.mergeProgress(file, session);
  assert.deepEqual(Object.keys(merged.done).sort(), ['2027-01-08', '2027-01-09', '2027-01-10']);
  assert.deepEqual(merged.quiz['2027-01-09'], { score: 4, total: 4 });
  assert.deepEqual(merged.quiz['2027-01-10'], { score: 3, total: 4 });
  assert.deepEqual(merged.spotted, { 3: 2, 5: 1 });
  assert.equal(merged.quietUntil, '2027-01-20');
  assert.deepEqual(merged.log, ['t1 widget']);
  assert.equal(merged.planKey, 'k1');
  assert.deepEqual(session.done, { '2027-01-08': true, '2027-01-10': true }, 'inputs are not changed');
  assert.deepEqual(core.mergeProgress(null, core.newProgress()), core.newProgress());
});
