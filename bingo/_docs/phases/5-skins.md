# Phase 5: Skins

Read [design.md](../design.md) first; this file only adds the order of work.

**Outcome**: each Game can look different. A Boss picks a Skin (colours, a heading and a body font, garland on or off) from a shared pool, and anyone can make Skins on a Skin creator page.

## Decisions

Made with the user; fold them into design.md's Decisions table when the phase is done.

| Decision | Why |
|---|---|
| A Skin is data only: the colour variables, a heading font and a body font from a fixed list, and a garland on/off flag. Raw CSS is never accepted | Anyone can save a Skin, so nothing in it may run or inject styles. |
| The font list is web-safe stacks plus a few web fonts self-hosted in `bingo/fonts/`. No Google Fonts | The user's choice. No third party sees the visitors, and the fonts work offline from the cache. |
| The heading font replaces today's Georgia (title, headings, Squares, ...); the body font replaces the system font | The user's choice. |
| A Game doesn't track the Skin it was copied from; a Boss who wants a changed Skin picks it again | The user's choice. Keeps the Game's `skin` a plain copy. |
| The default Skin is the current `:root` values in `bingo.css`, in the repo. A Game with no Skin, or with one that doesn't validate, falls back to it | The live Game and every Game from before phase 5 keep their look. |
| Skins live in a shared `skins` collection. Any signed-in device saves one and its uid owns it; only the owner edits or deletes it, and the Big Boss deletes any | The user's choice. Same ownership model as Games, without passwords. |
| Picking a Skin copies its values onto the Game, not a reference | Loading a Game stays one read, and later edits to a Skin don't change running Games. |
| Only a Game's pages are skinned: Join, Card and Boss page. The Lobby, Create Game and the Big Boss page keep the default | The user's choice. |

## Data

```
skins/{skinId}                     auto-ID
  name                             shown in the picker
  colors: { <variable>: "#rrggbb" }    one key per skinnable CSS variable, all required
  headingFont, bodyFont            IDs from FONTS in domain/skin.js
  garland: true | false
  createdBy, createdAt, updatedAt

games/{gameId}
  skin: { name, colors, headingFont, bodyFont, garland }   optional; a copy of the picked Skin. Missing means the default
```

## Steps

1. **Pick the web fonts with the user**: a handful (about 4–6) under an open licence (SIL OFL or similar), as `woff2` files in `bingo/fonts/` beside their licence. Plus the web-safe stacks, today's Georgia and system font among them.

2. **Rule tests kept in the repo**, so later phases add tests instead of rewriting them.
   - `bingo/_dev/rules-test/`: `package.json` (`"type": "module"`, `firebase-tools`, `@firebase/rules-unit-testing` and `firebase` as dev dependencies, and a `test` script running `firebase emulators:exec --only firestore --project bingo-rules-test "node --test"`), `firebase.json` pointing at `../../firestore.rules`, and `rules.test.mjs`.
   - `rules.test.mjs` covers every row of design.md's field table and read rules for phases 2–4: the allowed role succeeds, everyone else fails, plus wrong-password unlocks. Run it against the current rules before changing them; it must pass.
   - `.gitignore` at the repo root: `bingo/_dev/rules-test/node_modules/` and the emulator's `*-debug.log` files. The emulator itself is cached outside the repo, in `~/.cache/firebase/emulators`.
   - `_dev` is off the website (Jekyll), so none of it is published.
   - Rewrite testing.md's [Rule tests](../testing.md#rule-tests) for this: once per clone `npm install` in the folder, then `npm test` with Java 21 on the path. Each later phase that changes the rules adds its tests to `rules.test.mjs`.

