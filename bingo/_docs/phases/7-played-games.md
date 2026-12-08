# Phase 7: Played Games

Read [design.md](../design.md) first; this file only adds the order of work.

**Outcome**: the Lobby lists every Game the Account has Joined, Archived ones included, each with its Status and a link to the Account's Card. An Archived Game's link opens the Card read-only, with the final Leaderboard.

## Decisions

Made with the user; fold them into design.md's Decisions table when the phase is done.

| Decision | Why |
|---|---|
| Played Games are found by a scan: list every Game, then `get` `players/{name}` in each | The user's choice. No rule, index or data change, and Players from every phase are found, since phase 6 keys every Player by its Account name. It costs one read per Game, which is fine while there are tens of Games. Revisit with an index on a Player field if it grows to hundreds. |
| Played Games is a section in the Lobby, below My Games | The user's choice. |
| Each entry shows the Game's title, its Status (Running, Ended, Archived) and links to the play page | The user's choice. |
| An Archived Game's play page shows the Account's own Card read-only, with the final Leaderboard. Without a Player it keeps today's "over and has been archived" message | The user's choice. The rules already refuse Ticks in an Archived Game, so read-only is only the UI catching up. |
| Drafts never show: nobody can Join one | Follows from Join. |

## Steps

1. **Data** (`data/games.js`).
   - `listPlayed()`: `listAll()`, then `getDoc(players/{name})` for each Game, in parallel, keeping the Games where it exists. Newest first, like the other lists. The live Game has no `createdAt`, so it goes last.
   - One failing `get` must not hide the rest: catch per Game and skip it, with a `console.error`.

2. **Lobby** (`pages/lobby.js`).
   - A `played-games` section below My Games: "Played Games", a `game-list`, and a status note. Load it in the same `Promise.all` as the others, through `listOrShow`.
   - Each entry: the title linking to `playUrl(id)`, and its Status from `STATUS_TEXT` in `ui/gameList.js`.
   - Empty note: "Games you join show up here."
   - Update the Lobby's header comment.

3. **Read-only Card** (`pages/play.js`, `pages/card.js`, `ui/cardView.js`).
   - `play.js`: for an Archived Game, look for the Account's Player first. With one, open the Card read-only; without one, keep the archived message.
   - `card.js`: an option (e.g. `{ isReadOnly }`) that shows the stored Ticks and the Score, but adds no Tick handlers, never publishes, and skips the saved-Ticks move from localStorage. Say on the Card that the Game is archived. If Ended Games are already read-only by then, reuse that mode instead of building another.
   - The Leaderboard already shows "The game is archived, so the Leaderboard no longer changes." Check that it does on this Card.

4. **Fake Firestore**: check that `_dev/fake-firebase/` supports `getDoc` on `players/{name}` across many Games, and add a few Games (Running, Ended, Archived, one not Joined) to its seed data if it has any.

5. **Docs.**
   - design.md: add Played Games beside My Games (how it is found and its cost), the read-only Archived Card under Status, and the Lobby in Routing.
   - GLOSSARY.md: add Played Games.

## Completion criteria

- On the fake Firestore, the Lobby's Played Games lists every Running, Ended and Archived Game the Account has Joined, and no others, with the right Status.
- The live Game shows there when the Account has Joined it.
- Opening an Archived Game the Account played shows its Card with its Ticks and the final Leaderboard. Squares can't be Ticked and nothing is written to Firestore.
- An Archived Game the Account never Joined still shows the archived message.
- No rule changed: `npm test` in `bingo/_dev/rules-test/` passes as before.
- GLOSSARY.md, design.md and the roadmap in README.md are up to date.
