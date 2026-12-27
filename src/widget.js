// The Scriptable side of Word a Day: widgets, notifications, the progress file,
// and opening the web app inside Scriptable. Started by loader.js, which passes
// the downloaded files in `env`. Scriptable's own objects (ListWidget, Notification,
// FileManager, WebView, Script, config, args, Color, Font) are globals there.
'use strict';

var DIR = 'word-a-day';
var PROGRESS_FILE = 'progress.json';
var NOTE_PREFIX = 'word-';
var COLORS = {
  paper: ['#faf8f3', '#161513'],
  ink: ['#1c1b18', '#f1eee6'],
  soft: ['#66625a', '#a8a398'],
  wait: ['#9a5b00', '#e0a040'],
  done: ['#23643f', '#6fc08f']
};

function color(name) {
  var pair = COLORS[name];
  return Color.dynamic(new Color(pair[0]), new Color(pair[1]));
}

// ---- progress file --------------------------------------------------------

function progressPath() {
  var fm = FileManager.local();
  var dir = fm.joinPath(fm.documentsDirectory(), DIR);
  if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
  return fm.joinPath(dir, PROGRESS_FILE);
}

function readProgress(core) {
  var fm = FileManager.local();
  var path = progressPath();
  if (!fm.fileExists(path)) return core.newProgress();
  try {
    return core.normalizeProgress(JSON.parse(fm.readString(path)));
  } catch (e) {
    return core.newProgress();
  }
}

function writeProgress(progress) {
  FileManager.local().writeString(progressPath(), JSON.stringify(progress));
}

// ---- widgets --------------------------------------------------------------

function addLine(parent, text, font, colorName, opts) {
  var t = parent.addText(text);
  t.font = font;
  if (colorName) t.textColor = color(colorName);
  t.lineLimit = (opts && opts.lines) || 1;
  t.minimumScaleFactor = (opts && opts.shrink) || 0.6;
  if (opts && opts.right) t.rightAlignText();
  return t;
}

function statusText(view) {
  var streak = view.streak + (view.streak === 1 ? ' day' : ' days');
  if (view.done) return 'Got it · ' + streak;
  return view.streak > 0 ? "Today's word · " + streak : "Today's word";
}

function runUrl(query) {
  return 'scriptable:///run/' + encodeURIComponent(Script.name()) + (query ? '?' + query : '');
}

function nextMidnight(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 1, 0, 0);
}

function buildWidget(env, progress, now, family) {
  var view = env.core.today(env.words, env.config, progress, now);
  var word = view.word;
  var w = new ListWidget();
  w.refreshAfterDate = nextMidnight(now);
  w.url = runUrl('');

  if (family === 'accessoryInline') {
    addLine(w, word.word + ' · ' + word.he, Font.systemFont(14), null);
    return w;
  }
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    var n = addLine(w, String(view.streak), Font.boldSystemFont(20), null);
    n.centerAlignText();
    var d = addLine(w, view.streak === 1 ? 'day' : 'days', Font.systemFont(9), null);
    d.centerAlignText();
    return w;
  }
  if (family === 'accessoryRectangular') {
    w.addAccessoryWidgetBackground = true;
    addLine(w, word.word, Font.boldSystemFont(17), null);
    addLine(w, word.he, Font.systemFont(15), null, { right: true });
    addLine(w, view.done ? statusText(view) : word.meaning, Font.systemFont(11), null);
    return w;
  }

  var small = family === 'small';
  w.backgroundColor = color('paper');
  w.setPadding(14, 14, 14, 14);
  addLine(w, statusText(view), Font.mediumSystemFont(small ? 11 : 12), view.done ? 'done' : 'wait');
  w.addSpacer(small ? 6 : 8);
  addLine(w, word.word, new Font('Georgia-Bold', small ? 26 : 32), 'ink', { shrink: 0.4 });
  if (!small) addLine(w, word.say + ' · ' + word.type, Font.systemFont(12), 'soft');
  w.addSpacer(small ? 6 : 8);
  addLine(w, word.he, Font.systemFont(small ? 17 : 19), 'ink', { right: true, lines: small ? 2 : 1 });
  if (!small) {
    w.addSpacer(4);
    addLine(w, word.meaning, Font.systemFont(13), 'soft', { lines: 2, shrink: 0.8 });
  }
  if (family === 'large' || family === 'extraLarge') {
    w.addSpacer(10);
    addLine(w, word.example, new Font('Georgia', 16), 'ink', { lines: 3, shrink: 0.8 });
  }
  w.addSpacer();
  return w;
}

function errorWidget(message) {
  var w = new ListWidget();
  addLine(w, "Word a Day", Font.boldSystemFont(13), null);
  addLine(w, message, Font.systemFont(11), null, { lines: 4, shrink: 0.8 });
  return w;
}

// ---- notifications --------------------------------------------------------

// Replaces our own pending notifications with a fresh plan. Never touches other scripts'.
async function scheduleNotifications(env, progress, now) {
  var plan = env.core.notificationPlan(env.words, env.config, progress, now);
  var pending = await Notification.allPending();
  var old = pending
    .map(function (n) { return n.identifier; })
    .filter(function (id) { return typeof id === 'string' && id.indexOf(NOTE_PREFIX) === 0; });
  if (old.length) await Notification.removePending(old);
  for (var i = 0; i < plan.length; i++) {
    var item = plan[i];
    var n = new Notification();
    n.identifier = item.id;
    n.threadIdentifier = 'word-a-day';
    n.title = item.title;
    n.body = item.body;
    n.openURL = runUrl(item.slot === 'evening' ? 'go=quiz' : '');
    n.setTriggerDate(item.at);
    await n.schedule();
  }
  return plan.length;
}

