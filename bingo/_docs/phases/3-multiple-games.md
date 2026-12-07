# Phase 3: Multiple Games

Read [design.md](../design.md) first; this file only adds the order of work.

**Outcome**: the Big Boss creates Games, each with its own Pools, Boss Password, Players and Leaderboard. Bosses start, end, resume, reset and archive them, and players find listed Games in the Lobby.

## Steps

1. **Create Game** at `/bingo/new/`, shown only to the Big Boss.
   - Fields: title, Free Square, Item Pool, Instant Bingo Pool, Boss Password, listed or unlisted.
   - Pools can be copied from an existing Game.
   - One batch writes the Game (auto-ID, random seed, `status: "draft"`, `round: 0`, `seats: 0`, `createdBy`, `createdAt`, `visibility`, `schemaVersion: 1`), its `secrets/boss`, and the creator's `bosses/{uid}`.

2. **Draft and Archive** on the Boss page.
   - Edit the title, Pools and Free Square while Draft.
   - Start moves Draft to Running; Archive moves Ended to Archived.
   - Play pages of a Draft or Archived Game say so.

3. **Lobby** at `/bingo/`, replacing the redirect to the live Game: listed Games that are Running or Ended, newest first, each linking to its Join page.

4. **Big Boss page** (`/bingo/boss/`): every Game including Archived, linking to each Boss page.

5. **Rules.**
   - Game creation needs `canCreateGame()`.
   - `list` follows design.md's read rules.
   - Status follows the allowed transitions.
   - The Pools are locked outside Draft.

6. **Index.** The Lobby query needs a composite index on `visibility`, `status` and `createdAt`. Give the user the console link from the query's error message.

7. **Words.** Add Lobby, Draft and Archived to `bingo/GLOSSARY.md`.

## Completion criteria

On the fake Firestore:

- Two Games created side by side keep separate Players, Ticks, Leaderboards and Tick Counts. The same initials in both get different Cards.
- A Game moves through Draft → Running → Ended → Running → Ended → Archived, and every page shows the right state at each step.
- Pools can't be changed once Running, neither in the UI nor by the rules (checked as in phase 2).
- The live Game still works unchanged.
- GLOSSARY.md, design.md and the roadmap in README.md are up to date, and the user has the rules and index steps.
