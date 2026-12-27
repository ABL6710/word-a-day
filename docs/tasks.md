# Tasks

Each task ends with a check that says pass or fail. Order matters: each builds on the one before.

| # | Task | Check |
|---|---|---|
| 1 | Scriptable facts confirmed from documentation (`docs/scriptable-facts.md`) | Every design assumption marked documented / community / unverified |
| 2 | `src/core.js`: day, word of the day, streak, quiz, notification plan | `npm test` (core tests T-1..T-12) |
| 3 | `words.json`: first 60 words | `npm test` (word tests T-13..T-18) + checker agent + the owner's review |
| 4 | `src/widget.js` + `loader.js`: widgets, notifications, progress file | `npm test` (widget tests T-19..T-26) |
| 5 | Web app: today, quiz, history, recap | `npm run test:web` (T-27..T-35) + manual look in Chrome |
| 6 | Proof script for her iPhone (`proof.js`) + install checklist in README | The owner runs M-1..M-10 on her phone |
| 7 | Reviews: `/simplify`, code review, security review | No open must-fix findings |
| 8 | GitHub repo, Pages, Actions (only after the owner's OK) | Actions run green, Pages URL loads |
| 9 | First-week check on her phone | M-11, M-12 |
