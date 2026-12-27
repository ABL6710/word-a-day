# Word a Day

Personal project, not related to anyone's work: never push, open PRs, or post anything about it to a work
system. It lives only here and on the owner's personal GitHub. Free tools only.

## Commands

- All unit tests: `npm test` (sets `TZ=Asia/Jerusalem`; the date tests need it)
- One file: `TZ=Asia/Jerusalem node --test tests/core.test.js`
- Browser tests (iPhone-size WebKit + Pixel-size Chromium): `npm run test:web`
- One browser test: `npx playwright test -g "T-31"`
- Look at the app: `npm run serve`, then http://127.0.0.1:8123/

Run both test commands before every commit. Never push without the owner's OK.

## Rules that the code cannot tell you

- The repo is public (GitHub Pages). No surname, address, phone or other private details about her anywhere.
- `words.json`: no invented quotes. A series or movie example is our own sentence in that show's style, never
  presented as a real line, no character names. Hebrew is short and the way an Israeli says it. Every 7th word
  has source `daily-life` or `food-science`. `match` is the exact piece of `example` that gets hidden in the midday
  notification. New words are appended; never reorder or delete, because the word of the day is picked by position.
- The owner reviews every new batch of words before it is pushed.
- `loader.js` is the only file that lives on her phone and cannot be updated remotely. Changing it means
  pasting it again on her phone, so avoid it.
- `src/core.js`, `src/widget.js` and `app.js` run in Scriptable's JavaScriptCore and in a web view: plain
  scripts, no imports, no build step, no npm packages at run time.
- A push to `main` is published by GitHub Actions only if the tests pass, and reaches her phone within
  6 hours (Pages source must stay "GitHub Actions", never "Deploy from a branch").
- Add words before the list has been shown once in full (194 words, so about 2027-07-12); after the list
  wraps, adding words changes which word past days map to.
- If `loader.js` on her phone has `PINS` set, any change to `src/core.js`, `src/widget.js`, `app.js`,
  `index.html` or `style.css` is refused by her phone until the loader is pasted again with new pins
  (`node tools/pins.js`). Word and config changes are not affected.
- What is proven on a real iPhone and what is not: `docs/scriptable-facts.md`. `tests/fake-scriptable.js`
  only stands in for Scriptable; it does not prove how the real app behaves.
