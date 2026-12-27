// Proof script for her iPhone. Paste into a new Scriptable script named "Proof".
// It checks the few things that could not be tested without an iPhone.
// 1) Run it once in the app and follow the screen.  2) Add it as a small home widget
// and as a rectangular lock screen widget, wait a minute, and read what each shows.
// It needs no internet and can be deleted afterwards.

const fm = FileManager.local();
const file = fm.joinPath(fm.documentsDirectory(), 'word-proof.json');
const read = () => (fm.fileExists(file) ? JSON.parse(fm.readString(file)) : {});
const save = (data) => fm.writeString(file, JSON.stringify(data));
const hhmm = (d) => d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');

async function tryNotification(id, title, seconds) {
  try {
    const n = new Notification();
    n.identifier = id;
    n.title = title;
    n.body = 'rinse · לשטוף';
    n.setTriggerDate(new Date(Date.now() + seconds * 1000));
    await n.schedule();
    const pending = await Notification.allPending();
    return pending.some((p) => p.identifier === id) ? 'OK' : 'NOT PENDING';
  } catch (e) {
    return 'FAIL ' + e.message;
  }
}

if (config.runsInWidget) {
  const data = read();
  const fromApp = data.app ? 'OK ' + data.app : 'NO FILE';
  const note = await tryNotification('word-proof-widget', 'Proof: sent from the widget', 90);
  data.widget = hhmm(new Date()) + ' ' + config.widgetFamily + ' note=' + note;
  save(data);
  const w = new ListWidget();
  if (config.runsInAccessoryWidget) w.addAccessoryWidgetBackground = true;
  w.addText('rinse').font = Font.boldSystemFont(15);
  const he = w.addText('לשטוף');
  he.font = Font.systemFont(15);
  he.rightAlignText();
  const lines = ['file ' + fromApp, 'note ' + note, 'at ' + hhmm(new Date())];
  for (const line of lines) w.addText(line).font = Font.systemFont(9);
  Script.setWidget(w);
  Script.complete();
} else {
  const results = [];
  const data = read();
  results.push('Widget ran earlier: ' + (data.widget || 'not yet'));
  data.app = hhmm(new Date());
  save(data);
  results.push('File written: ' + (read().app === data.app ? 'OK' : 'FAIL'));
  results.push('Notification from the app (arrives in 1 minute): ' + (await tryNotification('word-proof-app', 'Proof: sent from the app', 60)));

  let code = 'FAIL';
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const module = { exports: {} };
    await new AsyncFunction('module', 'module.exports = { n: 6 * 7 };')(module);
    code = module.exports.n === 42 ? 'OK' : 'FAIL';
  } catch (e) {
    code = 'FAIL ' + e.message;
  }
  results.push('Running downloaded code: ' + code);

  const html = '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<body style="font: 20px system-ui; padding: 24px">' +
    '<p>Tap the button twice, then close this screen (Close, top left).</p>' +
    '<p dir="rtl" lang="he" style="font-size: 28px">לשטוף</p>' +
    '<button id="b" style="font: inherit; padding: 16px">Tap me</button><p id="s"></p>' +
    '<p id="v"></p><script>var taps = 0; window.__taps = 0;' +
    'document.getElementById("v").textContent = "Voice in page: " + ("speechSynthesis" in window ? "yes" : "no");' +
    'document.getElementById("b").onclick = function () { taps++; window.__taps = taps;' +
    'document.getElementById("s").textContent = "Taps: " + taps;' +
    'if (typeof completion === "function") { try { completion(taps); } catch (e) {} } };</script>';
  const wv = new WebView();
  await wv.loadHTML(html);
  let live = [];
  let open = true;
  (async () => {
    try {
      while (open && live.length < 5) {
        const got = await wv.evaluateJavaScript('null', true);
        if (typeof got !== 'number') { live.push('stopped: got ' + JSON.stringify(got)); break; }
        live.push(got);
      }
    } catch (e) {
      live.push('stopped: ' + e.message);
    }
  })();
  await wv.present(true);
  open = false;
  let after = 'FAIL';
  try {
    after = String(await wv.evaluateJavaScript('window.__taps', false));
  } catch (e) {
    after = 'FAIL ' + e.message;
  }
  results.push('Taps reported while open (want 1,2): ' + (live.join(',') || 'none'));
  results.push('Taps read after closing (want 2): ' + after);

  const alert = new Alert();
  alert.title = 'Proof results';
  alert.message = results.join('\n\n');
  alert.addAction('Copy');
  alert.addCancelAction('Close');
  if ((await alert.present()) === 0) Pasteboard.copy(results.join('\n'));
  Script.complete();
}
