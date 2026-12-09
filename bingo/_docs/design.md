# Bingo design

Reference for every phase of the [roadmap](README.md). This file is the single source of truth for the design: when an implementation departs from it, update it in the same change.

## Goal

From the user: create, run, end and manage multiple Games of bingo. Anyone with an Account creates, runs, ends and manages their own Games; the Big Boss (the site owner) can manage every Game. Build for extension: this is an evolving hobby project.

## Decisions

Made with the user. Change them only with the user.

| Decision | Why |
|---|---|
| Stay on the current stack: vanilla JS ES modules, no bundler or framework, Firestore, GitHub Pages | Deploying stays "push to `main`". |
| Bosses unlock with passwords. Firestore rules check them against hashes no client can read (phase 2). An unlock belongs to the Account (phase 5) | The user's choice. Client-side checks can't stop anyone writing to Firestore from the dev tools. |
| Accounts are Firebase Auth email/password users with a made-up email `<name>@<ACCOUNT_DOMAIN>` (phase 5). The email is completely internal: users only ever see and type a name and password, never an email, not in the UI, error messages or the Boss page | The user's choice. Firebase hashes the passwords, keeps names unique and throttles guessing, which hashes in Firestore can't. Devices signed in anonymously until phase 5. |
| Nothing is readable without an Account: the rules refuse every read and write from anonymous or signed-out users, and every page shows only the sign-in screen until signed in (phase 5) | The user's choice. |
| A Player is their Account name in every Game; there are no separate initials (phase 5) | The user's choice. Players from before keep their initials. |
| Ticks are stored on the Player in Firestore, so every device signed in to the Account shows and changes the same Card (phase 5) | The user's choice. Two devices with their own Ticks would publish different Scores. |
| A device signed in anonymously when it creates an Account links that anonymous user to it, keeping its uid (phase 5) | The user's choice. Its Cards, Boss unlocks and created Games carry over untouched. Anonymous sign-in stays on in the Firebase console, so devices that haven't come back yet can still link. |
| An Account is the Player keyed by its name, in every Game (phase 6). Nothing records or checks which Account a Player belongs to; Players holding a `uid` from before phase 6 must have it deleted by hand, as the rules no longer allow the field | The user's choice. Names are unique, so the name alone says whose Player it is. |
| A lost password is reset by hand in the Firebase console (phase 5) | The user's choice. With no real email, Firebase can't send a reset link, and resetting from the Big Boss page would need a server. |
| Migrate the live Game in place (phase 1) | Keeps its Cards, Ticks and Scores. |
| Any Account creates Games, with no limit, and the Lobby shows every Game once Running | The user's choice. Only the Big Boss created Games until phase 4. Games could be unlisted until that was dropped, as unlisted never made a Game private: anyone with the link could read it. |
| A Game's Bosses are shown by their Account name and when they unlocked, and any Boss removes any other (phase 4, names from phase 5) | The user's choice. Unlocks from before Accounts show a short device ID. |
| A Game's link is its invite; the team Password is gone (phase 2) | Auto-IDs are unguessable. |
| A Player's Card publishes only from the Account named like it; a Boss can Reset it. Claim and Release, which tied a Player to a uid from phase 2, are gone (phase 6) | Stops anyone overwriting someone else's Score. Release was only needed to move Players from before Accounts, and it Reset them, wiping their Score. |
| A Player Joined before phase 5 under initials that aren't any Account's name belongs to nobody: it stays on the Leaderboard, but nobody can Tick it (phase 6) | The user's choice. It only affects one old Game, which is history. |
| Played Games are found by a scan: list every Game, then `get` `players/{name}` in each (phase 7) | The user's choice. No rule, index or data change, and Players from every phase are found, since phase 6 keys every Player by its Account name. It costs one read per Game, which is fine while there are tens of Games. Revisit with an index on a Player field if it grows to hundreds. |
| Played Games is a section in the Lobby, below My Games, each entry with the Game's title linking to its play page and its Status (phase 7) | The user's choice. |
| An Archived Game is only for its Bosses and the Big Boss: it shows in their Played Games, and its play page shows their own Card read-only, with the final Leaderboard, or without a Player says the Game is archived. To everyone else it isn't in Played Games, and its play page says there is no Game at the link (phase 7, changed after) | The user's choice. The rules already refuse Ticks in an Archived Game, so read-only is only the UI catching up. Hiding it from Players is UI only: the rules still let any Account read it. |
| A Skin is data only: the colour variables, a heading font and a body font from a fixed list, and a garland on/off flag. Raw CSS is never accepted (phase 8) | Anyone can save a Skin, so nothing in it may run or inject styles. |
| The font list is web-safe stacks plus ten web fonts self-hosted in `bingo/fonts/`. No Google Fonts (phase 8) | The user's choice. No third party sees the visitors, and the fonts work offline from the cache. |
| The heading font replaces the Georgia from before phase 8 (title, headings, Squares, ...); the body font replaces the system font (phase 8) | The user's choice. |
| A Game doesn't track the Skin it was copied from; a Boss who wants a changed Skin picks it again (phase 8) | The user's choice. Keeps the Game's `skin` a plain copy. |
| The Default Skin is the `:root` values in `bingo.css`, in the repo. A Game with no Skin, or with one that doesn't validate, falls back to it (phase 8) | The live Game and every Game from before phase 8 keep their look. |
| Skins live in a shared `skins` collection. Any Account saves one and its uid owns it; only the owner edits or deletes it, and the Big Boss deletes any (phase 8) | The user's choice. Same ownership model as Games, without passwords. |
| Picking a Skin copies its values onto the Game, not a reference (phase 8) | Loading a Game stays one read, and later edits to a Skin don't change running Games. |
| Only a Game's pages are skinned: Join, Card and Boss page. The Lobby, Create Game and the Big Boss page keep the default (phase 8) | The user's choice. The Skin creator shows the Skin being made, as its preview. |
| The Skin creator is linked from the Skin dropdown in the game form and from the Lobby (phase 8) | The user's choice. |

