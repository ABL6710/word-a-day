# Scriptable: what we rely on, and how sure we are

Read from the official reference (https://scriptable.app/docs/reference/) on 2026-12-27. The old address
`docs.scriptable.app` no longer works. "Proof" means `proof.js` run on her iPhone; fill in the last column then.

| # | What the design relies on | Status | Proven on her phone |
|---|---|---|---|
| 1 | Widget sizes come from `config.widgetFamily`: `small`, `medium`, `large`, `accessoryRectangular`, `accessoryInline`, `accessoryCircular` | Documented | |
| 2 | Lock screen widgets ignore custom colours; `addAccessoryWidgetBackground` gives the standard background; inline shows one text | Documented | |
| 3 | `rightAlignText()` aligns a text that sits directly in the widget (not inside a stack) | Documented | |
| 4 | Hebrew shows correctly and right-aligned in home and lock screen widgets | Not documented | |
| 5 | `widget.refreshAfterDate` is the earliest refresh time, not a promise; there is no "refresh now" call | Documented | |
| 6 | `widget.url` is opened on tap; `scriptable:///run/<name>` runs a script | Documented | |
| 7 | `?go=quiz` on that address arrives in `args.queryParameters` | Inferred from the docs | |
| 8 | Notifications: `identifier`, `setTriggerDate`, `schedule`, `Notification.allPending`, `removePending`; same identifier replaces | Documented | |
| 9 | Notifications can be scheduled while running as a widget | Not documented | |
| 10 | iOS keeps at most 64 pending notifications per app (we use 21) | Community | |
| 11 | A file in `FileManager.local().documentsDirectory()` written in the app is readable by the widget | Community | |
| 12 | Downloaded code runs through the `AsyncFunction` constructor | Community | |
| 13 | `WebView.loadHTML`, `present`, `evaluateJavaScript(js, false)` returns the last value | Documented | |
| 14 | `evaluateJavaScript` still works after the web view was closed | Not documented | |
| 15 | `evaluateJavaScript(js, true)` + `completion(value)` can be used again and again while the view is open | Not documented | |
| 17 | `localStorage` inside the web view is kept between visits (same base address) | Not documented | |
| 16 | `speechSynthesis` works inside the web view (the Listen button hides itself if not) | Not documented | |

## What we do if a row fails

- 4: use spacers for alignment, or show Hebrew only on the home widget.
- 9: notifications are also planned on every in-app run, 7 days ahead. If the widget cannot do it, add a daily
  Shortcuts automation "Run script Word" so the plan is topped up without her opening anything.
- 11: move the progress file to `FileManager.iCloud()`.
- 14 and 15: the code uses both routes. With only 14 working, progress is saved when she closes the screen
  with Close; if she swipes away instead, the page's own storage keeps it for the next visit (row 17). With
  only 15 working, every tap is saved at once. If neither works, build the quiz with Scriptable's own
  screens (`UITable`, `Alert`).
- 17: without it, a visit that ends by swiping away (and only row 14 working) loses that visit's taps.
- 16: nothing needed; or use Scriptable's `Speech.speak` through a second button.

Not yet proven on her iPhone: the widget asks for the font `Futura-Bold` by name (`new Font(...)` in `src/widget.js`). If the word shows in a plain system font instead, the name was not accepted; the widget still works.

Not yet proven on her iPhone: the "Use it in a message" link (`https://wa.me/?text=...`, opened in a new window) from inside the Scriptable web view. If a tap does nothing there, the fallback is to hand the link to the script and open it with `Safari.open`.
