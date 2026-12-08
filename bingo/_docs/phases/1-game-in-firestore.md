# Phase 1: Game in Firestore

Read [design.md](../design.md) first; this file only adds the order of work.

**Outcome**: the live Game's definition and Players live in Firestore, pages address a Game by `?game=ID`, new Players Join, and Status and Round replace `ended` and the batch of Resets. Players notice nothing else.

**Stays as it is**: the Password and Boss Password are still checked in the browser against `game.json`. Phase 2 replaces them. Only the live Game exists; there is no Lobby or Create Game yet.

## Steps

1. **Data layer.** Extend `data/gameStore.js`:
   - The Game as a plain object: title, Pools, Free Square, seed, status, round, seats, plus whether it is migrated (`schemaVersion` present).
   - Players with `seat` and `round`.
   - Join: a transaction that creates `players/{initials}` with the next Seat and the current round, and counts `seats` up. Initials match `[a-z0-9-]+`.
   - Boss writes: set status, Reset game (`round + 1`, `status: "running"`), Reset Player, test data carrying the round.
   - Migrate (step 6).
   - Extend the [fake Firestore](../testing.md#fake-firestore) with every SDK function this adds.

2. **Domain.**
   - Add `domain/game.js`: statuses and allowed transitions, and Pool checks (at least 24 different Items, at least 1 Instant Bingo Item), moved out of `pages/card.js`.
   - The Roster becomes the Players ordered by Seat.
   - Deal the Instant Bingo by Seat, as described in design.md.

3. **Round** (the protocol in design.md, under Invariants).
   - Save the round beside the Ticks; a missing round means 0.
   - Clear an older-round Card and restart its publisher.
   - Stamp every published Score with its round and `publishedAt`.
   - Ignore older-round Players on the Leaderboard and in the Tick Counts.

4. **Pages and routing** (the phase 1 rows of the design.md Routing table).
   - `bingo/play/index.html` holds the Join page and the Card.
     - Known initials open the Card.
     - Unknown initials ask to Join, then open the new Card.
     - A Game without `schemaVersion` shows "This Game isn't ready yet".
   - `bingo/boss/index.html` reads `?game=`; without it, it goes to the live Game.
   - Keep the live Game's ID in one constant, used by every redirect.
   - Turn `/bingo/` and every `/bingo/<initials>/` page into redirects (`<meta http-equiv="refresh">` plus a link).
   - Show the Game's link on the Boss page.

5. **Boss page.** End/Resume through `status`, Reset game through `round`, Reset Player, test data, and a Migrate button shown only while the Game lacks `schemaVersion`.

6. **Migrate** (one write batch, from the Boss page):
   - Game: title, Pools and Free Square from `game.json`; `seed` = `game.json` salt; `status` from `ended` (then delete `ended`); `round: 0`; `seats` = Roster length; `schemaVersion: 1`.
   - Players: `seat` in `roster.json` order and `round: 0`, keeping every other field. Roster Players without a document get one with `score: 0`.
   - The doc ID and seed stay the same, so every Card deals the same Squares and the localStorage Ticks still match.

7. **Rules.** Update `bingo/firestore.rules` (still shape-only, no auth) for the new Game and Player fields. Each kind of write gets its own clause:
   - **Score**: `status == "running"`, `round == game.round` and `publishedAt == request.time`.
   - **Reset**: as today, plus Reset game's `round + 1`.
   - **Join**: creates a Player with `seat` = the old `seats` and `round` = `game.round`, while `getAfter()` shows `seats + 1`.
   - **Migrate**: allowed only while the Game lacks `schemaVersion` and `getAfter()` shows it with `schemaVersion: 1`. Player writes in that batch may only add `seat` and `round`, or create a Player with `score: 0`, so Scores pass through untouched even when the Game has Ended.

   This is a planned cutover. Once the rules are published, old pages can't publish (they never send `publishedAt`), and nothing publishes until Migrate, while the new pages show "This Game isn't ready yet".

8. **Words.** Add to `bingo/GLOSSARY.md`: Game, Game link, Join, Round, Game Status. Update Roster, Reset and End.

## Completion criteria

Check each on the fake Firestore, seeded [from the live Game](../testing.md#seeding-from-the-live-game) and once more with the Game Ended:

- After Migrate, every Roster Player's 24 Squares and Instant Bingo Item equal those dealt by commit `0fc0331`'s code, Ticks saved under the old localStorage keys (with no round saved) still show, and Scores, `reachedAt`, `resets` and the Ended or Running state are unchanged.
- Seats run 0 to 13 in `roster.json` order, and `seats` is 14.
- `/bingo/`, `/bingo/<initials>/` and `/bingo/boss/` land on the right new pages.
- Joining unknown initials takes the next Seat and opens a working Card; known initials open their existing Card.
- Reset game is a single write. Open Cards clear, a Card closed during the Reset clears when next opened, and old-round Scores leave the Leaderboard and Tick Counts.
- An ended Game publishes nothing; resuming publishes the Ticks made meanwhile.
- `firestore.rules` accepts every write the new code makes, including the Migrate batch on an Ended Game, and rejects a Score from an older round or without `publishedAt` (checked by reading it; the fake ignores rules).
- GLOSSARY.md, design.md and the roadmap in README.md are up to date.

## Handing over to the user

Give the user these steps, to do together:

1. Ask Players to close their bingo pages.
2. Publish the new rules.
3. Push.
4. Open `/bingo/boss/?game=christmas-2026-test-1` and click Migrate.
5. Check their own Card.

Then, in a separate cleanup change (done; the Migrate clauses left in `firestore.rules` go with phase 2's rewrite):

- Remove the Migrate code, `roster.json`, the Card-page generation in `build.ps1` (keep `hands.json`) and the game fields in `game.json` (keep the password hashes).
- Write anything phase 2 must know into [its file](2-permissions.md).
