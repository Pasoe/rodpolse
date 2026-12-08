# Bingo design

Reference for every phase of the [roadmap](README.md). This file is the single source of truth for the design: when an implementation departs from it, update it in the same change.

## Goal

From the user: create, run, end and manage multiple Games of bingo. Any device creates, runs, ends and manages its own Games; the Big Boss (the site owner) can manage every Game. Build for extension: this is an evolving hobby project.

## Decisions

Made with the user. Change them only with the user.

| Decision | Why |
|---|---|
| Stay on the current stack: vanilla JS ES modules, no bundler or framework, Firestore, GitHub Pages | Deploying stays "push to `main`". |
| Bosses unlock with passwords, no accounts. Firestore rules check them against hashes no client can read (phase 2) | The user's choice. Client-side checks can't stop anyone writing to Firestore from the dev tools. |
| Every device signs in anonymously and silently (phase 2) | Gives each device a uid for the rules to check. |
| Migrate the live Game in place (phase 1) | Keeps its Cards, Ticks and Scores. |
| Any signed-in device creates Games, with no limit, and the Lobby shows every Game once Running | The user's choice. Only the Big Boss created Games until phase 4. Games could be unlisted until that was dropped, as unlisted never made a Game private: anyone with the link could read it. |
| A Game's Bosses are shown by a short device ID and when they unlocked, with no names, and any Boss removes any other (phase 4) | The user's choice. Devices have no names, since there are no accounts. |
| A Game's link is its invite; the team Password is gone (phase 2) | Auto-IDs are unguessable. |
| A Player's Card publishes only from the device that Claimed it; a Boss Releases it to move it (phase 2) | Stops anyone overwriting someone else's Score. Release also Resets the Player, as the user chose. |

## Architecture

