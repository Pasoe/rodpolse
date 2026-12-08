# Phase 5: Accounts

Read [design.md](../design.md) first; this file only adds the order of work.

**Outcome**: nobody sees anything until they sign in with a name and password. A person is their Account, not their device: the same name and password open the same Cards, Ticks and Boss unlocks on any device.

## Decisions

Made with the user; fold them into design.md's Decisions table when the phase is done.

| Decision | Why |
|---|---|
| Accounts are Firebase Auth email/password users with a made-up email `<name>@<ACCOUNT_DOMAIN>`. The email is completely internal: users only ever see and type a name and password, never an email, not in the UI, error messages or the Boss page | The user's choice. Firebase hashes the passwords, keeps names unique and throttles guessing, which hashes in Firestore can't. |
| Nothing is readable without an Account: the rules refuse every read and write from anonymous or signed-out users, and every page shows only the sign-in screen until signed in | The user's choice. |
| A Player is their Account name in every Game; there are no separate initials | The user's choice. |
| Ticks are stored on the Player in Firestore, so every device signed in to the Account shows and changes the same Card | The user's choice. Two devices with their own Ticks would publish different Scores. |
| A device that is signed in anonymously when it creates an Account links that anonymous user to it, keeping its uid | The user's choice. Its Cards, Boss unlocks and created Games carry over untouched. |
| A lost password is reset by hand in the Firebase console | The user's choice. With no real email, Firebase can't send a reset link, and resetting from the Big Boss page would need a server. |
| Boss Passwords and the Big Boss Password stay. An unlock now belongs to the Account | Who may run a Game is unchanged; only who "this device" is changes. |

## Data

```
users/{uid}                        { name, createdAt }   new; one per Account, readable by every Account
games/{gameId}/players/{name}      new Players are keyed by Account name. Older ones keep their initials
  uid                              now the Account that owns the Player
  card: { round, items[], instantBingo }   new; the Ticks: Ticked Items as texts, and the Instant Bingo's Tick
```

