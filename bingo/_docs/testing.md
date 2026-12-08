# Testing bingo

## The live Game is off limits

The real Firestore holds the live Game. Opening a Card page can publish the Player's Score, which can wipe a real one, and the Boss page's buttons change the live Game. Test against the fake Firestore. Reading live data is fine (see [Seeding](#seeding-from-the-live-game)).

## Local test server

```
python bingo/_dev/serve.py            # http://127.0.0.1:8710/bingo/
```

It serves the working copy, so a reload picks up edits. Every `.js` file that loads the Firebase SDK from gstatic loads the fake from `bingo/_dev/fake-firebase/` instead.

When a phase changes what `serve.py` patches, update it in the same change. `--root <folder>` serves another tree holding `bingo/`, for [comparing versions](#comparing-against-an-earlier-commit), and `--port` picks the port. It serves `.woff2` as `font/woff2`, which Python's own MIME table may lack, for the Skins' web fonts.

Run the server attached while you test it yourself. Run it detached only when the user wants to try it by hand, and stop it when they are done.

## Fake Firestore

`bingo/_dev/fake-firebase/` fakes the slice of the Firebase SDK that bingo calls, with Firestore's write semantics (`merge: true` merges nested maps key by key; `mergeFields` replaces whole fields). Its data lives in localStorage under `fake-firestore`, so each browser origin is its own database, data survives reloads, and writes reach the other tabs of the same origin.

- It implements only what bingo calls today, including `query` with `where` (`==` and `in` only) and `orderBy`, `collectionGroup`, `getDocs`, `deleteDoc`, `ref` on snapshots (with `parent`), and `doc(collectionRef)` for an auto-ID. When the code starts calling another SDK function, add it to the fake, matching the real SDK's behaviour. It needs no indexes, so a query the real Firestore would refuse without a composite or collection-group index still works here.
- It ignores `firestore.rules`, so any password unlocks the Boss and Big Boss pages, and any Player's Card can be written by anyone. Test the rules on the [emulator](#rule-tests).
- The fake `firebase-auth.js` keeps the signed-in uid in localStorage under `fake-auth-uid` and its email under `fake-auth-email`; Accounts and their passwords live under `fake-auth-accounts`. It throws the real SDK's error codes. To act as another Account, Sign out in the Lobby and sign in or create one. To act as an anonymous device from before Accounts (to test linking), remove `fake-auth-email` and set `fake-auth-uid` alone, then reload. A second browser canvas doesn't share the first one's localStorage, so it is a separate, empty database. To drive two pages on one database, or two devices of one Account, open the second in a same-origin `<iframe>`; it shares the sign-in too.
- Start over with `localStorage.removeItem("fake-firestore")`, which also drops the unlocks (they are documents), or by clearing the site data.

## Seeding from the live Game

Live reads are public and safe. Fetch the Game and its Players:

```
GET https://firestore.googleapis.com/v1/projects/redpols-f23bc/databases/(default)/documents/games/christmas-2026-test-1
GET https://firestore.googleapis.com/v1/projects/redpols-f23bc/databases/(default)/documents/games/christmas-2026-test-1/players
```

The REST API returns typed fields (`integerValue`, `timestampValue`, `arrayValue`, ...). To seed the fake, convert them to its format and write them to localStorage under `fake-firestore`: one key per document path, such as `games/christmas-2026-test-1` and `games/christmas-2026-test-1/players/pas`, with times as `{ "__ts": <milliseconds> }`. Keep a missing Game document missing.

## Driving the browser

In the browser canvas, run checks with `evaluate_javascript`:

- Override `window.confirm` and `window.prompt` before clicking the Boss page's buttons or the Skin creator's Delete. A real dialog blocks the page and every later browser call; only opening a new canvas gets past it.
- Replace `Math.random` with a seeded generator to make test data repeatable.
- Pass `timeout_ms` to scripts that wait.
- Navigating ends a script: navigate with `navigate_page`, then continue in a new script.

## Comparing against an earlier commit

For refactors, a side-by-side run proves behaviour unchanged:

1. `git archive --format=tar -o old.tar <commit> bingo`, then unpack it in a temp folder outside the repo.
2. Serve it with `serve.py --root <temp folder> --port 8711` beside the working copy on 8710.
3. Run the same scripts on both and compare page text, button states and the `fake-firestore` contents, with times masked. For a look that must not change, compare screenshots and each element's computed styles, pseudo-elements included; `color-mix()` colours serialise as `color(srgb ...)` or `oklab(...)` rather than `rgba(...)`, so compare their values, not their text.

Node imports `bingo/scripts/domain/*.js` directly, so pure logic can be compared against the old commit's functions without a browser.

## Rule tests

The fake ignores the rules, so `bingo/_dev/rules-test/` tests `bingo/firestore.rules` on the Firestore emulator. It needs Java 21 (for example Eclipse Temurin).

1. Once per clone, in that folder: `npm install`. `node_modules` and the emulator's `*-debug.log` are ignored; the emulator itself is cached in `~/.cache/firebase/emulators`.
2. Run, with Java on the path: `npm test`. If port 8181 is taken, an earlier emulator is still running: stop its `java` process.

`rules.test.mjs` reads `../../firestore.rules` itself and passes it to `initializeTestEnvironment`, since `firebase.json` can't point outside its own folder. It covers every row of design.md's field table and read rules: the role allowed and everyone else denied, plus wrong-password unlocks. Each phase that changes the rules adds its tests there.

- Sign in as an Account with `authenticatedContext(uid, { email: "<name>@<ACCOUNT_DOMAIN>" })`; `unauthenticatedContext()` and contexts without that email must fail everywhere.
- Seed with `withSecurityRulesDisabled`; it returns nothing, so collect data inside its callback.
- Each `authenticatedContext(uid).firestore()` call is a new instance, so a transaction must use one instance throughout.

## Lint

The repo has no linter. To catch undefined and unused names, install `eslint@9` and `globals` in a temp folder outside the repo, copy `bingo/scripts` into it (ESLint skips files outside its own folder), and run it with `no-undef` and `no-unused-vars`, browser globals and `sourceType: "module"`.
