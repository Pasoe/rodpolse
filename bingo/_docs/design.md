# Bingo design

Reference for every phase of the [roadmap](README.md). This file is the single source of truth for the design: when an implementation departs from it, update it in the same change.

## Goal

From the user: create, run, end and manage multiple Games of bingo. For now the Big Boss (the site owner) manages them; later any user creates, runs, ends and manages their own Games. Build for extension: this is an evolving hobby project.

## Decisions

Made with the user. Change them only with the user.

| Decision | Why |
|---|---|
| Stay on the current stack: vanilla JS ES modules, no bundler or framework, Firestore, GitHub Pages | Deploying stays "push to `main`". |
| Bosses unlock with passwords, no accounts. From phase 2, Firestore rules check them against hashes no client can read | The user's choice. Client-side checks can't stop anyone writing to Firestore from the dev tools. |
| Every device signs in anonymously and silently (phase 2) | Gives each device a uid for the rules to check. |
| Migrate the live Game in place (phase 1) | Keeps its Cards, Ticks and Scores. |
| Only the Big Boss creates Games until phase 4, then any device | Opening up must be a one-line rules change: `canCreateGame()`. |
| A Game's link is its invite; the team Password goes away (phase 2) | Auto-IDs are unguessable. |

## Architecture

`bingo/scripts/` holds native ES modules. Every page loads `scripts/main.js` as `<script type="module">`, and `main.js` picks the page from its `<meta>` tags. Layers, inside out:

- `domain/`: pure game logic (dealing, scoring, ranking, and later statuses and permissions). No DOM, no Firebase; Node can import it directly.
- `data/`: the only code that touches Firebase or device storage. Pages get plain objects (times in milliseconds), never Firestore types. `data/gameStore.js` documents what is stored.
- `ui/`: DOM building. The decorations (garland, Sausage Rain, shake) are self-contained there.
- `pages/`: one module per page, wiring the rest together.

URLs of pictures and JSON resolve against `baseUrl` from `scripts/baseUrl.js` (built on `import.meta.url`).

Folders directly in `bingo/` are URLs. Until phase 1 retires them, `build.ps1` generates one per Player from `roster.json`, so initials must never equal a folder name (`boss`, `hands`, `play`, `scripts`). GitHub Pages builds the site with Jekyll, which leaves folders starting with `_` (`_dev`, `_docs`) off the website.

## Data model

```
games/{gameId}                     the live Game keeps "christmas-2026-test-1"; new Games get auto-IDs
  ended: bool                                          today; replaced by status in phase 1
  schemaVersion: 1                                     phase 1
  title, freeSquare, items[], instantBingoItems[]      phase 1 (the Item Pool and Instant Bingo Pool)
  seed                                                 phase 1 (live Game: its old salt; new Games: random)
  status: "draft" | "running" | "ended" | "archived"   phase 1
  round                                                phase 1
  seats                                                phase 1 (the next free Seat)
  createdBy, createdAt, visibility: "unlisted" | "listed"     phase 3

games/{gameId}/players/{initials}
  score, ticksToGo, instantBingo, reachedAt: { "1".."5": time }, resets, ticked[]   today
  seat, round, joinedAt, publishedAt                   phase 1
  uid                                                  phase 2 (the device that claimed the Player)

games/{gameId}/secrets/boss        { keyHash }         phase 2; no client can read it
games/{gameId}/bosses/{uid}        { uid, keyHash }    phase 2
secrets/bigBoss                    { keyHash }         phase 2; created by hand in the Firebase console
bigBosses/{uid}                    { keyHash }         phase 2
```

## Invariants

- **Card**: `dealCard(items, "<seed>|<initials>")`. The same seed and Item Pool deal the same Card on every device, so the Pools are locked once a Game leaves Draft: editing them reshuffles every Card and drops Ticks.
- **Instant Bingo**: the Instant Bingo Pool, shuffled once per Game from `"<seed>|instant-bingo"` and dealt by Seat: `deck[seat % deck.length]`. Seats are append-only. The live Game's Seats follow its `roster.json` order, so its Players keep their Items.
- **Ticks** live only on the device, in localStorage under `bingo:<seed>|<initials>`, beside `:instant-bingo`, `:resets` and, from phase 1, `:round`. They are saved as Item texts. The published `ticked` list only feeds the Tick Counts.
- **Status** moves `draft → running ⇄ ended → archived`. Archive takes the place of delete, because Firestore keeps a deleted document's subcollections.
- **Round**: "Reset game" is one write: `round + 1` and `status: "running"`.
  - A Card saves its round beside its Ticks; Ticks saved before rounds existed count as round 0. On load, or when the Game's round changes, a Card from an older round clears its Ticks and starts publishing afresh, without old `reachedAt` times.
  - Every published Score carries the round it was computed in and `publishedAt: serverTimestamp()`. The rules accept it only if `round` matches `game.round` while the Game is Running, and `publishedAt == request.time`. The second check rejects merge writes from stale code that never sends `round`, which would otherwise inherit the new round already stored on the document.
  - The Leaderboard and Tick Counts ignore Players from older rounds.