3. **Skin plumbing and the default** (no visible change).
   - `bingo.css`: move every remaining hard-coded colour and font into `:root` variables (white text, the input and error colours, the `#fdeeb8` Square highlight, ...). Write the translucent gold (`rgba(244, 201, 93, x)`) as `color-mix(in srgb, var(--gold) x%, transparent)`. Add `--font-heading` (the Georgia stack) and `--font-body` (the system stack).
   - `bingo/fonts/fonts.css`: one `@font-face` per web font, with `font-display: swap`, so a font file is only downloaded when a Skin uses it.
   - `domain/skin.js`: the skinnable variables, `FONTS` (ID → CSS stack), `DEFAULT_SKIN` with the same values as `:root`, and `validSkin(data)`: every colour matches `#[0-9a-f]{6}`, both fonts are in `FONTS`, `garland` is a boolean. No DOM, so Node can import it.
   - `ui/skin.js`: `applySkin(skin)` sets the variables on `document.documentElement` only from a valid Skin, otherwise the default, and toggles a `no-garland` class on `<html>`. `.no-garland` sets `--frame-pad: 0`. Never set anything that isn't on the variable list.
   - `pages/play.js` and `pages/card.js` call `mountGarland` only while the Skin has a garland. `pages/boss.js` applies the Game's Skin too.
   - `data/gameStore.js`: `toGame()` passes `skin` through (or `null`), and the header comment lists it.
   - Check: side by side against the commit before (see [testing.md](../testing.md#comparing-against-an-earlier-commit)), every page looks the same.

4. **The `skins` collection and the picker.**
   - `data/skins.js`: list Skins (newest first), save, edit and delete. Times in milliseconds, as everywhere in `data/`.
   - `ui/gameForm.js`: a Skin dropdown: Default, then the pool. Picking one copies its values into the form's fields; `edit()` and Create Game send `skin`, and Default sends `null`. Unlike the Pools, the Skin can change in any Status.
   - `firestore.rules`:
     - A `skinValues(data)` function checking the colour keys (`hasOnly` and `hasAll`), each a string matching `#[0-9a-f]{6}`, `headingFont` and `bodyFont` in the same list as `FONTS`, and `garland is bool`. Keep the two lists in step, with a comment on each pointing at the other.
     - `skins/{skin}`: anyone may read. Create by a signed-in device with `createdBy` its uid and `createdAt` the request time. Update by `createdBy` only, which can't change `createdBy` or `createdAt`. Delete by `createdBy` or the Big Boss. `name` is a string of at most 40 characters.
     - `isNewGame()`: `skin` allowed but not required, as a map passing `skinValues` with a `name`, or `null`.
     - `isEdit()`: `skin` may change in any Status, beside `title`.
   - Add tests for each new clause to `rules.test.mjs`, and run `npm test` (step 2): old and new must pass.
   - Deploy order: publish the rules first (the deployed code never sends `skin`, so they accept both), then push. Tell the user the rules changed.

5. **The Skin creator page** at `/bingo/skin/` (`<meta name="bingo-page" content="skin">`, `pages/skin.js`). `skin` isn't one of the live Game's initials, so the folder is free.
   - A colour picker per variable, the two font dropdowns and the garland toggle, starting from the default or from a Skin in the pool.
   - A live preview: a sample Card built with the existing card view and sample Items, with the garland when it is on. Every change calls `applySkin` on the page.
   - Name it and save it to the pool. The owner sees Save over and Delete on their own Skins; the Big Boss sees Delete on every Skin.
   - Link to it from the Skin dropdown in the game form.

6. **Words.** Add Skin and the default Skin to `bingo/GLOSSARY.md`, and the garland if it doesn't have a word yet.

## Completion criteria

- On the fake Firestore, a Game with no Skin, the live Game included, looks exactly as before phase 5.
- A Boss picks a Skin from the pool; the Join page, the Cards and the Boss page show its colours, fonts and garland setting after a reload. Editing the Skin afterwards doesn't change the Game.
- A Skin with the garland off shows no garland and no empty frame around the Card.
- A Skin saved by one device can't be edited or deleted by another (fake uid swapped, as in testing.md), but can by the Big Boss.
- The rules refuse a Skin or Game `skin` with a bad colour, an unknown font, a missing colour, or extra keys, while every phase 2–4 rule still holds: `npm test` in `bingo/_dev/rules-test/` passes, on a fresh `npm install` too.
- The rule tests are committed, and `node_modules` and the emulator logs are ignored.
- GLOSSARY.md, design.md and the roadmap in README.md are up to date.
