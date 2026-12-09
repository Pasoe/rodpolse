# Christmas Bingo

Bingo for the team's Christmas party. Squares hold things that might happen at the party, not numbers.

## Language

### Games

**Account**:
A person's name and password. Signing in with them on any device opens the same Cards, Ticks and Boss unlocks. Nothing can be seen without one.
_Avoid_: user, login, profile, email

**Game**:
One bingo game, with its own Item Pool, Instant Bingo Pool, Free Square, Players, Leaderboard and Boss Password, run by its Bosses.
_Avoid_: match, session

**Game link**:
The link to a Game's Join page, which the Boss shares with the Players. Anyone with the link can Join; no password is needed.
_Avoid_: invite link

**Game Status**:
Where a Game is in its life: a Draft, Running, Ended until the Boss resumes it, or Archived.
_Avoid_: state

**Draft**:
A new Game that hasn't started. Its Bosses can still change its Item Pool, Instant Bingo Pool and Free Square; nobody can Join it. Starting it makes it Running, and the Pools and Free Square are then fixed, as changing them would reshuffle every Card.

**Archived**:
A Game that is over for good. It leaves the Lobby's list, its Join page closes, and it can't be resumed. Only its Bosses and the Big Boss still see it: in Played Games, with their Card read-only. To everyone else its link says there is no Game. Only an Ended Game can be Archived.
_Avoid_: deleted

**Lobby**:
The start page, `/bingo/`, listing the Games: the live Christmas Game first, then every Game that is Running or Ended, newest first. Below them, My Games, Create Game and Played Games.
_Avoid_: home, index

**My Games**:
The Games your Account is a Boss of, in the Lobby, each linking to its Boss page.

**Played Games**:
The Games your Account has Joined, in the Lobby below My Games, each with its Game Status and linking to your Card. Archived ones show only to their Bosses and the Big Boss, and their Card opens read-only, with the final Leaderboard.

**Template**:
A ready-made Item Pool, Instant Bingo Pool and Free Square whose Items Create Game can pick into a new Game, like Christmas speech.

**Round**:
One play-through of a Game. Resetting the game starts the next Round: every Card is cleared, and Scores from older Rounds no longer count.

**Join**:
An Account entering a Game as a Player under its name, only while the Game is Running. They get the next free Seat.
_Avoid_: sign up, register

**Seat**:
A Player's place in the order Players Joined the Game, counted from 0. It picks their Instant Bingo Item, and is never given to anyone else.

### Players and Cards

**Player**:
An Account taking part in a Game: the Player keyed by the Account's name is that Account's. Players from before Accounts keep their initials, and belong to the Account with those initials as its name, if there is one.
_Avoid_: user, participant

**Roster**:
The Players of a Game, by name, in Seat order.

**Boss**:
Anyone running a Game, who can edit and Start it, End, resume, Reset and Archive it, Reset its Players, and remove its other Bosses. Whoever creates a Game is its first Boss; anyone who unlocks its Boss page with the Boss Password becomes another. A removed Boss can unlock again with the Boss Password.
_Avoid_: admin

**Boss Password**:
The word, one per Game, that unlocks that Game's Boss page. An Account stays unlocked once the password is right, even after the Boss Password changes, until another Boss removes it.

**Big Boss**:
The site owner, who is a Boss of every Game, sees every Game on the Big Boss page and sets their Boss Passwords.

**Big Boss Password**:
The word that unlocks the Big Boss page and makes an Account the Big Boss.

**Reset**:
The Boss clearing a Player's Ticks and setting their Score back to 0. A closed Card is cleared the next time it is opened.
Resetting the game starts the next Round, which does the same for every Player at once, and resumes the game.

**End**:
The Boss stopping the game, setting its Game Status to Ended. Cards can no longer be Ticked, nobody can Join, and the Leaderboard stops changing until the Boss resumes the game.
_Avoid_: stop, pause, freeze

**Card**:
A Player's personal 5×5 grid of Squares, different from every other Player's.
_Avoid_: plate, board, plade

**Square**:
One cell on a Card, holding one Item.
_Avoid_: field, cell, felt

**Free Square**:
The centre Square of every Card. It holds no Item and always counts as Ticked.

**Item**:
A short description of something that might happen at the party.
_Avoid_: option, event

**Item Pool**:
The fixed list of Items that every Card's Items are drawn from.

**Instant Bingo Pool**:
The fixed list of Items, separate from the Item Pool, that each Player's Instant Bingo Item is drawn from.

### Play

**Tick**:
A Player's mark on a Square, or on the Instant Bingo, saying it has happened. A Tick can be removed. Ticks are saved with the Account, so every device signed in to it shows the same.
_Avoid_: check, mark, cross

**Line**:
Five Ticked Squares forming a full row, column or corner-to-corner diagonal of one Card.
_Avoid_: row, bingo

**Full Card**:
A Card on which every Square is Ticked.
_Avoid_: full plate, full house, blackout

**Milestone**:
One of four thresholds a Card can reach: 1 Line, 2 Lines, 3 Lines, Full Card.

**Instant Bingo**:
A single Tickable box beside every Player's Card, outside the Card itself, holding one Item from the Instant Bingo Pool. It is not a Square and is not part of any Line.
_Avoid_: field, bonus square

**Point**:
What a Player holds for each Milestone their Card currently meets, and for a Ticked Instant Bingo. Removing a Tick can lose a Point.

**Score**:
A Player's total Points, from 0 to 5.

**Ticks to Go**:
The fewest Ticks a Player still needs for their Card's next Milestone. A Full Card has none. The Instant Bingo doesn't count.
_Avoid_: distance, remaining

**Tick Count**:
How many Players have Ticked an Item, shown in the corner of every Square holding it. Every Player counts, including the one looking at the Card. Like the Leaderboard, it stops changing while the game has ended.
The Instant Bingo has no Tick Count.

**Leaderboard**:
Players ranked live by Score. Among equal Scores, the Player who reached that Score first ranks higher.
Only Players with Points, or close enough to a Point to show their Ticks to Go, are listed.
_Avoid_: ranking, scoreboard

**Sausage Rain**:
The falling-sausage celebration shown when a Player earns a Point.
_Avoid_: confetti

### Looks

**Skin**:
How a Game looks: a colour for each skinnable part of the page, a heading font, a body font, and the Garland on or off. A Boss picks one from the pool of Skins for the Game's Join page, Cards and Boss page; the Game keeps a copy, so later changes to the pool's Skin don't reach it.
_Avoid_: theme, style

**Default Skin**:
The look of a Game with no Skin, the live Game's: dark green, gold titles in Georgia, and the Garland. The Lobby, Create Game and the Big Boss page always show it.
_Avoid_: base theme

**Skin creator**:
The page where any Account makes a Skin, with a sample Card as its preview, and saves it to the pool. Only the Account that saved a Skin can save over it; it or the Big Boss can delete it.

**Garland**:
The sausage garland with fractal hands round the Card. A Skin can turn it off.
_Avoid_: frame, border
