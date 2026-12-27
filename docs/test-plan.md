# Test plan

Status: written with the code, 2026-12-27. Results below are filled in as tests are run. Automatic tests run with `npm test` and `npm run test:web`,
and on every push in GitHub Actions. Manual tests are marked with who runs them.

## Automatic

| Tests | File | What they prove |
|---|---|---|
| T-1 to T-12e | `tests/core.test.js` | Day and midnight on Israel time, year end, leap day, clock changes; word of the day; streak with the weekly skip day; quiz picks and options; hidden-word sentence; notification plan and texts; quiet week; history and recap; progress file repair; best quiz score kept; merging two copies of the progress |
| T-13 to T-18c | `tests/words.test.js` | Every word has all fields, no duplicates, Hebrew is Hebrew, meaning does not contain the word, the example holds the word exactly once, no quote marks, sources rotate, every 7th is a daily-life or food-science day, every quiz has 4 different options |
| T-19 to T-26g | `tests/widget.test.js` | Each widget size shows the word and right-aligned Hebrew; amber before and green after "got it"; lock screen rules; refresh after midnight; 21 notifications, old ones replaced, other scripts' untouched; progress file; widget run; app run saves what she did; the page given to the phone is self-contained; the save loop cannot spin; a visit does not wipe a widget's write; a visit crossing 09:00 or midnight plans from its end |
| T-27L to T-34L | `tests/widget.test.js` | Loader: first run, no connection, a widget draws first and fetches after, broken or half download keeps the good copy, no second screen after a late failure, damaged saved copy ignored, update check at most every 6 hours even when the network fails, locked mode refuses changed code and still takes new words, the loader's SHA-256 is correct |
| T-27 to T-39 | `tests/web.spec.js` | In iPhone-size WebKit and Pixel-size Chromium: today's card, date changes, "Got it" and streak kept after reload, "spotted" count, quiz right and wrong, words screen, dark mode, nothing wider than the screen, load error message, works offline, every word fits, the phone page works with no network |

Limit: the widget and loader tests run against a stand-in for Scriptable. They prove our logic, not the real app.

## Manual, by Claude

| # | Test | Result |
|---|---|---|
| C-1 | Look at the screenshots in `test-results/screens/` | 2026-12-27 PASS for iPhone size: today, today done, quiz, fill-in quiz, words, dark, install. Pixel size not looked at by eye (covered by the automatic layout tests only) |
| C-2 | Click through the live site in Chrome at iPhone size (390x844): Listen, Got it, I spotted it, quiz with a wrong answer, Finish, Words | 2026-12-27 PASS. Found and fixed: quiz had one question on day one (now two), buttons jumped after Got it (now stays), console 404 for the site icon (icon added), keyboard focus lost after a tap (kept). Each has a test: T-7b, T-35b, T-35c |
| C-3 | Accessibility and contrast | 2026-12-27 PASS. Lighthouse mobile: Accessibility 100, Best Practices 96 (the icon 404, since fixed). SEO 50 is on purpose (page is marked no-index). Text contrast 5.1 or higher in light and dark |
| C-4 | Read all words: Hebrew, meaning, example, level | 2026-12-27 first 60: read once + independent checker, 14 fixes applied. New 120: independent checker, fixes applied (see git log). No native Hebrew speaker has reviewed them; the owner chose to skip his review |
| C-5 | Design check against Gokhan's ten rules (as listed in the Sulat write-up; the original X post could not be opened) | 2026-12-27 PASS after one fix. 1 stripe: none. 2 extra text: none found. 3 dialogs: none. 4 plain names: yes. 5 invented numbers: none. 6 badges: none, status is text. 7 nothing moves: FAILED (buttons jumped after Got it), fixed. 8 whole row opens: yes, on Words. 9 real products: compared with the widget vocabulary apps. 10 skeletons: none needed |

## Manual, by the owner

| # | Step | Expected | Result |
|---|---|---|---|
| A-1 | Read the words in `words.json`, mainly the Hebrew | Every translation is how you would say it to her | Skipped by the owner's decision, 2026-12-27 |
| A-2 | Open the web app on the Pixel | Today's word, quiz and words screens work | |

## Manual, on her iPhone (about 20 minutes)

Planned for 2026-12-31. Open https://abl6710.github.io/word-a-day/install.html in Safari on her phone; it has a Copy
button for each script.

Part 1, proof (before the real install). Paste `proof.js` into Scriptable as "Proof".

| # | Step | Expected | Result |
|---|---|---|---|
| M-1 | Run "Proof" in the app, tap the button twice, close the screen | Results list shows: File written OK, Notification from the app OK, Running downloaded code OK, taps after closing = 2 | |
| M-2 | Read the line "Taps reported while open" | `1,2` (if `none`, only the after-closing route works; that is still enough) | |
| M-3 | Wait one minute | A notification "Proof: sent from the app" with `rinse · לשטוף` arrives | |
| M-4 | Add "Proof" as a small home screen widget | Shows *rinse*, *לשטוף* on the right side, `file OK <time>`, `note OK` | |
| M-5 | Wait two minutes | A notification "Proof: sent from the widget" arrives (if not, see row 9 in `scriptable-facts.md`) | |
| M-6 | Add "Proof" as a rectangular lock screen widget | *rinse* and *לשטוף* readable, Hebrew not cut or reversed | |

Part 2, the real thing. Follow the README install steps.

| # | Step | Expected | Result |
|---|---|---|---|
| M-7 | Run "Word" in the app with internet | The word screen opens with today's word, Hebrew, meaning, example | |
| M-8 | Tap *Listen* | The word is spoken (if there is no Listen button, row 16 failed) | |
| M-9 | Add the small or medium home widget and the rectangular lock screen widget | Both show the same word as the app, status line is amber "Today's word" | |
| M-10 | Tap the home widget, tap *Got it*, close, wait up to a few minutes | App shows "Got it · 1 day in a row"; the widget turns green with "Got it · 1 day" | |
| M-11 | Tap the widget, *Quiz*, answer all, *Finish*, close, open again | "Quiz done: n of 4" is still shown | |
| M-11b | Tap the widget, tap *I spotted it somewhere*, then swipe up to the home screen without Close; open again | The spotted count is still there | |
| M-12 | Turn on airplane mode, tap the widget | The app still opens with today's word | |
| M-13 | Check Settings > Notifications > Scriptable is allowed | Next notification arrives at 09:00, 14:00 or 20:30, whichever is next | |

First week:

| # | Step | Expected | Result |
|---|---|---|---|
| M-14 | Day 2 morning: look at the widget | A new word, amber status with "1 day" | |
| M-15 | Day 7: ask her | Three notifications arrived every day; streak number is right | |

Added 2026-12-27, to check on her iPhone after the install:

| # | Step | Expected | Result |
|---|---|---|---|
| M-16 | In the app, tap "Use it in a message" | WhatsApp opens with the word and a colon typed, and asks which chat | |
| M-17 | Day 8 or later: open the quiz | A question "How do you say it in English?" shows the Hebrew, a first-letter hint and "Show the options" | |