## Architecture

`bingo/scripts/` holds native ES modules. Every page loads `scripts/main.js` as `<script type="module">`, which shows the sign-in screen until there is an Account, then picks the page from its `<meta name="bingo-page">`: `lobby` (`/bingo/`), `new` (Create Game), `play` (the Join page and the Cards), `boss` (a Game's Boss page, or the Big Boss page without `?game=`) or `skin` (the Skin creator, phase 8). Layers, inside out:

- `domain/`: pure game logic (dealing, scoring, ranking, statuses, permissions and Skins). No DOM, no Firebase; Node can import it directly.
- `data/`: the only code that touches Firebase or device storage. `data/firebase.js` connects and shows the sign-in screen (`ui/signIn.js`) until there is an Account; `data/auth.js` signs in and creates Accounts. Pages get plain objects (times in milliseconds), never Firestore types. `data/gameStore.js` documents what is stored for one Game; `data/games.js` lists Games and creates them; `data/templates.js` loads the Templates from `bingo/templates.json`; `data/skins.js` lists, saves, edits and deletes the pool's Skins.
- `ui/`: DOM building. The decorations (garland, Sausage Rain, shake) are self-contained there. `ui/gameForm.js` is the Game setup form shared by Create Game and the Boss page; `ui/gameList.js` is a Game's row in My Games and on the Big Boss page, and in Played Games; `ui/copyLink.js` is the "Copy game link" button; `ui/skin.js` shows a page in a Skin.
- `pages/`: one module per page, wiring the rest together.

URLs of pictures and JSON resolve against `baseUrl` from `scripts/baseUrl.js` (built on `import.meta.url`). `scripts/routes.js` builds the pages' URLs and holds the live Game's ID. Browsers give the host in punycode (`xn--rdplse-byac.dk`); `displayUrl()` writes it as `rødpølse.dk` for links people see and copy.

Folders directly in `bingo/` are URLs. GitHub Pages builds the site with Jekyll, which leaves folders starting with `_` (`_dev`, `_docs`) off the website. `bingo/fonts/` holds the self-hosted web fonts (phase 8), each `woff2` beside its licence, and `fonts.css` with one `@font-face` each (`font-display: swap`), so a font file is only downloaded when a Skin uses it. The Game's pages and the Skin creator link `fonts.css`.

## Data model

```
users/{uid}                        { name, createdAt }   phase 5; one per Account, readable by every Account

games/{gameId}                     the live Game keeps "christmas-2026-test-1"; new Games get auto-IDs
  schemaVersion: 1                                     phase 1
  title, freeSquare, items[], instantBingoItems[]      phase 1 (the Item Pool and Instant Bingo Pool)
  seed                                                 phase 1 (live Game: its old salt; new Games: random)
  status: "draft" | "running" | "ended" | "archived"   phase 1
  round                                                phase 1
  seats                                                phase 1 (the next free Seat)
  createdBy, createdAt                                 phase 3
  skin: { name, colors, headingFont, bodyFont, garland }   phase 8; optional, a copy of the picked Skin. Missing or null is the Default Skin
games/{gameId}/players/{initials}  keyed by Account name from phase 5; older Players keep their initials
  score, ticksToGo, instantBingo, reachedAt: { "1".."5": time }, resets, ticked[]   phase 0
  seat, round, joinedAt, publishedAt                   phase 1
  card: { round, items[], instantBingo }               phase 5 (the Ticks: Ticked Items as texts, and the Instant Bingo's Tick)

games/{gameId}/secrets/boss        { keyHash }         phase 2; no client can read it
games/{gameId}/bosses/{uid}        { uid, keyHash }    phase 2, unlockedAt phase 4
secrets/bigBoss                    { keyHash }         phase 2; created by hand in the Firebase console
bigBosses/{uid}                    { keyHash }         phase 2

skins/{skinId}                     auto-ID; phase 8
  name                             1 to 40 characters, shown in the pickers
  colors: { <variable>: "#rrggbb" }    one key per variable in COLOR_VARIABLES (domain/skin.js), all required
  headingFont, bodyFont            IDs from FONTS in domain/skin.js
  garland: true | false
  createdBy, createdAt, updatedAt
```

## Invariants

- **Card**: `dealCard(items, "<seed>|<initials>")`. The same seed and Item Pool deal the same Card on every device, so the Pools are locked once a Game leaves Draft: editing them reshuffles every Card and drops Ticks. `poolsOf()` in `domain/game.js` drops repeated Items and checks the Pools (at least 24 different Items, at least 1 Instant Bingo Item) before dealing.
- **Instant Bingo**: the Instant Bingo Pool, shuffled once per Game from `"<seed>|instant-bingo"` and dealt by Seat: `deck[seat % deck.length]`. Seats are append-only. The live Game's Seats follow the order of its phase 1 roster, so its Players keep their Items.
- **Account** (phase 5): a name and password. The name is lower-cased and trimmed, matches `[a-z0-9-]+` and has at most 24 characters; `domain/account.js` holds `ACCOUNT_DOMAIN` (`bingo.xn--rdplse-byac.dk`, a subdomain of the site's own domain that receives no mail) and turns names into emails and back. Firebase errors are mapped to name-only messages; `error.message`, which holds the email, is never shown. Creating an Account writes `users/{uid}` once. Names can't be changed.
- **Own Player** (phase 6): the play page opens the Player keyed by the Account name straight into its Card, whatever `uid` it holds. With none, the Join page offers one button, "Join as NAME". `?player=` in old links is ignored. When the Account is one of the Game's Bosses or the Big Boss, both pages show a "Boss page" link in the top left corner; the role check runs alongside the page instead of before it.
- **Join**: one transaction creates `players/{name}` with `score: 0`, `seat` = the Game's `seats`, the Game's `round` and `joinedAt`, and counts `seats` up. A Game can be Joined only while Running.
- **Ticks** (phase 5) live on the Player's `card`, as Item texts, and every open Card follows it live, so all devices of the Account show the same. A Tick is one `update`: `arrayUnion`/`arrayRemove` on `card.items`, or `card.instantBingo`, so two devices Ticking at once keep both Ticks. A `card` from an older Round counts as empty, and the first Tick of a Round writes the whole `card`. The published `ticked` list only feeds the Tick Counts.
- **Publishing** (phase 5): every device of the Account evaluates the same `card`, and publishes only when the stored `card` changed since it last looked and the stored Score differs, so a Boss's test data stays until the next Tick. A Point already in `reachedAt` keeps its time.
- **Status** moves `draft → running ⇄ ended → archived` (`domain/game.js`). Archive takes the place of delete, because Firestore keeps a deleted document's subcollections. A Draft or Archived Game can't be Joined, and its play page says so instead of showing a Card; an Archived Game's Leaderboard is final, like an Ended one's. An Archived Game is only for its Bosses and the Big Boss: to everyone else its play page says there is no Game at the link. A Boss or the Big Boss with a Player in it sees that Player's Card read-only instead (phase 7), in the Ended Game's read-only mode, its note saying the game is archived. The Boss page starts a Draft only if `poolsOf()` accepts its Pools.
- **Create**: one batch writes the Game (auto-ID, random 128-bit hex `seed`, `status: "draft"`, `round: 0`, `seats: 0`, `createdBy`, `createdAt: serverTimestamp()`), its `secrets/boss` and the creator's `bosses/{uid}`, so the creator is its first Boss. Create Game's Item picker adds single Items to either Pool, from the Templates and the Running or Ended Games the Account is a Boss of (every Game for the Big Boss) or in the Lobby. Drafts and Archived Games are left out.
- **Templates**: `bingo/templates.json`, a list of `{ id, title, freeSquare, items, instantBingoItems }` in the repo, edited by hand. The first, Christmas speech, holds the live Game's Pools.
- **Lobby**: the query `status in ["running", "ended"]`, newest `createdAt` first, then the live Game last (`LIVE_GAME_ID`, while Running or Ended, since it has no `createdAt` and is the oldest). It needs a composite index on `games`: `status` ↑, `createdAt` ↓. Without it the query fails, and the Lobby shows the error, whose console message holds a link that creates the index.
- **My Games** (phase 4): below the Lobby's list, the Games this Account is a Boss of, Drafts and Archived included, newest first, each linking to its Boss page, and Create Game. They come from the collection-group query on `bosses` with `uid ==` the Account's uid, then a `get` of each Game. It needs a collection-group single-field index on `bosses.uid`, which Firestore doesn't make by default; until it exists the query fails, and My Games shows the error, whose console message holds a link that creates it.
- **Played Games** (phase 7): below My Games, the Games this Account has Joined, Running and Ended, and Archived ones only for their Bosses and the Big Boss, newest first and the live Game last, each with its Status and linking to its play page. `listPlayed()` in `data/games.js` lists every Game, skips Drafts (nobody can Join one), and `get`s `players/{name}` in each, in parallel, keeping those where it exists: one read per Game, plus `bigBosses/{uid}` once and `bosses/{uid}` per Archived Game, with no index or rule of its own. A Game whose `get` fails is logged and left out, so it doesn't hide the rest.
- **Bosses** (phase 4): the Boss page lists the Game's Bosses, oldest first, by their Account name from `users/{uid}` (phase 5; unlocks from before show `Device` and the first 6 characters of the uid), marked "you" and "creator" (`createdBy`), with when they unlocked. Remove deletes their `bosses/{uid}`; they can unlock again with the Boss Password. A Boss page whose Account is removed, by the rules refusing its read of `bosses` or by its own uid leaving the list, stops listening and says so. The Big Boss isn't in the list and isn't removed.
- **Round**: "Reset game" is one write: `round + 1` and `status: "running"`. The Boss page asks for RESET to be typed first.
  - A `card` holds the round it was Ticked in; a Card shows no Ticks when it differs from the Game's, and says "Card reset by the Boss" if it had some.
  - Publishing starts afresh, without old `reachedAt` times, whenever the stored Player's round differs from the Game's: the first write sets the whole Score and deletes every old `reachedAt` key it doesn't set anew.
  - Every published Score carries the round it was computed in and `publishedAt: serverTimestamp()`. The rules accept it only if `round` matches `game.round` while the Game is Running, and `publishedAt == request.time`. The second check rejects merge writes from stale code that never sends `round`, which would otherwise inherit the new round already stored on the document.
  - The Leaderboard and Tick Counts ignore Players from older rounds; the Boss page lists them with no Score.
- **Reset of one Player**: Score fields and `card` cleared and `resets + 1`. Open Cards clear as `card` goes, and say so when they see `resets` change.
- **Ended**: read-only. Cards can't be Ticked (their Squares are disabled and a note says why), nobody can Join, and nothing is published. The Leaderboard stops following the Players live and reads them once each time the Status changes, so an Ended Game costs no reads per Player change; it follows them again when the Game resumes. A Boss can still Reset Players, Reset the game (which resumes it), Resume and Archive.
- **Skin** (phase 8): `domain/skin.js` holds `COLOR_VARIABLES` (the 14 skinnable colour variables of `bingo.css`, keyed without `--`), `FONTS` (ID → label and CSS stack: 8 web-safe stacks, the Georgia and system stacks among them, and the 10 web fonts), `DEFAULT_SKIN` (the same values as `:root`) and `validSkin()`: every colour key present and no other, each `#[0-9a-f]{6}`, both fonts in `FONTS`, `garland` a boolean. The name (1 to 40 characters) is checked by the form and the rules only, as a Game's Skin is shown without it. `applySkin()` in `ui/skin.js` sets only those variables and `--font-heading`/`--font-body` on `<html>`, from a valid Skin, and toggles the `no-garland` class (`--frame-pad: 0`); anything else shows the Default Skin by clearing them. The play page applies the Game's Skin once it has loaded the Game, also for its Draft and Archived messages, and mounts the garland only while the Skin has one; the Boss page follows the Game's `skin` live. The Lobby, Create Game and the Big Boss page never apply one.
- **Picking a Skin**: the game form's Skin dropdown lists Default, the Game's own copy ("(this Game's)") while it has one, then the pool, newest first. Picking a pool Skin copies its values; Create Game and the Boss page's Save send them as `skin`, Default sends `null`. The Skin can change in any Status, beside the title. A link beside it opens the Skin creator in a new tab.
- **Skin creator** (`/bingo/skin/`): a colour picker per variable, the two font dropdowns (each option in its own font) and the garland toggle, starting from the Default Skin or a pool Skin. Every change calls `applySkin()` on the whole page, whose preview is a sample Card from the card view, dealt from the first Template's Items, that can be Ticked locally. "Save as a new Skin" adds it to the pool; the owner also sees "Save over" and "Delete", and the Big Boss sees "Delete" on every Skin. Games that picked a Skin keep their copy whatever happens to it.

## Permissions

- **Auth** (phase 5): `connectFirestore()` waits for Firebase Auth and shows the sign-in screen until there is an Account, so no page reads anything before. The rules' `signedIn()` requires a token `email` ending in `@<ACCOUNT_DOMAIN>` (not `sign_in_provider`, which may stay `anonymous` on a linked user), and `accountName()` is the part before the `@`. Anonymous and signed-out users can read or write nothing. Sign out reloads the page.
- **Hashes**: SHA-256 hex of `bingo-boss|<gameId>|<password>` for a Game's Boss Password, and of `bingo-big-boss|<password>` for the Big Boss Password, with the password trimmed.
- **Unlocking** (`data/bosses.js`): the Account writes `games/{gameId}/bosses/{uid}` (or `bigBosses/{uid}`) holding the hash of what was typed. The rules allow it only if it equals the secret's `keyHash`; `get()` inside rules ignores read rules. A refused write means a wrong password. The Account stays unlocked, on every device, and anyone who knows the Boss Password can become a co-Boss. Changing the Boss Password doesn't lock out Accounts already unlocked; removing them from the Boss page does. `unlockedAt` must be the request time.
- **Checks**: `canManage(gameId)` = `exists(bosses/{uid}) || exists(bigBosses/{uid})`. `canCreateGame()` = any Account (phase 4; only the Big Boss before).
- `scripts/domain/permissions.js` mirrors the rules, so the UI only shows what is allowed. The rules are the security boundary.
- The Big Boss page (`/bingo/boss/`) lists every Game, newest first, with its Status, and sets a Boss Password for any of them; a Boss changes it from the Game's Boss page. `secrets/bigBoss` is created by hand from `set-password.ps1 -BigBoss`.

Which fields each role may change:

| Field | Who |
|---|---|
| a new Game | `canCreateGame()`: a Draft with `round` and `seats` 0, `createdBy` the creator's uid and `createdAt` the request time |
| `createdBy`, `createdAt`, `seed`, `schemaVersion` | nobody after creation |
| `items`, `instantBingoItems`, `freeSquare` | a Boss, only while Draft |
| `status`, `round`, `title` | a Boss |
| `skin` | a Boss, in any Status; the creator may set it on a new Game. `null`, or a map of exactly `name`, `colors`, `headingFont`, `bodyFont`, `garland` passing `skinValues()` (phase 8) |
| `skins/{skinId}` | created by any Account, with `createdBy` its uid and `createdAt`/`updatedAt` the request time; updated only by `createdBy`, which can't change `createdBy` or `createdAt`; deleted by `createdBy` or the Big Boss (phase 8) |
| `seats` | anyone Joining: `+ 1` in the same transaction that creates their Player with `seat` = the old value |
| `secrets/boss` | a Boss (changing the Boss Password), the Big Boss (setting the first one), or the creator in the batch that creates the Game: `exists()` sees the data from before the batch, so the creator isn't a Boss yet |
| `bosses/{uid}` | created by that uid with the right `keyHash` (unlocking); deleted by a Boss (Remove) |
| `users/{uid}` | created once by that uid, with `name` its `accountName()` and `createdAt` the request time; never changed |
| Player `seat`, `joinedAt` | set once on Join, of the Player keyed by `accountName()` |
| Player `card` | the Account named like the Player, while Running, with `card.round` the Game's `round`, at most 24 `items` and a bool `instantBingo`; a Boss deletes it (Reset) |
| Player Score fields | the Account named like the Player, while Running and in the current round; a Boss for Resets and test data |

Reads: every Account may `get` a Game, read its Players and read `users` and `skins`. Every Account may `list` Games. `secrets` are never readable. `bosses/{uid}` is readable by that uid and by the Game's Bosses, who may also list them; a collection-group `list` of `bosses` is allowed only for documents whose `uid` is the reader's (My Games). `bigBosses/{uid}` only by that uid.

Known limits, accepted for a team game:

- A weak password can be guessed by scripting many attempts, since Firestore has no rate limit.
- The old Boss Password hash is public in git history, so the Big Boss Password must be a new one.
- Any Account can count `seats` up by one without creating a Player, which only skips a Seat: the Game's rule can't see the Player document's ID to check it.
- A Player belongs to the Account named like it, so whoever creates that name first gets it: people are trusted to use their own initials.
- A device that signs in to an existing Account, rather than creating one, leaves the unlocks of its anonymous uid behind; Bosses unlock again with the Boss Password. Its Cards need nothing, as the Account named like the Player owns it.
- A forgotten password needs the Big Boss in the Firebase console.
- Any Account can create any number of Games, all shown in the Lobby, so it can be spammed; the Big Boss can Archive them.
- Any Account can likewise fill the Skin pool; the Big Boss can delete Skins.

## Routing

| URL | Page | From |
|---|---|---|
| `/bingo/play/?game=ID` | the Account's own Card, or Join as its name; read-only once Ended or Archived; an Archived Game only for its Bosses and the Big Boss | phase 1; one Player per Account from phase 5; Archived Cards from phase 7 |
| `/bingo/boss/?game=ID` | Boss page for one Game, behind its Boss Password | phase 1 |
| `/bingo/` | the Lobby: the Games to Join, then My Games and Played Games | phase 3; My Games phase 4; Played Games phase 7 |
| `/bingo/boss/` | Big Boss page, behind the Big Boss Password: every Game, and Create Game | phase 2 |
| `/bingo/new/` | Create Game, open to every Account from phase 4 | phase 3 |
| `/bingo/skin/` | the Skin creator, open to every Account; linked from the Lobby and the game form | phase 8 |

The live Game's ID lives in one place, `LIVE_GAME_ID` in `scripts/routes.js`. `main.js` sends `play/` without `?game=` on to the live Game, ignoring an old `?player=`, and shows the Big Boss page for `boss/` without `?game=`. The `/bingo/<initials>/` redirect pages from phase 1 were removed after phase 6; their old links now 404. A play page for a missing Game says there is none.

## Firestore rules

- They live in `bingo/firestore.rules`. There is no CLI deploy: the user pastes the file into the Firebase console (Firestore Database → Rules → Publish), so tell the user whenever it changes.
- One clause per kind of write (create, status, Reset game, edit, Join, Tick, Score, Reset, unlock, Remove), each checking the request's own data before it fetches any document, so a write only spends access calls in the clause it matches.
- `skinValues()` checks a Skin's colour keys and font IDs against lists that must stay in step with `COLOR_VARIABLES` and `FONTS` in `domain/skin.js`; each list has a comment pointing at the other (phase 8).
- Tested on the Firestore emulator, see [testing.md](testing.md#rule-tests).
- Deploy order: the rules must accept what both the deployed code and the new code write, unless a phase plans a cutover (phases 1, 2 and 5 do). Publish the rules first, then push the code. Pages left open from before keep running the old code until they are reloaded.
- Limits: 10 `get()`/`getAfter()`/`exists()` calls per write and 20 per batch or transaction. Each write in a batch counts its own calls, even of a document another write in the batch already fetched ([Firebase's example](https://firebase.google.com/docs/firestore/manage-data/transactions#security_rules_limits)); only repeats within one write's evaluation may be cached. A Boss's Score write can take 3 calls (two `exists()` and the Game), so the Boss page writes test data in one batch per Player, committed together.

## Words

`bingo/GLOSSARY.md` holds the domain language, used capitalized in code, comments and UI text. Every phase adds its new terms there.
