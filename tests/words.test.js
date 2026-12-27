const test = require('node:test');
const assert = require('node:assert/strict');
const words = require('../words.json');
const config = require('../config.json');
const core = require('../src/core.js');

const KEYS = ['id', 'word', 'type', 'say', 'he', 'meaning', 'example', 'match', 'source', 'note'];
const SOURCES = ['friends', 'himym', 'movies', 'apps', 'home', 'food-science', 'daily-life'];
const TYPES = ['noun', 'verb', 'adjective', 'adverb', 'phrasal verb', 'idiom', 'expression'];
const HEBREW = /[\u05D0-\u05EA]/;
const count = (text, part) => text.split(part).length - 1;

test('T-13 the list has at least 60 words, ids run 1..n in order', () => {
  assert.ok(words.length >= 60, 'only ' + words.length + ' words');
  words.forEach((w, i) => assert.equal(w.id, i + 1));
});

test('T-14 every word has exactly the agreed fields, all filled except note', () => {
  for (const w of words) {
    assert.deepEqual(Object.keys(w).sort(), [...KEYS].sort(), 'fields of id ' + w.id);
    for (const k of KEYS) {
      if (k === 'id' || k === 'note') continue;
      assert.equal(typeof w[k], 'string', k + ' of id ' + w.id);
      assert.ok(w[k].trim().length > 0, k + ' of id ' + w.id + ' is empty');
      assert.equal(w[k], w[k].trim(), k + ' of id ' + w.id + ' has stray spaces');
    }
    assert.ok(SOURCES.includes(w.source), 'source of id ' + w.id);
    assert.ok(TYPES.includes(w.type), 'type of id ' + w.id);
  }
});

test('T-15 no word appears twice', () => {
  const seen = new Set();
  for (const w of words) {
    const key = w.word.toLowerCase();
    assert.ok(!seen.has(key), 'duplicate word: ' + w.word);
    seen.add(key);
  }
});

test('T-16 Hebrew is Hebrew, the meaning does not give the word away', () => {
  for (const w of words) {
    assert.ok(HEBREW.test(w.he), 'he of id ' + w.id);
    assert.ok(!/[\u0591-\u05C7]/.test(w.he), 'nikud in he of id ' + w.id);
    assert.ok(!w.meaning.toLowerCase().includes(w.word.toLowerCase()), 'meaning of id ' + w.id + ' contains the word');
    assert.ok(w.meaning.split(/\s+/).length <= 12, 'meaning of id ' + w.id + ' is too long');
  }
});

test('T-17 the example holds the word exactly once, so it can be hidden; no quotes', () => {
  for (const w of words) {
    assert.equal(count(w.example, w.match), 1, 'match of id ' + w.id);
    assert.ok(core.blank(w).includes('_____'));
    assert.ok(w.example.split(/\s+/).length <= 14, 'example of id ' + w.id + ' is too long');
    assert.ok(!/["\u201C\u201D]/.test(w.example), 'example of id ' + w.id + ' looks like a quote');
  }
});

test('T-18 sources rotate: neighbours differ, every 7th day is a daily-life or food-science day', () => {
  words.forEach((w, i) => {
    if (i > 0) assert.notEqual(w.source, words[i - 1].source, 'ids ' + i + ' and ' + (i + 1) + ' share a source');
    const personal = w.source === 'daily-life' || w.source === 'food-science';
    assert.equal(personal, (i + 1) % 7 === 0, 'source of id ' + w.id);
  });
});

test('T-18b every quiz over a full round has 4 different options', () => {
  for (let d = 0; d < words.length; d++) {
    for (const q of core.quizFor(words, core.addDays(config.start, d), config.start)) {
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4);
    }
  }
});

test('T-18c config: valid start date and times', () => {
  assert.match(config.start, /^\d{4}-\d{2}-\d{2}$/);
  for (const slot of ['morning', 'noon', 'evening']) assert.match(config.times[slot], /^\d{2}:\d{2}$/);
  assert.ok(config.notifyDays >= 1 && config.notifyDays <= 14);
});
