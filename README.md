# Word a Day

One English word a day, on the home screen and lock screen of an iPhone. Made for one person.

Each day shows a word, how to say it, the Hebrew, a short meaning and an example. Three notifications a day
(09:00 the word, 14:00 a sentence with the word hidden, 20:30 a short quiz), a streak that forgives one missed
day a week, and a quiz that brings back the words from 1, 3 and 7 days ago.

## How it is built

| Part | File | Where it runs |
|---|---|---|
| Words | `words.json` | Downloaded by the phone |
| Settings (start date, notification times) | `config.json` | Downloaded by the phone |
| Logic (word of the day, streak, quiz, notification plan) | `src/core.js` | Phone and browser |
| Widgets, notifications, progress file | `src/widget.js` | The free Scriptable app |
| Loader, pasted once | `loader.js` | The free Scriptable app |
| Today, quiz and words screens | `index.html`, `app.js`, `style.css` | Inside Scriptable, or any browser |

Everything is free: Scriptable from the App Store, GitHub Pages for hosting. No account, no server.

## Install on the iPhone (once)

The same steps, with a Copy button for each script, are at https://abl6710.github.io/word-a-day/install.html
(open it in Safari on the phone).

1. Install **Scriptable** from the App Store.
2. Open Scriptable, tap **+**, paste the whole of `loader.js`, name the script **Word**.
3. Run it once with internet. Allow notifications when asked. The word screen opens.
4. Home screen: long-press, **+**, Scriptable, pick the small or medium size, then long-press the new widget,
   **Edit Widget**, Script: **Word**, When Interacting: **Run Script**.
5. Lock screen: long-press the lock screen, **Customize**, add the Scriptable rectangular widget, tap it, Script: **Word**.

Then run the checks in `docs/test-plan.md` (M-7 to M-13).

## Two ways to run the loader

The loader runs code it downloads from this repo's site. Whoever can push to this repo decides what runs in
Scriptable on her phone, so the GitHub account must have two-step login turned on.

| | Open (default, `PINS = null`) | Locked (`PINS` set) |
|---|---|---|
| New words and times | Arrive by themselves | Arrive by themselves |
| Code fixes | Arrive by themselves | Need the loader pasted again on her phone |
| If the GitHub account were taken over | New code would run on her phone | Changed code is refused; only words could change |

To lock: run `node tools/pins.js`, replace the `const PINS = null;` line in `loader.js` with the printed line,
and paste the loader on her phone. A sensible path is open for the first weeks while things settle, then locked.

## Add or change words

Append to `words.json` (never reorder: the word of the day is picked by position), run the tests, push to
`main`. GitHub Actions publishes the site only if the tests pass. Her phone picks the change up within
6 hours, or at once when she opens the app.

## Change the times, or pause

Edit `times` in `config.json`. To pause notifications, set `quietUntil` (a date) in her progress file, or
turn off Scriptable's notifications in iOS Settings.

## Test

```
npm install
npx playwright install webkit chromium
npm test            # logic, words, widgets, loader
npm run test:web    # the web app on iPhone-size and Pixel-size browsers
```

What is proven only on a real iPhone is listed in `docs/scriptable-facts.md`.