`ACCOUNT_DOMAIN` lives in one place, `domain/account.js`, beside `isValidName()` and `nameToEmail()`/`emailToName()`. Use a domain nobody receives mail at (`bingo.invalid` if Firebase accepts it, otherwise a subdomain of the site's own domain). Names follow the rules for initials: `[a-z0-9-]+`, lower-cased and trimmed, and at most 24 characters.

## Steps

1. **Decide with the user** before building:
   - An unclaimed Player (Released, or from before phase 2) is Claimed by the Account whose name equals its initials. Is that right?
   - Turn off anonymous sign-in in the Firebase console after the cutover, or leave it on so devices that haven't come back yet can still link?

2. **Rule tests kept in the repo**, so later phases add tests instead of rewriting them.
   - `bingo/_dev/rules-test/`: `package.json` (`"type": "module"`, `firebase-tools`, `@firebase/rules-unit-testing` and `firebase` as dev dependencies, and a `test` script running `firebase emulators:exec --only firestore --project bingo-rules-test "node --test"`), `firebase.json` pointing at `../../firestore.rules`, and `rules.test.mjs`.
   - `rules.test.mjs` covers every row of design.md's field table and read rules for phases 2–4: the allowed role succeeds, everyone else fails, plus wrong-password unlocks. Run it against the current rules before changing them; it must pass.
   - `.gitignore` at the repo root: `bingo/_dev/rules-test/node_modules/` and the emulator's `*-debug.log` files. The emulator itself is cached outside the repo, in `~/.cache/firebase/emulators`.
   - `_dev` is off the website (Jekyll), so none of it is published.
   - Rewrite testing.md's [Rule tests](../testing.md#rule-tests) for this: once per clone `npm install` in the folder, then `npm test` with Java 21 on the path. Each later phase that changes the rules adds its tests to `rules.test.mjs`.
   - Then switch the tests to Accounts: sign in with `authenticatedContext(uid, { email, firebase: { sign_in_provider: "password" } })`, and add the tests below as each rule changes. Anonymous contexts must fail everywhere.

3. **Sign-in gate** (`data/auth.js`, `data/firebase.js`, `ui/signIn.js`).
   - `connectFirestore()` waits for `authStateReady()`. If there is no Account (signed out, or only anonymous), it shows a sign-in screen in place of the page: Name, Password, and Sign in / Create account. It never calls `signInAnonymously` again.
   - Create account: if `currentUser` is anonymous, `linkWithCredential(currentUser, EmailAuthProvider.credential(email, password))`, otherwise `createUserWithEmailAndPassword`. Then `getIdToken(true)`, so the email reaches the rules at once, and write `users/{uid}`.
   - Sign in: `signInWithEmailAndPassword`. An anonymous user left on the device is dropped; its Cards stay with its uid (see Known limits).
   - Map every Firebase error to a name-only message ("That name is taken", "Wrong name or password", "Passwords need at least 6 characters", "Too many attempts, try again later"). Never show `error.message`, which holds the email.
   - `connectFirestore()` returns `{ firestore, db, uid, name }`. Every page reads its data only after this, so no page shows anything before sign-in.
   - The Lobby shows "Signed in as NAME" and a Sign out button. Signing out reloads the page.

4. **Rules: Accounts only.**
   - `signedIn()` becomes `request.auth != null && request.auth.token.firebase.sign_in_provider == 'password'` (check on the emulator that a linked user's refreshed token says `password`; otherwise test that `token.email` ends with `@<ACCOUNT_DOMAIN>`). Add `accountName()`, the part of `token.email` before the `@`.
   - Every `allow read: if true`, `allow get: if true` and `allow list: if true` becomes `if signedIn()`.
   - `users/{uid}`: read by `signedIn()`; create once by that uid with `name == accountName()` and `createdAt == request.time`; no update or delete.
   - Join: the Player's ID must be `accountName()`. Claim: the Player has no `uid` and its ID is `accountName()`.
   - Deploy order: this is a cutover. Push the code and publish the rules together, then tell the user the rules changed, as they must be pasted into the console.

5. **One Player per Account** (`pages/play.js`, `data/gameStore.js`).
   - The play page opens the Account's own Player: the one whose `uid` is the Account's (a query on `uid`, which also finds Players Joined under other initials before this phase), else the Player keyed by the Account name.
   - With none, the Join page shows the Game, the Leaderboard and one button, "Join as NAME", without an initials field. A Player keyed by the name and owned by another uid shows a message instead (the Boss can Release it).
   - `?player=` in old links is ignored: everyone sees only their own Card. The `/bingo/<initials>/` redirects keep working.
   - The Card no longer says "open on another device"; every device of the Account opens it.

6. **Ticks in Firestore** (`data/tickStore.js`, `pages/card.js`, `ui/leaderboard.js`, `data/gameStore.js`).
   - `tickStore` reads and writes the Player's `card` instead of localStorage, and follows it live through `watchPlayers`, so a Tick on one device shows on the others.
   - A Tick is one `update` with `arrayUnion`/`arrayRemove` on `card.items`, or sets `card.instantBingo`, so two devices Ticking at once don't lose each other's Ticks. A `card` from an older Round counts as empty, and the first Tick of a Round writes the whole `card` with the new `round`.
   - The Boss's Reset and Release also delete `card`. Reset game needs nothing more: every `card` is then from an older Round.
   - Moving over: when a Card opens with no `card` for the current Round but has Ticks in localStorage under the old key, it writes them once, then removes the localStorage keys.
   - Score publishing: every device of the Account publishes the same synced state. A Point already in the stored `reachedAt` is never written again, so a second device doesn't move its time.
   - Rules: `card` may be changed only by the Player's `uid`, while the Game is Running or Ended, with `card.round` the Game's `round`, `card.items` a list of at most 24 strings and `card.instantBingo` a bool. Add `card` to `isPlayer()`, and let `isReset()` delete it.

7. **Names instead of devices.**
   - Boss page: Bosses are listed by `users/{uid}.name`, marked "you" and "creator"; unlocks from before have no name and show as `Device` and the uid's first 6 characters, as today. The remove prompts use the name.
   - My Games and every "this device" text become "you" or the Account.

8. **Fake Firebase and docs.**
   - `_dev/fake-firebase/firebase-auth.js`: `createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `linkWithCredential`, `EmailAuthProvider.credential`, `signOut` and `getIdToken`, with Accounts and their passwords in localStorage under `fake-auth-accounts`, the Firebase error codes the real SDK throws, and anonymous sign-in kept so moving over can be tested. Add `arrayUnion`/`arrayRemove` to the fake Firestore if missing.
   - testing.md: how to act as another Account and test two devices of one Account (sign in on a same-origin `<iframe>`).
   - design.md: fold in the Decisions, Data, rules and invariants (Join, Ticks, Claim, Release, Bosses, Permissions, Known limits). GLOSSARY.md: add Account; change Player (an Account in a Game), Claim, Release, Join, Tick and My Games.

## Known limits

- A device that signs in to an existing Account, rather than creating one, leaves the Cards and unlocks of its anonymous uid behind. A Boss Releases such a Card so the Account Claims it; Bosses unlock again with the Boss Password.
- A forgotten password needs the Big Boss in the Firebase console.
- Names can't be changed: the name is the Player's ID in every Game.

## Completion criteria

- On the fake Firestore, a fresh browser sees only the sign-in screen on the Lobby, Join, Card, Boss and Create Game pages.
- An anonymous device with a Claimed Card and a Boss unlock creates an Account, and after a reload still has both.
- Two devices signed in to one Account show the same Ticks within a moment of each other, publish one consistent Score, and keep both Ticks when they Tick different Squares at once.
- A Card's Ticks from before the phase are moved over once from localStorage.
- No email, `@` or the Account domain appears anywhere in the UI, including wrong password, taken name and network errors.
- The Boss page lists Bosses by name.
- The rule tests are committed, `node_modules` and the emulator logs are ignored, and `npm test` in `bingo/_dev/rules-test/` passes, on a fresh `npm install` too: anonymous and signed-out users can read or write nothing, a Player can only be Joined or Claimed under the Account's own name, only the Player's Account changes `card`, and every earlier rule still holds.
- GLOSSARY.md, design.md, testing.md and the roadmap in README.md are up to date.