// ---- the web app inside Scriptable ---------------------------------------

function inlineJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
}

// One self-contained page: the hosted index.html with its style and scripts put inline,
// plus a WordHost object carrying the words and progress. No network needed to open it.
function buildPage(env, progress, go) {
  var files = env.files;
  var host =
    '<script>window.WordHost={words:' + inlineJson(env.words) + ',config:' + inlineJson(env.config) +
    ',progress:' + inlineJson(progress) + ',save:function(p){window.__wordProgress=JSON.stringify(p);' +
    'try{localStorage.setItem("word-host-progress",window.__wordProgress)}catch(e){}' +
    'if(typeof completion==="function"){try{completion(window.__wordProgress)}catch(e){}}}};' +
    'window.__wordProgress=null;' + (go ? 'location.hash="#' + go + '";' : '') + '</script>';
  var html = files['index.html'];
  html = html.replace(/<link rel="(?:manifest|icon)"[^>]*>/g, '');
  html = html.replace('<link rel="stylesheet" href="style.css">', function () { return '<style>' + files['style.css'] + '</style>'; });
  html = html.replace('<script src="src/core.js"></script>', function () { return host + '<script>' + files['src/core.js'] + '</script>'; });
  html = html.replace('<script src="app.js"></script>', function () { return '<script>' + files['app.js'] + '</script>'; });
  return html;
}

function takeProgress(core, json, fallback) {
  if (typeof json !== 'string' || !json) return fallback;
  try {
    return core.normalizeProgress(JSON.parse(json));
  } catch (e) {
    return fallback;
  }
}

// Writes the session's progress without dropping what a widget run or another
// session wrote to the file in the meantime.
function saveMerged(core, session) {
  var merged = core.mergeProgress(readProgress(core), session);
  writeProgress(merged);
  return merged;
}

async function openApp(env, progress, go) {
  var core = env.core;
  var wv = new WebView();
  await wv.loadHTML(buildPage(env, progress, go), env.base);
  var closed = false;
  var latest = progress;
  var lastJson = '';

  // Save on every change while the screen is open. Each wait ends when the page saves.
  // Anything else (an empty answer, an error) means this route does not work on this
  // phone, so it stops and the read after closing does the saving.
  (async function () {
    try {
      while (!closed) {
        var json = await wv.evaluateJavaScript('null', true);
        if (closed || typeof json !== 'string' || !json || json === lastJson) break;
        lastJson = json;
        latest = takeProgress(core, json, latest);
        saveMerged(core, latest);
      }
    } catch (e) { /* not supported, or the view went away */ }
  })();

  if (env.state) env.state.shown = true;
  await wv.present(true);
  closed = true;
  try {
    var last = await wv.evaluateJavaScript('window.__wordProgress', false);
    latest = takeProgress(core, last, latest);
  } catch (e) { /* keep what was saved while it was open */ }
  return saveMerged(core, latest);
}

// ---- entry point ----------------------------------------------------------

function stamp(now) {
  return now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate() + ' ' + now.getHours() + ':' + now.getMinutes();
}

// env.now is only set by tests: a Date, or a function that returns one.
function clock(env) {
  if (typeof env.now === 'function') return env.now();
  return env.now || new Date();
}

// Plans notifications and notes it in the log. A widget is redrawn many times a day, so it
// only plans (and only writes the file) when something that changes the plan has changed.
async function plan(env, progress, now, where, force) {
  var key = env.core.dayKey(now);
  var t = env.config.times;
  var planKey = [
    key, progress.done[key] ? 'done' : 'open', progress.quietUntil || '',
    env.words.length, t.morning, t.noon, t.evening, env.config.start
  ].join('|');
  if (!force && progress.planKey === planKey) return false;
  var note;
  try {
    note = 'notifications=' + (await scheduleNotifications(env, progress, now));
    progress.planKey = planKey;
  } catch (e) {
    note = 'notifications failed: ' + (e && e.message ? e.message : e);
    if (progress.planFailed === planKey) return false;
    progress.planFailed = planKey;
  }
  env.core.addLog(progress, stamp(now), where + ' ' + note);
  return true;
}

// env: { core, words, config, files, base, state?, now? }
async function run(env) {
  var core = env.core;
  var now = clock(env);
  var progress = readProgress(core);

  if (config.runsInWidget) {
    // Draw first: if iOS cuts the run short, the word is already on the screen.
    Script.setWidget(buildWidget(env, progress, now, config.widgetFamily));
    if (env.state) env.state.shown = true;
    if (await plan(env, progress, now, 'widget:' + config.widgetFamily, false)) saveMerged(core, progress);
    Script.complete();
    return progress;
  }

  await plan(env, progress, now, 'app', true);
  writeProgress(progress);
  var go = (args.queryParameters && args.queryParameters.go) || '';
  progress = await openApp(env, progress, go === 'quiz' || go === 'words' ? go : '');
  // The visit may have crossed 09:00 or midnight, and the evening text depends on "got it".
  now = clock(env);
  await plan(env, progress, now, 'app-after', true);
  progress = saveMerged(core, progress);
  Script.setWidget(buildWidget(env, progress, now, 'medium'));
  Script.complete();
  return progress;
}

module.exports = {
  run: run, buildWidget: buildWidget, errorWidget: errorWidget, buildPage: buildPage,
  scheduleNotifications: scheduleNotifications, readProgress: readProgress, writeProgress: writeProgress,
  statusText: statusText, nextMidnight: nextMidnight
};
