// Pure logic for Word a Day. No phone, browser or network code in here,
// so the same file runs in Node (tests), in the web app and inside Scriptable.
(function (root) {
  'use strict';

  var DAY_MS = 86400000;
  var SLOTS = ['morning', 'noon', 'evening'];
  var LOG_LIMIT = 50;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // 'YYYY-MM-DD' of a Date on the device's own clock.
  function dayKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function keyToUtc(key) {
    var p = key.split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]);
  }

  // Whole days from startKey to key. Negative before the start.
  function dayNumber(key, startKey) {
    return Math.round((keyToUtc(key) - keyToUtc(startKey)) / DAY_MS);
  }

  function addDays(key, n) {
    var d = new Date(keyToUtc(key) + n * DAY_MS);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  // Device-local Date for a day key and an 'HH:MM' time.
  function localDate(key, time) {
    var p = key.split('-');
    var t = time.split(':');
    return new Date(+p[0], +p[1] - 1, +p[2], +t[0], +t[1], 0, 0);
  }

  // Before the start date everyone sees the first word; after the list ends it starts again.
  function wordIndex(count, key, startKey) {
    var n = Math.max(0, dayNumber(key, startKey));
    return n % count;
  }

  function wordForDay(words, key, startKey) {
    return words[wordIndex(words.length, key, startKey)];
  }

  // ---- progress -----------------------------------------------------------

  function newProgress() {
    return { version: 1, done: {}, quiz: {}, spotted: {}, recall: {}, quietUntil: null, log: [] };
  }

  // Fills in anything missing, so an old or half-written file never crashes a run.
  function normalizeProgress(p) {
    var base = newProgress();
    if (!p || typeof p !== 'object' || Array.isArray(p)) return base;
    Object.keys(base).forEach(function (k) {
      if (p[k] === undefined || (p[k] === null && k !== 'quietUntil')) p[k] = base[k];
    });
    return p;
  }

  function markDone(progress, key) { progress.done[key] = true; return progress; }

  // A second try the same day never lowers the recorded score.
  function recordQuiz(progress, key, score, total) {
    var old = progress.quiz[key];
    if (!old || score >= old.score) progress.quiz[key] = { score: score, total: total };
    return progress;
  }

  // Joins two copies of the progress (the file and a session that started from an older
  // read of it) so that nothing either side recorded is lost. `mine` wins on settings.
  function mergeProgress(theirs, mine) {
    var out = normalizeProgress(JSON.parse(JSON.stringify(mine)));
    theirs = normalizeProgress(theirs);
    Object.keys(theirs.done).forEach(function (k) { out.done[k] = true; });
    Object.keys(theirs.quiz).forEach(function (k) {
      if (!out.quiz[k] || theirs.quiz[k].score > out.quiz[k].score) out.quiz[k] = theirs.quiz[k];
    });
    Object.keys(theirs.spotted).forEach(function (k) {
      out.spotted[k] = Math.max(out.spotted[k] || 0, theirs.spotted[k]);
    });
    // Day keys only ever move forward, so the later one of each is the truth.
    Object.keys(theirs.recall).forEach(function (id) {
      var a = out.recall[id] || {};
      var b = theirs.recall[id] || {};
      ['missed', 'right'].forEach(function (f) { if (b[f] && (!a[f] || b[f] > a[f])) a[f] = b[f]; });
      out.recall[id] = a;
    });
    if (theirs.log.length > out.log.length) out.log = theirs.log.slice();
    ['planKey', 'planFailed'].forEach(function (k) {
      if (out[k] === undefined && theirs[k] !== undefined) out[k] = theirs[k];
    });
    return out;
  }

  // A wrong answer brings the word back in the next days' quizzes until she gets it right
  // on a later day. Right answers are only noted for words that were missed before.
  function recordAnswer(progress, wordId, right, key) {
    var r = progress.recall[wordId];
    if (!right) {
      if (!r) r = progress.recall[wordId] = {};
      r.missed = key;
    } else if (r && r.missed) {
      r.right = key;
    }
    return progress;
  }

  // Ids of the words to ask again on this day: missed on an earlier day, not yet answered
  // right on a later one. Oldest miss first, at most two, so the quiz stays short.
  function dueAgain(progress, key) {
    if (!progress || !progress.recall) return [];
    return Object.keys(progress.recall).filter(function (id) {
      var r = progress.recall[id];
      return r && r.missed && r.missed < key && !(r.right && r.right > r.missed);
    }).sort(function (a, b) {
      var x = progress.recall[a].missed, y = progress.recall[b].missed;
      return x < y ? -1 : x > y ? 1 : Number(a) - Number(b);
    }).slice(0, 2).map(Number);
  }

  function spot(progress, wordId) {
    progress.spotted[wordId] = (progress.spotted[wordId] || 0) + 1;
    return progress;
  }

  function addLog(progress, at, message) {
    progress.log.push(at + ' ' + message);
    if (progress.log.length > LOG_LIMIT) progress.log = progress.log.slice(-LOG_LIMIT);
    return progress;
  }

  function isQuiet(progress, key) {
    return !!progress.quietUntil && key <= progress.quietUntil;
  }

  // Days in a row with "got it". Today not done yet does not break the streak.
  // One missed day is forgiven per 7 days, and only when the day before it was done.
  // That holds for yesterday too, so the number does not drop to 0 and jump back after "got it".
  function streak(progress, todayKey) {
    var done = progress.done;
    var key = done[todayKey] ? todayKey : addDays(todayKey, -1);
    var count = 0;
    var lastSkip = null;
    for (var guard = 0; guard < 3700; guard++) {
      if (done[key]) {
        count++;
      } else {
        var skipFree = lastSkip === null || dayNumber(lastSkip, key) >= 7;
        if (skipFree && done[addDays(key, -1)]) lastSkip = key;
        else break;
      }
      key = addDays(key, -1);
    }
    return count;
  }

  // ---- quiz ---------------------------------------------------------------

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Small seeded random generator, so the same day always gives the same quiz.
  function rng(seed) {
    var a = hash(String(seed));
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  var QUIZ_BACK = [0, 1, 3, 7, 16, 35];

  // Today's word plus the words from 1, 3 and 7 days ago: each asks for the Hebrew.
  // Then one fill-in question for today's word, so even the first day has two questions.
  // Today and yesterday: pick the Hebrew meaning. Three days back: the other way round, pick the
  // English for the Hebrew. A week or more back: the same, but the options stay hidden until she
  // has tried to remember. Words she missed lately are asked again the other way round.
  function quizFor(words, key, startKey, progress) {
    var today = dayNumber(key, startKey);
    var rand = rng('quiz-' + key);
    var seen = {};
    var questions = [];

    function meaning(w) {
      var others = shuffle(words.filter(function (o) { return o.id !== w.id && o.he !== w.he; }), rand);
      var wrong = [];
      for (var i = 0; i < others.length && wrong.length < 3; i++) {
        if (wrong.indexOf(others[i].he) === -1) wrong.push(others[i].he);
      }
      var options = shuffle([w.he].concat(wrong), rand);
      return { kind: 'meaning', wordId: w.id, word: w.word, options: options, answer: options.indexOf(w.he) };
    }

    function reverse(w, kind) {
      var others = shuffle(words.filter(function (o) { return o.id !== w.id && o.he !== w.he; }), rand);
      var picks = [w.word];
      for (var i = 0; i < others.length && picks.length < 4; i++) {
        var taken = picks.some(function (p) { return p.toLowerCase() === others[i].word.toLowerCase(); });
        if (!taken) picks.push(others[i].word);
      }
      var options = shuffle(picks, rand);
      return { kind: kind, wordId: w.id, word: w.word, prompt: w.he, hint: w.word.charAt(0), options: options, answer: options.indexOf(w.word) };
    }

    QUIZ_BACK.forEach(function (back) {
      if (back > 0 && today - back < 0) return;
      var w = wordForDay(words, addDays(key, -back), startKey);
      if (seen[w.id]) return;
      seen[w.id] = true;
      questions.push(back <= 1 ? meaning(w) : reverse(w, back >= 7 ? 'recall' : 'reverse'));
    });

    dueAgain(progress, key).forEach(function (id) {
      var w = null;
      for (var i = 0; i < words.length; i++) if (words[i].id === id) w = words[i];
      if (!w || seen[w.id]) return;
      seen[w.id] = true;
      questions.push(reverse(w, 'reverse'));
    });

    // One more for today's word, the other way round: its sentence with the word missing.
    var t = wordForDay(words, key, startKey);
    var fits = [t.match];
    var pool = shuffle(words.filter(function (o) { return o.id !== t.id; }), rand);
    for (var i = 0; i < pool.length && fits.length < 4; i++) {
      var taken = fits.some(function (f) { return f.toLowerCase() === pool[i].match.toLowerCase(); });
      if (!taken) fits.push(pool[i].match);
    }
    fits = shuffle(fits, rand);
    questions.push({ kind: 'fill', wordId: t.id, word: t.word, prompt: blank(t), options: fits, answer: fits.indexOf(t.match) });
    return questions;
  }

  // ---- texts --------------------------------------------------------------

  // The example sentence with the word hidden, for the "guess the word" nudge.
  function blank(word) {
    var i = word.example.indexOf(word.match);
    if (i === -1) return word.example;
    return word.example.slice(0, i) + '_____' + word.example.slice(i + word.match.length);
  }

  function notificationText(slot, word, doneToday, streakCount) {
    if (slot === 'morning') return { title: word.word, body: word.he + ' · ' + word.meaning };
    if (slot === 'noon') return { title: 'Which word is missing?', body: blank(word) };
    if (doneToday) {
      return {
        title: streakCount + (streakCount === 1 ? ' day' : ' days') + ' in a row',
        body: 'You got "' + word.word + '" today. See you tomorrow.'
      };
    }
    return { title: 'Quick quiz: ' + word.word, body: 'A few questions, under a minute.' };
  }

  // The notifications to schedule from now on: up to `notifyDays` days, three a day,
  // none in the past, none on quiet days.
  function notificationPlan(words, config, progress, now) {
    var today = dayKey(now);
    var plan = [];
    for (var d = 0; d < config.notifyDays; d++) {
      var key = addDays(today, d);
      if (isQuiet(progress, key)) continue;
      var word = wordForDay(words, key, config.start);
      var done = !!progress.done[key];
      for (var s = 0; s < SLOTS.length; s++) {
        var slot = SLOTS[s];
        var at = localDate(key, config.times[slot]);
        if (at.getTime() <= now.getTime()) continue;
        var text = notificationText(slot, word, done, done ? streak(progress, key) : 0);
        plan.push({ id: 'word-' + key + '-' + slot, dayKey: key, slot: slot, at: at, title: text.title, body: text.body });
      }
    }
    return plan;
  }

  // ---- views --------------------------------------------------------------

  // Everything a screen needs to show today.
  function today(words, config, progress, now) {
    var key = dayKey(now);
    var word = wordForDay(words, key, config.start);
    return {
      dayKey: key,
      word: word,
      done: !!progress.done[key],
      streak: streak(progress, key),
      quiz: progress.quiz[key] || null,
      spotted: progress.spotted[word.id] || 0
    };
  }

  // Words already shown, newest first, at most `limit` and never more than one full round of the list.
  function history(words, key, startKey, limit) {
    var n = Math.max(0, dayNumber(key, startKey));
    var max = Math.min(n + 1, words.length, limit || words.length);
    var out = [];
    for (var i = 0; i < max; i++) {
      var k = addDays(key, -i);
      out.push({ dayKey: k, word: wordForDay(words, k, startKey) });
    }
    return out;
  }

  function recap(words, key, startKey) { return history(words, key, startKey, 7); }

  var api = {
    dayKey: dayKey, dayNumber: dayNumber, addDays: addDays, localDate: localDate,
    wordIndex: wordIndex, wordForDay: wordForDay,
    newProgress: newProgress, normalizeProgress: normalizeProgress,
    markDone: markDone, recordQuiz: recordQuiz, recordAnswer: recordAnswer, dueAgain: dueAgain, mergeProgress: mergeProgress, spot: spot, addLog: addLog, isQuiet: isQuiet,
    streak: streak, quizFor: quizFor, blank: blank,
    notificationText: notificationText, notificationPlan: notificationPlan,
    today: today, history: history, recap: recap
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WordCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
