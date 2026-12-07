# Phase 2: Permissions

Read [design.md](../design.md) first, especially Permissions; this file only adds the order of work.

**Outcome**: Boss actions are allowed by Firestore rules, not the browser. Each device signs in anonymously, a Game's Boss Password unlocks its Boss page, the Big Boss Password unlocks the Big Boss page, and a Player can only be published from the device that claimed it. The team Password and the client-side password checks are gone.

## Steps

1. **Rule testing.** The [fake Firestore](../testing.md#fake-firestore) ignores rules, and this phase is mostly rules. Ask the user to install Java 21 (for example Eclipse Temurin), so the Firestore emulator and `@firebase/rules-unit-testing` can run from a temp folder outside the repo. If the user declines, check every rule by careful reading against design.md instead, and say so when handing over.

2. **Auth.** Add `data/auth.js`: anonymous sign-in with `firebase-auth.js`, from the same SDK version as Firestore, before any Firestore use. Add a fake `firebase-auth.js` to `bingo/_dev/fake-firebase/`, with one stable uid per browser.

3. **Bosses.**
   - Add `data/bosses.js`: unlock a Game, unlock the Big Boss, check whether this device is a Boss or the Big Boss, set or change a Game's Boss Password.
   - Add `domain/permissions.js`: `canManage` and `canCreateGame`, mirroring the rules.
   - `set-password.ps1 -BigBoss` prints the hash for `secrets/bigBoss`; drop its other modes.

4. **Claim and Release.**
   - Opening a Card sets the Player's `uid` when it has none.
   - A Card claimed by another device says so and asks the Player to get the Boss to Release it.
   - Release, on the Boss page, clears `uid`, keeps `seat` and counts `resets` up.

5. **Pages.**
   - The Boss page asks for the Game's Boss Password.
   - `/bingo/boss/` without `?game=` becomes the Big Boss page: unlock, and set a Boss Password for Games that have none (the live Game).
   - Remove `ui/lock.js`, the team Password and `game.json`'s password hashes (and the file if nothing is left). Update `bingo/_dev/serve.py`.

6. **Rules.** Rewrite `bingo/firestore.rules` to the field and read tables in design.md. Keep each write within the access-call limits.

7. **Words.** Update `bingo/GLOSSARY.md`: Boss Password (now per Game), Big Boss, Big Boss Password, Release; retire the team Password.

## Completion criteria

- Every row of design.md's field table and read rules is shown to allow its role and deny everyone else, by emulator tests or, without Java, by a written rule-by-rule review handed to the user. Wrong-password unlocks are part of this: only the rules can refuse them.
- On the fake Firestore: a device that hasn't unlocked sees no Boss controls, and unlocking with the right password still holds after a reload.
- A second device opening a claimed Card gets the message, and after Release it claims the Card and publishes.
- No password hash is left in the repo apart from what `set-password.ps1` prints.
- GLOSSARY.md, design.md and the roadmap in README.md are up to date.

## Handing over to the user

Give the user these steps, in order:

1. In the Firebase console: enable the Anonymous sign-in provider, add `xn--rdplse-byac.dk` to the authorized domains, and create `secrets/bigBoss` with the hash from `set-password.ps1 -BigBoss`, using a new password.
2. Publish the rules.
3. Push.
4. Unlock the Big Boss page and set the live Game's Boss Password.

Pages left open from before stop publishing until they are reloaded.
