// A small stand-in for the Scriptable app's objects, so widget.js and loader.js can run in Node.
// It records what the code did. It proves our logic, not how the real app behaves.
function install(options = {}) {
  const state = {
    files: new Map(),          // path -> string, directories as path -> null
    pending: [],               // scheduled notifications
    removed: [],
    widget: null,
    completed: false,
    presented: [],             // WebViews shown
    requests: [],
    callbackCalls: 0,
    network: options.network || (() => { throw new Error('offline'); }),
    onPresent: options.onPresent || (() => null)
  };

  class Color {
    constructor(hex) { this.hex = hex; }
    static dynamic(light, dark) { return { light: light.hex, dark: dark.hex }; }
  }
  class Font {
    constructor(name, size) { this.name = name; this.size = size; }
    static systemFont(size) { return new Font('system', size); }
    static boldSystemFont(size) { return new Font('system-bold', size); }
    static mediumSystemFont(size) { return new Font('system-medium', size); }
  }
  class WidgetText {
    constructor(text) { this.text = text; this.align = 'left'; }
    rightAlignText() { this.align = 'right'; }
    centerAlignText() { this.align = 'center'; }
    leftAlignText() { this.align = 'left'; }
  }
  class ListWidget {
    constructor() { this.items = []; this.padding = null; }
    addText(text) { const t = new WidgetText(text); this.items.push(t); return t; }
    addSpacer(n) { this.items.push({ spacer: n === undefined ? 'flex' : n }); }
    setPadding(a, b, c, d) { this.padding = [a, b, c, d]; }
    presentSmall() { state.presented.push(this); return Promise.resolve(); }
    get texts() { return this.items.filter((i) => i instanceof WidgetText); }
  }
  class Notification {
    setTriggerDate(date) { this.at = date; }
    async schedule() {
      state.pending = state.pending.filter((n) => n.identifier !== this.identifier);
      state.pending.push(this);
    }
    static async allPending() { return state.pending.slice(); }
    static async removePending(ids) {
      state.removed.push(...ids);
      state.pending = state.pending.filter((n) => !ids.includes(n.identifier));
    }
    static async removeAllPending() { throw new Error('must never be called: it wipes other scripts too'); }
  }
  const fm = {
    documentsDirectory: () => '/docs',
    joinPath: (a, b) => a + '/' + b,
    fileExists: (p) => state.files.has(p),
    createDirectory: (p) => { state.files.set(p, null); },
    readString: (p) => {
      if (!state.files.has(p) || state.files.get(p) === null) throw new Error('no file ' + p);
      return state.files.get(p);
    },
    writeString: (p, text) => { state.files.set(p, text); },
    remove: (p) => { state.files.delete(p); }
  };
  class Request {
    constructor(url) { this.url = url; this.response = null; }
    async loadString() {
      state.requests.push(this.url);
      const res = await state.network(this.url.split('?')[0]);
      this.response = { statusCode: res.status === undefined ? 200 : res.status };
      return res.body;
    }
  }
  class WebView {
    async loadHTML(html, base) { this.html = html; this.base = base; }
    async present(full) {
      state.presented.push(this);
      this.result = await state.onPresent(this);
      this.dismissed = true;
    }
    evaluateJavaScript(js, useCallback) {
      if (useCallback) {
        state.callbackCalls++;
        if (options.onCallback) return Promise.resolve(options.onCallback(state.callbackCalls));
        return new Promise(() => {}); // by default the page never calls back
      }
      return Promise.resolve(this.result === undefined ? null : this.result);
    }
  }

  Object.assign(globalThis, {
    Color, Font, ListWidget, Notification, Request, WebView,
    FileManager: { local: () => fm, iCloud: () => { throw new Error('iCloud is not used'); } },
    Script: {
      name: () => options.scriptName || 'Word',
      setWidget: (w) => { state.widget = w; },
      complete: () => { state.completed = true; }
    },
    config: { runsInWidget: false, runsInApp: true, widgetFamily: null, ...(options.config || {}) },
    args: { queryParameters: {}, widgetParameter: null, ...(options.args || {}) }
  });
  return state;
}

module.exports = { install };