- **Reset of one Player**: Score fields cleared and `resets + 1`. The Card clears itself when it sees a higher `resets` than it saved.
- **Ended**: Cards can still be Ticked, but publish nothing until the Game resumes, then publish their current state.

## Permissions (phase 2 onwards)

- **Hashes**: SHA-256 hex of `bingo-boss|<gameId>|<password>` for a Game's Boss Password, and of `bingo-big-boss|<password>` for the Big Boss Password, with the password trimmed.
- **Unlocking**: the device writes `games/{gameId}/bosses/{uid}` (or `bigBosses/{uid}`) holding the hash of what was typed. The rules allow it only if it equals the secret's `keyHash`; `get()` inside rules ignores read rules. The device stays unlocked, and anyone who knows the Boss Password can become a co-Boss or recover on a new device.
- **Checks**: `canManage(gameId)` = `exists(bosses/{uid}) || exists(bigBosses/{uid})`. `canCreateGame()` = Big Boss until phase 4, then any signed-in device.
- `scripts/domain/permissions.js` mirrors the rules, so the UI only shows what is allowed. The rules are the security boundary.

Which fields each role may change:

| Field | Who |
|---|---|
| `createdBy`, `seed` | nobody after creation |
| `items`, `instantBingoItems`, `freeSquare` | a Boss, only while Draft |
| `status`, `round`, `title`, `visibility` | a Boss |
| `seats` | a Boss, or anyone Joining: `+ 1` in the same batch that creates their Player with `seat` = the old value |
| `secrets/boss` | a Boss (changing the Boss Password) |
| Player `uid`, `seat` | set once on Join or first claim; only a Boss can Release |
| Player Score fields | the claiming uid, while Running and in the current round; a Boss for Resets and test data |

Reads: anyone may `get` a Game by its ID. `list` queries are allowed only for listed Games, Games you are a Boss of, or the Big Boss, so unlisted Games can't be enumerated. `secrets` are never readable; `bosses/{uid}` and `bigBosses/{uid}` only by that uid (phase 4 widens `bosses/` to a Game's Bosses).

Known limits, accepted for a team game: a weak password can be guessed by scripting many attempts, since Firestore has no rate limit. The old Boss Password hash is public in git history, so the Big Boss Password must be a new one.

## Routing

| URL | Page | From |
|---|---|---|
| `/bingo/play/?game=ID` | Join: enter initials | phase 1 |
| `/bingo/play/?game=ID&player=INITIALS` | Card | phase 1 |
| `/bingo/boss/?game=ID` | Boss page for one Game | phase 1 |
| `/bingo/<initials>/` | redirect to that Player's Card in the live Game | phase 1 |
| `/bingo/` | redirect to the live Game; the Lobby from phase 3 | phase 1 |
| `/bingo/boss/` | redirect to the live Game's Boss page; the Big Boss page from phase 2, listing every Game from phase 3 | phase 1 |
| `/bingo/new/` | Create Game | phase 3 |

## Firestore rules

- They live in `bingo/firestore.rules`. There is no CLI deploy: the user pastes the file into the Firebase console (Firestore Database → Rules → Publish), so tell the user whenever it changes.
- Deploy order: the rules must accept what both the deployed code and the new code write, unless a phase plans a cutover (phase 1 does). Publish the rules first, then push the code. Pages left open from before keep running the old code until they are reloaded.
- Limits: 10 `get()`/`exists()` calls per single write and 20 per batch or transaction. Repeated calls on the same document count once.

## Words

`bingo/GLOSSARY.md` holds the domain language, used capitalized in code, comments and UI text. Every phase adds its new terms there.