`bingo/scripts/` holds native ES modules. Every page loads `scripts/main.js` as `<script type="module">`, and `main.js` picks the page from its `<meta name="bingo-page">`: `lobby` (`/bingo/`), `new` (Create Game), `play` (the Join page and the Cards) or `boss` (a Game's Boss page, or the Big Boss page without `?game=`). Layers, inside out:

- `domain/`: pure game logic (dealing, scoring, ranking, statuses and permissions). No DOM, no Firebase; Node can import it directly.
- `data/`: the only code that touches Firebase or device storage. Pages get plain objects (times in milliseconds), never Firestore types. `data/gameStore.js` documents what is stored for one Game; `data/games.js` lists Games and creates them; `data/templates.js` loads the Templates from `bingo/templates.json`.
- `ui/`: DOM building. The decorations (garland, Sausage Rain, shake) are self-contained there. `ui/gameForm.js` is the Game setup form shared by Create Game and the Boss page; `ui/gameList.js` is a Game's row in My Games and on the Big Boss page.
- `pages/`: one module per page, wiring the rest together.

URLs of pictures and JSON resolve against `baseUrl` from `scripts/baseUrl.js` (built on `import.meta.url`). `scripts/routes.js` builds the pages' URLs and holds the live Game's ID.

Folders directly in `bingo/` are URLs. The live Game's original Players each have a redirect page there, generated in phase 1 and since kept as static files, so no new folder may take one of their initials. GitHub Pages builds the site with Jekyll, which leaves folders starting with `_` (`_dev`, `_docs`) off the website.

## Data model

```
games/{gameId}                     the live Game keeps "christmas-2026-test-1"; new Games get auto-IDs
  schemaVersion: 1                                     phase 1
  title, freeSquare, items[], instantBingoItems[]      phase 1 (the Item Pool and Instant Bingo Pool)
  seed                                                 phase 1 (live Game: its old salt; new Games: random)
  status: "draft" | "running" | "ended" | "archived"   phase 1
  round                                                phase 1
  seats                                                phase 1 (the next free Seat)
  createdBy, createdAt                                 phase 3 (older Games may hold an unused visibility)

games/{gameId}/players/{initials}
  score, ticksToGo, instantBingo, reachedAt: { "1".."5": time }, resets, ticked[]   phase 0
  seat, round, joinedAt, publishedAt                   phase 1
  uid                                                  phase 2 (the device that claimed the Player)

games/{gameId}/secrets/boss        { keyHash }         phase 2; no client can read it
games/{gameId}/bosses/{uid}        { uid, keyHash }    phase 2
                                   unlockedAt          phase 4; missing on unlocks from before
secrets/bigBoss                    { keyHash }         phase 2; created by hand in the Firebase console
bigBosses/{uid}                    { keyHash }         phase 2
```

## Invariants

- **Card**: `dealCard(items, "<seed>|<initials>")`. The same seed and Item Pool deal the same Card on every device, so the Pools are locked once a Game leaves Draft: editing them reshuffles every Card and drops Ticks. `poolsOf()` in `domain/game.js` drops repeated Items and checks the Pools (at least 24 different Items, at least 1 Instant Bingo Item) before dealing.
- **Instant Bingo**: the Instant Bingo Pool, shuffled once per Game from `"<seed>|instant-bingo"` and dealt by Seat: `deck[seat % deck.length]`. Seats are append-only. The live Game's Seats follow the order of its phase 1 roster, so its Players keep their Items.
- **Join**: one transaction creates `players/{initials}` with `score: 0`, `seat` = the Game's `seats`, the Game's `round` and `joinedAt`, and counts `seats` up. Initials match `[a-z0-9-]+`. A Game can be Joined while Running or Ended. Unknown initials are asked to confirm before Joining, so a typo doesn't add a Player.
- **Ticks** live only on the device, in localStorage under `bingo:<seed>|<initials>`, beside `:instant-bingo`, `:resets` and, from phase 1, `:round`. They are saved as Item texts. The published `ticked` list only feeds the Tick Counts.
- **Status** moves `draft → running ⇄ ended → archived` (`domain/game.js`). Archive takes the place of delete, because Firestore keeps a deleted document's subcollections. A Draft or Archived Game can't be Joined, and its play page says so instead of showing a Card; an Archived Game's Leaderboard is final, like an Ended one's. The Boss page starts a Draft only if `poolsOf()` accepts its Pools.
- **Create**: one batch writes the Game (auto-ID, random 128-bit hex `seed`, `status: "draft"`, `round: 0`, `seats: 0`, `createdBy`, `createdAt: serverTimestamp()`), its `secrets/boss` and the creator's `bosses/{uid}`, so the creator is its first Boss. Create Game can copy the Pools and Free Square from a Template or from a Game: those the device is a Boss of, or every Game for the Big Boss. Its Item picker adds single Items to either Pool, from the Templates, those Games and the Lobby's Games.
- **Templates**: `bingo/templates.json`, a list of `{ id, title, freeSquare, items, instantBingoItems }` in the repo, edited by hand. The first, Christmas speech, holds the live Game's Pools.
- **Lobby**: the live Game first (`LIVE_GAME_ID`, as long as it can be Joined, since it has no `createdAt`), then the query `status in ["running", "ended"]`, newest `createdAt` first. It needs a composite index on `games`: `status` ↑, `createdAt` ↓. Without it the query fails, and the Lobby shows the error, whose console message holds a link that creates the index.
- **My Games** (phase 4): below the Lobby's list, the Games this device is a Boss of, Drafts and Archived included, newest first, each linking to its Boss page, and Create Game. They come from the collection-group query on `bosses` with `uid ==` the device's uid, then a `get` of each Game. It needs a collection-group single-field index on `bosses.uid`, which Firestore doesn't make by default; until it exists the query fails, and My Games shows the error, whose console message holds a link that creates it.
- **Bosses** (phase 4): the Boss page lists the Game's Bosses, oldest first, as `Device` and the first 6 characters of the uid, marked "this device" and "creator" (`createdBy`), with when they unlocked. Remove deletes their `bosses/{uid}`; they can unlock again with the Boss Password. A Boss page whose device is removed, by the rules refusing its read of `bosses` or by its own uid leaving the list, stops listening and says so. The Big Boss isn't in the list and isn't removed.
- **Round**: "Reset game" is one write: `round + 1` and `status: "running"`.
  - A Card saves its round beside its Ticks; Ticks saved before rounds existed count as round 0. On load, or when the Game's round changes, a Card whose saved round differs from the Game's (in practice an older one) clears its Ticks.
  - Publishing starts afresh, without old `reachedAt` times, whenever the stored Player's round differs from the Game's: the first write sets the whole Score and deletes every old `reachedAt` key it doesn't set anew.
  - Every published Score carries the round it was computed in and `publishedAt: serverTimestamp()`. The rules accept it only if `round` matches `game.round` while the Game is Running, and `publishedAt == request.time`. The second check rejects merge writes from stale code that never sends `round`, which would otherwise inherit the new round already stored on the document.
  - The Leaderboard and Tick Counts ignore Players from older rounds; the Boss page lists them with no Score.
- **Reset of one Player**: Score fields cleared and `resets + 1`. The Card clears itself when it sees a higher `resets` than it saved.
- **Ended**: Cards can still be Ticked, but publish nothing until the Game resumes, then publish their current state.
- **Claim**: Join sets the Player's `uid` to the joining device's. Opening a Card whose Player has no `uid` (Players from before phase 2, or Released ones) Claims it in a transaction. A Card whose `uid` is another device's shows a message instead and publishes nothing.
- **Release**: a Reset that also deletes `uid`. A Card left open on the old device sees its `uid` go, stops publishing and asks for a reload; the next device to open the Card Claims it.

## Permissions

- **Auth**: `data/auth.js` signs every device in anonymously before any Firestore use; the uid lasts as long as the browser's site data.
- **Hashes**: SHA-256 hex of `bingo-boss|<gameId>|<password>` for a Game's Boss Password, and of `bingo-big-boss|<password>` for the Big Boss Password, with the password trimmed.
- **Unlocking** (`data/bosses.js`): the device writes `games/{gameId}/bosses/{uid}` (or `bigBosses/{uid}`) holding the hash of what was typed. The rules allow it only if it equals the secret's `keyHash`; `get()` inside rules ignores read rules. A refused write means a wrong password. The device stays unlocked, and anyone who knows the Boss Password can become a co-Boss or recover on a new device. Changing the Boss Password doesn't lock out devices already unlocked; removing them from the Boss page does. `unlockedAt` must be the request time, and is optional because code from before phase 4 doesn't send it.
- **Checks**: `canManage(gameId)` = `exists(bosses/{uid}) || exists(bigBosses/{uid})`. `canCreateGame()` = any signed-in device (phase 4; only the Big Boss before).
- `scripts/domain/permissions.js` mirrors the rules, so the UI only shows what is allowed. The rules are the security boundary.
- The Big Boss page (`/bingo/boss/`) lists every Game, newest first, with its Status, and sets a Boss Password for any of them; a Boss changes it from the Game's Boss page. `secrets/bigBoss` is created by hand from `set-password.ps1 -BigBoss`.

Which fields each role may change:

| Field | Who |
|---|---|
| a new Game | `canCreateGame()`: a Draft with `round` and `seats` 0, `createdBy` the creator's uid and `createdAt` the request time |
| `createdBy`, `createdAt`, `seed`, `schemaVersion` | nobody after creation |
| `items`, `instantBingoItems`, `freeSquare` | a Boss, only while Draft |
| `status`, `round`, `title` | a Boss |
| `seats` | anyone Joining: `+ 1` in the same transaction that creates their Player with `seat` = the old value |
| `secrets/boss` | a Boss (changing the Boss Password), the Big Boss (setting the first one), or the creator in the batch that creates the Game: `exists()` sees the data from before the batch, so the creator isn't a Boss yet |
| `bosses/{uid}` | created by that uid with the right `keyHash` (unlocking); deleted by a Boss (Remove) |
| Player `seat`, `joinedAt` | set once on Join |
| Player `uid` | set on Join or Claim, only to the writing device's own uid; only a Boss removes it (Release) |
| Player Score fields | the claiming uid, while Running and in the current round; a Boss for Resets, Releases and test data |

Reads: anyone may `get` a Game or read its Players. Anyone may `list` Games. `secrets` are never readable. `bosses/{uid}` is readable by that uid and by the Game's Bosses, who may also list them; a collection-group `list` of `bosses` is allowed only for documents whose `uid` is the reader's (My Games). `bigBosses/{uid}` only by that uid.

Known limits, accepted for a team game:

- A weak password can be guessed by scripting many attempts, since Firestore has no rate limit.
- The old Boss Password hash is public in git history, so the Big Boss Password must be a new one.
- Anyone signed in can count `seats` up by one without creating a Player, which only skips a Seat: the Game's rule can't see the Player document's ID to check it.
- A Player from before phase 2 is Claimed by whichever device opens their Card first.
- Anyone signed in can create any number of Games, all shown in the Lobby, so it can be spammed; the Big Boss can Archive them.

## Routing

| URL | Page | From |
|---|---|---|
| `/bingo/play/?game=ID` | Join: enter initials | phase 1 |
| `/bingo/play/?game=ID&player=INITIALS` | Card | phase 1 |
| `/bingo/boss/?game=ID` | Boss page for one Game, behind its Boss Password | phase 1 |
| `/bingo/<initials>/` | redirect to that Player's Card in the live Game | phase 1 |
| `/bingo/` | the Lobby | phase 3 |
| `/bingo/boss/` | Big Boss page, behind the Big Boss Password: every Game, and Create Game | phase 2 |
| `/bingo/new/` | Create Game, open to every device from phase 4 | phase 3 |

The redirects keep the live Game's ID in one place, `LIVE_GAME_ID` in `scripts/routes.js`. `/bingo/<initials>/` are `<meta http-equiv="refresh">` pages (with a link) to `play/?player=<initials>`; `main.js` sends `play/` without `?game=` on to the live Game, and shows the Big Boss page for `boss/` without `?game=`. A play page for a Game without `schemaVersion` says "This Game isn't ready yet"; a missing Game says there is none.

## Firestore rules

- They live in `bingo/firestore.rules`. There is no CLI deploy: the user pastes the file into the Firebase console (Firestore Database → Rules → Publish), so tell the user whenever it changes.
- One clause per kind of write (create, status, Reset game, edit, Join, Claim, Score, Reset and Release, unlock, Remove), each checking the request's own data before it fetches any document, so a write only spends access calls in the clause it matches.
- Tested on the Firestore emulator, see [testing.md](testing.md#rule-tests).
- Deploy order: the rules must accept what both the deployed code and the new code write, unless a phase plans a cutover (phases 1 and 2 do). Publish the rules first, then push the code. Pages left open from before keep running the old code until they are reloaded.
- Limits: 10 `get()`/`getAfter()`/`exists()` calls per write and 20 per batch or transaction. Each write in a batch counts its own calls, even of a document another write in the batch already fetched ([Firebase's example](https://firebase.google.com/docs/firestore/manage-data/transactions#security_rules_limits)); only repeats within one write's evaluation may be cached. A Boss's Score write can take 3 calls (two `exists()` and the Game), so the Boss page writes test data in one batch per Player, committed together.

## Words

`bingo/GLOSSARY.md` holds the domain language, used capitalized in code, comments and UI text. Every phase adds its new terms there.
