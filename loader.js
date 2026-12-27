// Word a Day. Paste this whole file into a new script in the Scriptable app, name it "Word".
// It downloads the code and the word list, keeps the last working copy on the phone, and runs it.
// Nothing here needs to change when words are added.

const BASE = 'https://abl6710.github.io/word-a-day/';
const FILES = ['src/core.js', 'src/widget.js', 'words.json', 'config.json', 'index.html', 'style.css', 'app.js'];
const WIDGET_CHECK_HOURS = 6;
// Optional lock. null: every file updates by itself. To lock the code so that only words.json and
// config.json can change without pasting this file again, replace null with the line printed by
// `node tools/pins.js` on the computer.
const PINS = null;

const fm = FileManager.local();
const root = fm.joinPath(fm.documentsDirectory(), 'word-a-day');
const goodFile = fm.joinPath(root, 'good.json');
const nextFile = fm.joinPath(root, 'next.json');
const checkedFile = fm.joinPath(root, 'checked.txt');
if (!fm.fileExists(root)) fm.createDirectory(root, true);

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const errorText = (e) => (e && e.message ? e.message : String(e));

// SHA-256 of a text, as hex. Only used when PINS is set.
function sha256(text) {
  const bytes = unescape(encodeURIComponent(text)).split('').map((c) => c.charCodeAt(0));
  const K = [];
  const H = [];
  const isPrime = (n) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
  const frac = (x) => ((x - Math.floor(x)) * 4294967296) | 0;
  for (let n = 2; K.length < 64; n++) {
    if (!isPrime(n)) continue;
    if (H.length < 8) H.push(frac(Math.sqrt(n)));
    K.push(frac(Math.cbrt(n)));
  }
  const bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bits >>> (i * 8)) & 255);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  const w = new Array(64);
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

// With a lock, every copy is checked before it may run: a fresh download and a copy saved earlier alike.
function matchesLock(set) {
  return !PINS || Object.keys(PINS).every((f) => sha256(set[f]) === PINS[f]);
}

// A saved set is one file written in one step, so it is never half old and half new.
function readSet(path) {
  if (!fm.fileExists(path)) return null;
  try {
    const set = JSON.parse(fm.readString(path));
    if (!FILES.every((f) => typeof set[f] === 'string' && set[f].length > 0)) return null;
    return matchesLock(set) ? set : null;
  } catch (e) {
    return null;
  }
}

function sameSet(a, b) {
  return !!a && !!b && FILES.every((f) => a[f] === b[f]);
}

async function downloadOne(file) {
  const req = new Request(BASE + file + '?t=' + Date.now());
  req.timeoutInterval = 10;
  const text = await req.loadString();
  const status = req.response && req.response.statusCode;
  if (status !== 200 || !text || text.length < 20) throw new Error(file + ' ' + status);
  if (file.endsWith('.json')) JSON.parse(text);
  return text;
}

// All files or nothing.
async function download() {
  const texts = await Promise.all(FILES.map(downloadOne));
  const set = {};
  FILES.forEach((f, i) => { set[f] = texts[i]; });
  if (!matchesLock(set)) throw new Error('the code does not match the lock');
  return set;
}

function checkDue() {
  if (!fm.fileExists(checkedFile)) return true;
  const last = Number(fm.readString(checkedFile));
  return !(Date.now() - last < WIDGET_CHECK_HOURS * 3600000);
}

// Fetches a new set and stores it as "next". It is only trusted after it has run once without an error.
async function fetchNext(good) {
  fm.writeString(checkedFile, String(Date.now()));
  try {
    const set = await download();
    if (sameSet(set, good)) return null;
    fm.writeString(nextFile, JSON.stringify(set));
    return set;
  } catch (e) {
    return null;
  }
}

async function loadModule(code) {
  const module = { exports: {} };
  await new AsyncFunction('module', 'exports', code)(module, module.exports);
  return module.exports;
}

// state.shown becomes true once something is on the screen, so a later error
// does not make the saved copy draw a second time.
async function runSet(set, state) {
  const core = await loadModule(set['src/core.js']);
  const widget = await loadModule(set['src/widget.js']);
  await widget.run({
    core: core,
    words: JSON.parse(set['words.json']),
    config: JSON.parse(set['config.json']),
    files: set,
    base: BASE,
    state: state
  });
}

function showProblem(message) {
  const w = new ListWidget();
  w.addText("Word a Day").font = Font.boldSystemFont(13);
  w.addText(message).font = Font.systemFont(11);
  if (config.runsInWidget) Script.setWidget(w);
  else w.presentSmall();
  Script.complete();
}

const inWidget = config.runsInWidget;
const state = { shown: false };
const good = readSet(goodFile);
let next = readSet(nextFile);
let problem = 'Open this once with an internet connection to download the words.';

// In the app, and the very first time, look for a new version before drawing.
// In a widget that already has a copy, draw first and look afterwards.
if (!inWidget || (!good && !next)) next = (await fetchNext(good)) || next;

let ran = false;
if (next && !sameSet(next, good)) {
  try {
    await runSet(next, state);
    fm.writeString(goodFile, JSON.stringify(next));
    ran = true;
  } catch (e) {
    problem = 'The new version did not run: ' + errorText(e);
  }
}
if (fm.fileExists(nextFile)) fm.remove(nextFile);

if (!ran && !state.shown && good) {
  try {
    await runSet(good, state);
    ran = true;
  } catch (e) {
    problem = 'Something went wrong: ' + errorText(e);
  }
}
if (!ran && !state.shown) showProblem(problem);

if (inWidget && (good || ran) && checkDue()) await fetchNext(readSet(goodFile));
