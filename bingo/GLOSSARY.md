# Christmas Bingo

Bingo for the team's Christmas party. Squares hold things that might happen at the party, not numbers.

## Language

### Games

**Game**:
One bingo game, with its own Item Pool, Instant Bingo Pool, Free Square, Players and Leaderboard, run by the Boss.
_Avoid_: match, session

**Game link**:
The link to a Game's Join page, which the Boss shares with the Players.
_Avoid_: invite link

**Game Status**:
Whether a Game is Running, or has Ended until the Boss resumes it.
_Avoid_: state

**Round**:
One play-through of a Game. Resetting the game starts the next Round: every Card is cleared, and Scores from older Rounds no longer count.

**Join**:
A Player entering a Game under initials it doesn't have yet. They get the next free Seat.
_Avoid_: sign up, register

**Seat**:
A Player's place in the order Players Joined the Game, counted from 0. It picks their Instant Bingo Item, and is never given to anyone else.

### Players and Cards

**Player**:
A team member taking part in the game, identified by their initials.
_Avoid_: user, participant

**Roster**:
The Players of a Game, by their initials, in Seat order.

**Password**:
The word shared within the team that unlocks the game. Each device asks for it once.

**Boss**:
The person running the game, who can Reset Players.
_Avoid_: admin

**Boss Password**:
A second word, known only to the Boss, that unlocks the Boss's page. It is not the same as the Password.

**Reset**:
The Boss clearing a Player's Ticks and setting their Score back to 0. A closed Card is cleared the next time it is opened.
Resetting the game starts the next Round, which does the same for every Player at once, and resumes the game.

**End**:
The Boss stopping the game, setting its Game Status to Ended. Cards can still be Ticked, but the Leaderboard stops changing until the Boss resumes the game.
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
A Player's mark on a Square, or on the Instant Bingo, saying it has happened. A Tick can be removed.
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
