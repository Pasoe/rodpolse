# Phase 6: Players by name

Read [design.md](../design.md) first; this file only adds the order of work.

**Outcome**: an Account is the Player with its name in every Game, old Games included. A Player no longer records which Account took it, so Claim, Release and "belongs to another Account" go away.

## Decisions

Made with the user; fold them into design.md's Decisions table when the phase is done.

| Decision | Why |
|---|---|
| The Player keyed by an Account's name belongs to that Account. The Player's `uid` is no longer written or checked | The user's choice. Names are unique, so the name alone says whose Player it is. Release was only needed to move Players from before Accounts, and it Reset them, wiping their Score. |
| Claim and Release are removed. Reset stays | Nothing is left for them to do. |
| A `uid` already stored on a Player is left in place and ignored | No clean-up of live data is needed. |
| A Player Joined before phase 5 under initials that aren't any Account's name belongs to nobody: it stays on the Leaderboard, but nobody can Tick it | The user's choice. It only affects one old Game, which is history. |
| Someone could take another person's initials by creating that Account first | The user's choice: people are trusted to use their own initials. |

## Steps

1. **Rule tests**: run `npm test` in `bingo/_dev/rules-test/` before changing the rules; it must pass.

2. **Rules** (`firestore.rules`, Players).
   - `isTick()` and the Player's own branch of `isScore()`: `player == accountName()` instead of `resource.data.get('uid', null) == request.auth.uid`. A Boss's test data via `canManage(game)` stays.
   - Delete `isClaim()` and its use in `allow update`.
   - `isReset()`: drop `uid` from the changed keys and the check that removes it, so a Reset can't touch `uid`.
   - `isJoin()`: `uid` is no longer required. Keep it allowed, and only as the writer's own uid, so code cached from before this phase can still Join.
   - `isPlayer()` keeps `uid` in its key list, as old Players hold it.
   - Rewrite the comments that mention Claim or Release.

3. **Rule test changes** (`_dev/rules-test/rules.test.mjs`).
   - Remove the Claim tests. Change the Reset and Release test to Reset only, plus a Reset that deletes `uid` is refused.
   - The Account named like a Player Ticks and publishes its Score, also when the stored `uid` is another's. Another Account can't, also when the stored `uid` is its own.
   - Join with and without `uid` succeeds. Join with someone else's `uid` fails.
   - Update the fixtures' comments (alice "Claimed", bob "unclaimed"). Run `npm test`: everything must pass.

4. **Play page** (`pages/play.js`, `data/gameStore.js`).
   - `findOwnPlayer()` loads only the Player keyed by the Account name: no query on `uid`.
   - Delete `claim()`, the owner check and the "belongs to another Account" message. The Player opens straight into its Card.
   - `join()` stops writing `uid`.
   - Update the header comment in `gameStore.js`: `uid` is from before phase 6 and nothing reads it.

5. **Card** (`ui/leaderboard.js`, `pages/card.js`): remove the `uid` check, `onReleased` and the "The Boss Released …" message. Update `showLeaderboard`'s comment.

6. **Boss page** (`pages/boss.js`): remove the Release button and `releasePlayer()` in `gameStore.js`. Reset stays. Update the comments that mention Release.

7. **Fake Firestore**: check that nothing in `_dev/fake-firebase/` depends on Claim or `uid` on Players.

8. **Deploy order**: publish the rules first, then push. The new rules let old code still Join, Tick and publish. Only its Claim of an unclaimed Player fails, until the page reloads with the new code. Tell the user the rules changed, as they must be pasted into the console.

9. **Docs.**
   - design.md: replace the Decisions row on Claim and Release, and update the Data (`uid`), Own Player, Join, Claim, Release, field table (`uid`, `card`, Score fields) and Known limits (the device that signs in to an existing Account no longer needs a Release). Keep "one clause per kind of write" in step with the rules.
   - GLOSSARY.md: remove Claim and Release, and Release from the Boss entry. Make Player say it is the Account with its name.
   - testing.md: "a claimed Card can be written by anyone" becomes "any Player's Card".

## Completion criteria

- On the fake Firestore, an Account opens the Player with its name in a Game from before phase 5, with its Score kept, whatever `uid` that Player holds.
- No page offers or mentions Claim or Release. The Boss page still Resets a Player.
- `npm test` in `bingo/_dev/rules-test/` passes: only the Account named like a Player Ticks it and publishes its Score, whatever `uid` it holds; a Boss can Reset it but not change its `uid`; and every earlier rule still holds.
- GLOSSARY.md, design.md, testing.md and the roadmap in README.md are up to date.
