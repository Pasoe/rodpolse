# Testing bingo

## The live Game is off limits

The real Firestore holds the live Game. Opening a Card page publishes that device's own Ticks as the Player's Score, which can wipe a real Score, and the Boss page's buttons change the live Game. Test against the fake Firestore. Reading live data is fine (see [Seeding](#seeding-from-the-live-game)).

## Local test server

```
python bingo/_dev/serve.py            # http://127.0.0.1:8710/bingo/
```

It serves the working copy, so a reload picks up edits, with two swaps:

- Every `.js` file that loads the Firebase SDK from gstatic loads the fake from `bingo/_dev/fake-firebase/` instead.
- `game.json`, while it exists, gets test passwords: `test` for Players and `boss` for the Boss page.

When a phase changes what these swaps patch (phase 2 replaces both passwords and adds Firebase Auth), update `serve.py` in the same change. `--root <folder>` serves another tree holding `bingo/`, for [comparing versions](#comparing-against-an-earlier-commit), and `--port` picks the port.

Run the server attached while you test it yourself. Run it detached only when the user wants to try it by hand, and stop it when they are done.

## Fake Firestore

`bingo/_dev/fake-firebase/` fakes the slice of the Firebase SDK that bingo calls, with Firestore's write semantics (`merge: true` merges nested maps key by key; `mergeFields` replaces whole fields). Its data lives in localStorage under `fake-firestore`, so each browser origin is its own database, data survives reloads, and writes reach the other tabs of the same origin.

- It implements only what bingo calls today. When the code starts calling another SDK function (`getDoc`, `runTransaction`, `query`, `firebase-auth.js`, ...), add it to the fake, matching the real SDK's behaviour.
- It ignores `firestore.rules`. Phase 2 sets up rule testing.
- Start over with `localStorage.removeItem("fake-firestore")`, which keeps the unlocked Passwords, or by clearing the site data.

## Seeding from the live Game

Live reads are public and safe. Fetch the Game and its Players:

```
GET https://firestore.googleapis.com/v1/projects/redpols-f23bc/databases/(default)/documents/games/christmas-2026-test-1
GET https://firestore.googleapis.com/v1/projects/redpols-f23bc/databases/(default)/documents/games/christmas-2026-test-1/players
```

The REST API returns typed fields (`integerValue`, `timestampValue`, `arrayValue`, ...). To seed the fake, convert them to its format and write them to localStorage under `fake-firestore`: one key per document path, such as `games/christmas-2026-test-1` and `games/christmas-2026-test-1/players/pas`, with times as `{ "__ts": <milliseconds> }`. Keep a missing Game document missing.

## Driving the browser

In the browser canvas, run checks with `evaluate_javascript`:

- Override `window.confirm` and `window.prompt` before clicking the Boss page's buttons.
- Replace `Math.random` with a seeded generator to make test data repeatable.
- Pass `timeout_ms` to scripts that wait.
- Navigating ends a script: navigate with `navigate_page`, then continue in a new script.

## Comparing against an earlier commit

For refactors, a side-by-side run proves behaviour unchanged:

1. `git archive --format=tar -o old.tar <commit> bingo`, then unpack it in a temp folder outside the repo.
2. Serve it with `serve.py --root <temp folder> --port 8711` beside the working copy on 8710.
3. Run the same scripts on both and compare page text, button states and the `fake-firestore` contents, with times masked.

Node imports `bingo/scripts/domain/*.js` directly, so pure logic can be compared against the old commit's functions without a browser.

## Lint

The repo has no linter. To catch undefined and unused names, install `eslint@9` and `globals` in a temp folder outside the repo, copy `bingo/scripts` into it (ESLint skips files outside its own folder), and run it with `no-undef` and `no-unused-vars`, browser globals and `sourceType: "module"`.
