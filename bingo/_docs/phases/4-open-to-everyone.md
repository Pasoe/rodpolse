# Phase 4: Open to everyone

Read [design.md](../design.md) first; this file only adds the order of work.

**Outcome**: any visitor creates Games and becomes their Boss, finds their own Games again, and shares Bossing with others.

## Steps

1. **Decide with the user** before building:
   - May anyone's Games be listed in the Lobby, or only the Big Boss's?
   - Is any limit on creating Games needed?

2. **Open creation.** `canCreateGame()` becomes "any signed-in device", in `firestore.rules` and `domain/permissions.js`. Create Game is shown to everyone.

3. **My Games** in the Lobby: the Games this device is a Boss of, through a collection-group query on `bosses` filtered by `uid`, with matching rules.

4. **Bosses list** on the Boss page: who has unlocked the Game, and removing a Boss (deleting their `bosses/{uid}`), for its Bosses and the Big Boss. This widens the read rules so a Game's Bosses can list its `bosses/`; update design.md to match.

5. **Templates**: Item Pools to start a Game from, beginning with the Christmas speech Pools as static JSON in the repo.

6. **Words.** Update Boss in `bingo/GLOSSARY.md` (anyone running a Game), and add Template.

## Completion criteria

- On the fake Firestore, a device that has never unlocked anything creates a Game, runs it to Archived, and finds it under My Games after a reload.
- A removed Boss loses their controls.
- The rules allow creation to any signed-in device while every phase 2 and 3 rule still holds (checked as in phase 2).
- GLOSSARY.md, design.md and the roadmap in README.md are up to date.
