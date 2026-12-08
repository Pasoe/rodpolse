# Bingo docs

Bingo for team parties. Squares hold things that might happen at the party, not numbers. It has grown from a single, hard-coded Christmas Game into many Games that anyone with an Account creates and runs as their Boss.

- [design.md](design.md): decisions, architecture, data model, invariants, permissions, routing, rules. Reference for every phase.
- [testing.md](testing.md): the local test server and fake Firestore. The live Game is off limits.
- `phases/`: one file per phase, with its steps and completion criteria.

## Roadmap

| Phase | Status | File |
|---|---|---|
| 0. Code split into ES modules | Done (`0fc0331`) | |
| 1. Game in Firestore | Done | [phases/1-game-in-firestore.md](phases/1-game-in-firestore.md) |
| 2. Permissions | Done | [phases/2-permissions.md](phases/2-permissions.md) |
| 3. Multiple Games | Done | [phases/3-multiple-games.md](phases/3-multiple-games.md) |
| 4. Open to everyone | Done | [phases/4-open-to-everyone.md](phases/4-open-to-everyone.md) |
| 5. Accounts | Done | [phases/5-accounts.md](phases/5-accounts.md) |
| 6. Players by name | Done | [phases/6-players-by-name.md](phases/6-players-by-name.md) |
| 7. Played Games | Done (`fd416ae`) | [phases/7-played-games.md](phases/7-played-games.md) |
| 8. Skins | Done (`a7166be`) | [phases/8-skins.md](phases/8-skins.md) |

Later, unplanned: configurable Card size and Milestones, real deletion of Games, a per-Game join password.

## Working on a phase

1. Read design.md, then the phase's file.
2. Work through its steps; the phase is done when every completion criterion holds.
3. Set its Status here to Done with the commit, and mark the next phase as Next.
4. Fold anything the phase changed into design.md, so it stays the single source of truth.
