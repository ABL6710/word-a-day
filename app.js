// Web app for Word a Day: today's card, quiz, word list.
// Progress lives in the host that opened the page (Scriptable passes window.WordHost),
// or in this browser's own storage when the page is opened directly.
(function () {
  'use strict';

  var core = window.WordCore;
  var screen = document.getElementById('screen');
  var STORE_KEY = 'word-progress-v1';
  var HOST_KEY = 'word-host-progress';
  var SOURCE_NAMES = {
    friends: 'Friends', himym: 'How I Met Your Mother', movies: 'Movies', apps: 'Apps and phone',
    home: 'Home', 'food-science': 'Food science', 'daily-life': 'Your day'
  };

  var words, config, progress;
  var quizState = null;

  // ---- storage ------------------------------------------------------------

  var host = window.WordHost || null;

  function loadProgress() {
    if (host && host.progress) {
      // The web view's own copy covers a visit that ended without the host reading the result.
      var kept = null;
      try { kept = JSON.parse(localStorage.getItem(HOST_KEY)); } catch (e) { kept = null; }
      return kept ? core.mergeProgress(kept, host.progress) : core.normalizeProgress(host.progress);
    }
    try {
      return core.normalizeProgress(JSON.parse(localStorage.getItem(STORE_KEY)));
    } catch (e) {
      return core.newProgress();
    }
  }

  function save() {
    if (host && typeof host.save === 'function') {
      host.save(progress);
      return;
    }
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(progress));
    } catch (e) { /* private mode: progress lasts for this visit only */ }
  }

  // ---- small DOM helpers --------------------------------------------------

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k === 'on') Object.keys(attrs.on).forEach(function (ev) { node.addEventListener(ev, attrs.on[ev]); });
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function hebrew(tag, cls, text) { return el(tag, { class: cls, lang: 'he', dir: 'rtl', text: text }); }

  function show(nodes) {
    screen.replaceChildren.apply(screen, nodes);
    // A tapped button may be gone after the redraw; keep the keyboard on the screen.
    if (!screen.contains(document.activeElement)) screen.focus({ preventScroll: true });
  }

  function exampleNode(word) {
    var i = word.example.indexOf(word.match);
    var p = el('p', { class: 'example' });
    if (i === -1) { p.textContent = word.example; return p; }
    p.append(word.example.slice(0, i), el('strong', { text: word.match }), word.example.slice(i + word.match.length));
    return p;
  }

  function days(n) { return n + (n === 1 ? ' day' : ' days') + ' in a row'; }

  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  // ---- screens ------------------------------------------------------------

  function renderToday() {
    var view = core.today(words, config, progress, new Date());
    var w = view.word;
    var canSpeak = 'speechSynthesis' in window;

    var status = view.done
      ? el('p', { class: 'status done', 'data-testid': 'status', text: 'Got it · ' + days(view.streak) })
      : el('p', { class: 'status', 'data-testid': 'status', text: view.streak > 0 ? "Today's word · " + days(view.streak) : "Today's word" });

    var actions = el('div', { class: 'actions' }, [
      // Stays in place after the tap, so the buttons below do not jump under the finger.
      view.done
        ? el('button', { class: 'quiet', 'data-testid': 'got-it', disabled: '', text: 'Done for today' })
        : el('button', {
          class: 'main', 'data-testid': 'got-it', text: 'Got it',
          on: { click: function () { core.markDone(progress, view.dayKey); save(); renderToday(); } }
        }),
      el('button', {
        class: 'quiet', 'data-testid': 'spot', text: view.spotted ? 'I spotted it again (' + view.spotted + ')' : 'I spotted it somewhere',
        on: { click: function () { core.spot(progress, w.id); save(); renderToday(); } }
      }),
      // No phone number: WhatsApp opens with the word ready and she picks the chat herself.
      el('a', {
        class: 'button quiet', 'data-testid': 'use-it', target: '_blank', rel: 'noopener',
        href: 'https://wa.me/?text=' + encodeURIComponent(w.word + ': '), text: 'Use it in a message'
      }),
      el('button', {
        class: 'quiet', 'data-testid': 'to-quiz',
        text: view.quiz ? 'Quiz done: ' + view.quiz.score + ' of ' + view.quiz.total : 'Take the quiz',
        on: { click: function () { location.hash = '#quiz'; } }
      })
    ]);

    show([
      status,
      el('h1', { class: 'word', 'data-testid': 'word', text: w.word }),
      el('p', { class: 'say' }, [
        el('span', { text: w.say + ' · ' + w.type }),
        canSpeak ? el('button', { class: 'link', 'data-testid': 'speak', text: 'Listen', on: { click: function () { speak(w.word); } } }) : null
      ]),
      hebrew('p', 'he', w.he),
      el('p', { class: 'meaning', text: w.meaning }),
      exampleNode(w),
      el('p', { class: 'source', text: SOURCE_NAMES[w.source] || w.source }),
      w.note ? el('p', { class: 'note', text: w.note }) : null,
      actions
    ].filter(Boolean));
  }

  function renderQuiz() {
    var key = core.dayKey(new Date());
    if (!quizState || quizState.dayKey !== key) {
      quizState = { dayKey: key, questions: core.quizFor(words, key, config.start, progress), at: 0, score: 0, picked: null, open: false };
    }
    var s = quizState;

    if (s.at >= s.questions.length) {
      show([
        el('p', { class: 'status done', text: 'Quiz done' }),
        el('p', { class: 'score', 'data-testid': 'score', text: s.score + ' of ' + s.questions.length }),
        el('p', { class: 'meaning', text: days(core.streak(progress, key)) }),
        el('div', { class: 'actions' }, [
          el('button', { class: 'quiet', 'data-testid': 'again', text: 'Try again', on: { click: function () { quizState = null; renderQuiz(); } } })
        ])
      ]);
      return;
    }

    var q = s.questions[s.at];
    var fill = q.kind === 'fill';
    var toEnglish = q.kind === 'reverse' || q.kind === 'recall';
    var english = fill || toEnglish;
    // An older word: she tries to remember first, the options come when she asks for them.
    var hidden = q.kind === 'recall' && !s.open && s.picked === null;
    var options = q.options.map(function (text, i) {
      var cls = '';
      if (s.picked !== null) {
        if (i === q.answer) cls = 'right';
        else if (i === s.picked) cls = 'wrong';
      }
      var b = el('button', { class: cls, lang: english ? 'en' : 'he', 'data-testid': 'option', text: text });
      if (s.picked !== null) b.disabled = true;
      else b.addEventListener('click', function () {
        s.picked = i;
        if (i === q.answer) s.score++;
        core.recordAnswer(progress, q.wordId, i === q.answer, key);
        save();
        renderQuiz();
      });
      return b;
    });

    var feedback = null;
    if (s.picked !== null) {
      var last = s.at === s.questions.length - 1;
      feedback = el('div', { class: 'actions' }, [
        el('p', { 'data-testid': 'feedback', role: 'status', text: s.picked === q.answer ? 'Right.' : 'Not this time. The right one is marked.' }),
        el('button', {
          class: 'main', 'data-testid': 'next', text: last ? 'Finish' : 'Next',
          on: { click: function () {
            s.at++;
            s.picked = null;
            s.open = false;
            if (s.at >= s.questions.length) {
              core.recordQuiz(progress, key, s.score, s.questions.length);
              core.markDone(progress, key);
              save();
            }
            renderQuiz();
          } }
        })
      ]);
    }

    show([
      el('p', { class: 'status', text: 'Question ' + (s.at + 1) + ' of ' + s.questions.length }),
      el('h1', { class: 'question', 'data-testid': 'question', text: fill ? 'Which word is missing?' : toEnglish ? 'How do you say it in English?' : 'What does "' + q.word + '" mean?' }),
      fill ? el('p', { class: 'example', 'data-testid': 'prompt', text: q.prompt }) : null,
      toEnglish ? hebrew('p', 'he', q.prompt) : null,
      hidden ? el('p', { class: 'meaning', 'data-testid': 'hint', text: 'Say it to yourself first. It starts with "' + q.hint + '".' }) : null,
      hidden
        ? el('div', { class: 'actions' }, [el('button', { class: 'main', 'data-testid': 'reveal', text: 'Show the options', on: { click: function () { s.open = true; renderQuiz(); } } })])
        : el('div', { class: english ? 'options en' : 'options' }, options),
      feedback
    ].filter(Boolean));
  }

  function wordRow(item) {
    var w = item.word;
    var seen = progress.spotted[w.id] || 0;
    return el('li', {}, [
      el('details', {}, [
        el('summary', {}, [el('span', { class: 'w', text: w.word }), hebrew('span', 'h', w.he)]),
        el('p', { text: w.meaning }),
        el('p', { text: w.example }),
        seen ? el('p', { class: 'seen', text: 'Spotted ' + seen + (seen === 1 ? ' time' : ' times') }) : null
      ].filter(Boolean))
    ]);
  }

  function renderWords() {
    var key = core.dayKey(new Date());
    var all = core.history(words, key, config.start);
    var week = all.slice(0, 7);
    var earlier = all.slice(7);
    var nodes = [
      el('h2', { text: 'This week' }),
      el('ul', { class: 'list', 'data-testid': 'week' }, week.map(wordRow))
    ];
    if (earlier.length) {
      nodes.push(el('h2', { text: 'Earlier' }), el('ul', { class: 'list', 'data-testid': 'earlier' }, earlier.map(wordRow)));
    }
    show(nodes);
  }

  // ---- routing ------------------------------------------------------------

  var routes = { today: renderToday, quiz: renderQuiz, words: renderWords };

  function route() {
    var name = location.hash.replace('#', '');
    if (!routes[name]) name = 'today';
    document.querySelectorAll('nav a').forEach(function (a) {
      if (a.dataset.tab === name) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    routes[name]();
    screen.focus({ preventScroll: true });
  }

  function getJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }

  function start() {
    var data = host && host.words && host.config
      ? Promise.resolve([host.words, host.config])
      : Promise.all([getJson('words.json'), getJson('config.json')]);
    data.then(function (res) {
      words = res[0];
      config = res[1];
      progress = loadProgress();
      window.addEventListener('hashchange', route);
      // The word changes at midnight even if the page was left open.
      document.addEventListener('visibilitychange', function () { if (!document.hidden) route(); });
      route();
    }).catch(function () {
      show([el('p', { class: 'error', 'data-testid': 'error', text: 'The words could not be loaded. Check the connection and open the page again.' })]);
    });
    if ('serviceWorker' in navigator && !host) navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  start();
})();
